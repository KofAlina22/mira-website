import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {validateApplication,validateRequestEnvelope,cleanText} from '../src/shared/leadApplication.ts';
import {onRequest as signup} from '../functions/api/early-access.ts';
import {onRequest as leads} from '../functions/api/admin/leads.ts';

const approved={company:'Acme & Co',role:'head_ld',team_size:'50_100',name:'Test Founder',crm:'hubspot',call_recording:'gong',goal:'=SUM(1,2) <script>goal</script>'};
test('application field contract: trims/controls, strict types/enums/lengths and unknown-field rejection',()=>{
 assert.equal(cleanText(' \u0000 Acme\t \u0085 '),'Acme');
 const v=validateApplication({...approved,company:' \u0000Acme & Co\u009f ',name:' Test Founder ',goal:'  Goal\ntext  '});assert.deepEqual(v.errors,{});assert.equal(v.values.company,'Acme & Co');assert.equal(v.values.goal,'Goaltext');
 for(const [field,value] of [['company','A'],['company','x'.repeat(121)],['role','admin'],['team_size','10000'],['name','x'.repeat(101)],['goal','x'.repeat(501)],['crm','zoho'],['call_recording','teams'],['company',42],['role',[]],['name',{}]])assert.ok(validateApplication({...approved,[String(field)]:value}).errors[String(field)],String(field));
 assert.equal(validateApplication({...approved,name:' ',goal:'',crm:null}).values.name,null);
 assert.ok(validateRequestEnvelope({email:'a@b.test',last_contact_at:new Date().toISOString()}).errors._request);
 assert.ok(validateRequestEnvelope({email:'a@b.test',unapproved_field:'private'}).errors._request);
 assert.ok(validateRequestEnvelope({email:42}).errors.email);
 assert.deepEqual(validateRequestEnvelope({email:' x@acme.test ',early_access_consent:true,source:'hero',created_at:'2026-12-09',locale:'en',utm_source:'linkedin',utm_medium:null,utm_campaign:null,referrer:null,analytics:null,synthetic:false,company_website:'',...approved}).errors,{});
});

test('approved application → actual RPC/storage/reporting, safe notifications, last-contact and gated retention',async()=>{
 const db=new PGlite();const original=globalThis.fetch;const sent:any[]=[];
 const env={SUPABASE_URL:'https://application.mock.test',SUPABASE_SERVICE_ROLE_KEY:'test-only',GROWTH_CRM_ENABLED:'true',GROWTH_ANALYTICS_ENABLED:'true',ADMIN_EMAILS:'founder@example.test',RESEND_API_KEY:'test-only',LEAD_NOTIFICATION_EMAIL:'hello@example.test,founder@example.test',TELEGRAM_BOT_TOKEN:'test-only',TELEGRAM_CHAT_ID:'test-only'};
 try {
  await db.exec('create role anon;create role authenticated;create role service_role;');
  for(const f of ['supabase/migrations/202608050001_create_early_access_leads.sql','supabase/migrations/202608060001_design_partner_crm.sql','tests/fixtures/platform-api.sql'])await db.exec(readFileSync(f,'utf8'));
  await db.exec("insert into public.early_access_leads(email,normalized_email,early_access_consent,status,notes) values('historic@history.test','historic@history.test',true,'rejected','Preserve history');");
  await db.exec(readFileSync('docs/sql/growth-analytics-v1.sql','utf8'));
  const q=async(sql:string,args:any[]=[]) => (await db.query<any>(sql,args)).rows;
  assert.equal((await q("select last_contact_at,company from public.early_access_leads where email='historic@history.test'"))[0].last_contact_at,null);
  globalThis.fetch=async(input,init={})=>{
   const url=new URL(String(input));
   if(url.hostname==='api.resend.com'||url.hostname==='api.telegram.org'){sent.push({host:url.hostname,body:JSON.parse(String(init.body))});return url.hostname.includes('telegram')?Response.json({ok:true}):new Response('email failed',{status:503});}
   assert.equal(url.hostname,'application.mock.test');
   if(url.pathname==='/auth/v1/user')return Response.json({email:'founder@example.test'});
   const name=url.pathname.split('/').pop()!;assert.ok(['submit_early_access_growth_v1','record_lead_notification_v1','list_growth_leads_v1','update_growth_lead_v1','record_lead_contact_v1'].includes(name));
   const entries=Object.entries(JSON.parse(String(init.body)));
   const result=await q(`select * from api.${name}(${entries.map(([k],i)=>`${k}=>$${i+1}`).join(',')})`,entries.map(([,v])=>v&&typeof v==='object'?JSON.stringify(v):v));
   return Response.json(['submit_early_access_growth_v1','update_growth_lead_v1'].includes(name)?result.map(r=>r[name]):name==='record_lead_contact_v1'?result[0]?.[name]:result);
  };
  const submit=(extra:Record<string,unknown>={},overrides={})=>signup({request:new Request('https://ai-mira.tech/api/early-access',{method:'POST',headers:{Origin:'https://ai-mira.tech','Content-Type':'application/json'},body:JSON.stringify({email:'lead@acme.test',early_access_consent:true,source:'hero',...approved,...extra})}),env:{...env,...overrides}});
  const invalid=await submit({company:'x',role:'bad'});assert.equal(invalid.status,400);assert.ok((await invalid.json()).fields.company);
  assert.equal((await submit({unexpected:'private'})).status,400);assert.equal((await submit({last_contact_at:'2000-01-01'})).status,400);
  assert.equal((await submit({}, {GROWTH_CRM_ENABLED:'false'})).status,503);
  assert.equal((await submit({company:' \u0000Acme & Co\u009f ',name:' Test Founder '})).status,200);
  let lead=(await q("select * from public.early_access_leads where email='lead@acme.test'"))[0];assert.equal(lead.company,'Acme & Co');assert.equal(lead.name,'Test Founder');assert.ok(lead.last_contact_at);const created=lead.created_at;
  assert.equal(sent.length,2);const mail=sent.find(r=>r.host==='api.resend.com').body;assert.deepEqual(mail.to,['hello@example.test','founder@example.test']);assert.match(mail.html,/Test Founder/);assert.match(mail.html,/HubSpot/);assert.match(mail.html,/Gong/);assert.match(mail.html,/&lt;script&gt;/);
  const tg=sent.find(r=>r.host==='api.telegram.org').body;assert.match(tg.text,/Acme &amp; Co/);assert.match(tg.text,/Head of L&amp;D/);assert.ok(!JSON.stringify(tg).includes('lead@'));assert.ok(!tg.text.includes('Test Founder'));assert.ok(!tg.text.includes('SUM'));assert.ok(!tg.text.includes('HubSpot'));assert.ok(!tg.text.includes('Gong'));assert.match(tg.reply_markup.inline_keyboard[0][0].url,new RegExp(lead.id+'$'));
  const firstTouch=(await q('select attribution from mira_growth.first_touch where lead_id=$1',[lead.id]))[0].attribution;for(const key of ['company','role','team_size','name','crm','call_recording','goal','email'])assert.ok(!Object.hasOwn(firstTouch,key));
  await q("update public.early_access_leads set status='design_partner',notes='Keep notes',last_contact_at=clock_timestamp()-interval '1 day' where id=$1",[lead.id]);const before=(await q('select last_contact_at from public.early_access_leads where id=$1',[lead.id]))[0].last_contact_at;
  assert.equal((await submit({email:' LEAD@ACME.TEST ',company:'Acme Updated',role:'cro_vp_sales',team_size:'101_250',name:' ',goal:'',crm:'none'})).status,200);
  lead=(await q('select * from public.early_access_leads where id=$1',[lead.id]))[0];assert.equal(lead.status,'design_partner');assert.equal(lead.notes,'Keep notes');assert.deepEqual(lead.created_at,created);assert.ok(lead.last_contact_at>before);assert.equal(lead.name,'Test Founder');assert.equal(lead.crm,'none');assert.equal(lead.goal,approved.goal);assert.equal(sent.length,2);
  const admin=(method:string,body:any)=>leads({request:new Request('https://ai-mira.tech/api/admin/leads',{method,headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(body)}),env});
  const last=lead.last_contact_at;await admin('PATCH',{id:lead.id,notes:'New internal note'});assert.deepEqual((await q('select last_contact_at from public.early_access_leads where id=$1',[lead.id]))[0].last_contact_at,last);
  const contact=await admin('POST',{id:lead.id,action:'record_contact'});assert.equal(contact.status,200);assert.ok((await contact.json()).lead.last_contact_at);
  assert.equal((await admin('POST',{id:lead.id,action:'record_contact',last_contact_at:'2000'})).status,400);
  const today=new Date().toISOString().slice(0,10);const report=(await q('select api.growth_report_v1($1,$1) r',[today]))[0].r;const company=report.companies.find((c:any)=>c.domain==='acme.test');assert.equal(company.company,'Acme Updated');assert.deepEqual(company.roles,['cro_vp_sales']);assert.deepEqual(company.team_sizes,['101_250']);
  const csv=await leads({request:new Request('https://ai-mira.tech/api/admin/leads?export=csv',{headers:{Authorization:'Bearer test'}}),env});const text=await csv.text();assert.ok(text.includes('company,role,team_size,name,crm,call_recording,goal,last_contact_at'));assert.ok(text.includes('"\'=SUM'));
  await q("update public.early_access_leads set last_contact_at=clock_timestamp()-interval '25 months' where id=$1",[lead.id]);
  const visit=randomUUID();await q("insert into mira_growth.visits(id,channel,device,started_at) values($1,'Direct','Desktop',clock_timestamp()-interval '31 days')",[visit]);
  await q('select api.purge_growth_v1()');assert.equal((await q('select count(*)::int n from public.early_access_leads where id=$1',[lead.id]))[0].n,1);assert.equal((await q('select count(*)::int n from mira_growth.visits where id=$1',[visit]))[0].n,1);
  await assert.rejects(q('update mira_growth.retention_policy set contacts_enabled=true where id'));
  await q("update mira_growth.retention_policy set contacts_enabled=true,analytics_enabled=true,diagnostics_enabled=true,approved_at=clock_timestamp(),approval_reference='test only' where id");await q('select api.purge_growth_v1()');
  assert.equal((await q('select count(*)::int n from public.early_access_leads where id=$1',[lead.id]))[0].n,0);assert.equal((await q("select count(*)::int n from public.early_access_leads where email='historic@history.test'"))[0].n,1);assert.equal((await q('select count(*)::int n from mira_growth.visits where id=$1',[visit]))[0].n,0);
  const historic=(await q("select id from public.early_access_leads where email='historic@history.test'"))[0].id;
  const deletion=(await q('select api.request_lead_deletion_v1($1) r',[historic]))[0].r;assert.ok(Date.parse(deletion.due_at)-Date.parse(deletion.requested_at)<=30*86400000);const again=(await q('select api.request_lead_deletion_v1($1) r',[historic]))[0].r;assert.equal(again.due_at,deletion.due_at);
  await q('update mira_growth.retention_policy set contacts_enabled=false,analytics_enabled=false,diagnostics_enabled=false where id');await q('select api.purge_growth_v1()');assert.equal((await q('select count(*)::int n from public.early_access_leads where id=$1',[historic]))[0].n,0);
  const rights=(await q("select has_table_privilege('service_role','public.early_access_leads','select') base,has_function_privilege('anon','api.record_lead_contact_v1(uuid)','execute') public,has_function_privilege('service_role','api.request_lead_deletion_v1(uuid)','execute') rpc"))[0];assert.deepEqual(rights,{base:false,public:false,rpc:true});
 }finally{globalThis.fetch=original;await db.close();}
});
