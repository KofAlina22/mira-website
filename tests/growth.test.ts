import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { attribution, companyDomain, ratio } from '../src/shared/growth.ts';
import { createFunnelTracker } from '../src/shared/funnelTracker.ts';
import { onRequest as events } from '../functions/api/events.ts';
import { onRequest as report } from '../functions/api/admin/growth.ts';
import { recipients, sendNotifications } from '../functions/api/_notifications.ts';

test('bounded attribution never retains referrer paths/queries or email-like campaign tags',()=>{
 assert.deepEqual(attribution({utm_source:'linkedin',utm_campaign:'a@b.com',referrer:'https://example.com/private?email=private@example.com'}),{channel:'LinkedIn',utm_source:'linkedin',utm_medium:null,utm_campaign:null,referrer:'https://example.com'});
 assert.equal(attribution({referrer:'https://www.google.com/search?q=private'}).channel,'Google');
 assert.equal(attribution({referrer:'https://ai-mira.tech/privacy'}).channel,'Direct');
 assert.equal(attribution({referrer:''}).channel,'Direct');assert.equal(attribution({referrer:'https://partner.example/path'}).channel,'Referral');
 assert.equal(companyDomain('Alice@ACME.TEST'),'acme.test');assert.equal(companyDomain('x@gmail.com'),null);assert.equal(companyDomain('bad'),null);
 assert.equal(ratio(1,0),null);assert.equal(ratio(1,null),null);assert.equal(ratio(1,4),.25);
});
test('memory-only visit/page/attempt semantics; meaningful starts, retries, close/decline and expiry',()=>{
 const sent:any[]=[];let now=0;
 const tracker=createFunnelTracker({url:'https://ai-mira.tech/?utm_source=linkedin',referrer:'',enabled:true,id:randomUUID,now:()=>now,send:e=>sent.push(e)});
 tracker.page();tracker.page();tracker.open('hero');tracker.track('form_start',true);tracker.track('form_start',true);tracker.track('consent_step_view',true);tracker.track('form_submit');tracker.track('form_error');tracker.track('form_submit');tracker.track('form_close',true);
 assert.equal(sent.filter(x=>x.name==='page_view').length,1);assert.equal(sent.filter(x=>x.name==='form_start').length,1);assert.equal(sent.filter(x=>x.name==='form_submit').length,2);
 const old=tracker.context()!;tracker.open('faq');tracker.track('consent_declined',true);assert.notEqual(old.attempt_id,tracker.context()!.attempt_id);assert.equal(old.visit_id,tracker.context()!.visit_id);
 now=1800001;tracker.track('form_close',true);assert.equal(tracker.context(),null);assert.equal(sent.filter(x=>x.name==='page_view').length,1);
 assert.ok(sent.every(x=>!('email' in x)&&!('input' in x)));
 for(const url of ['http://localhost:3000/','https://preview.pages.dev/','https://ai-mira.tech/admin/leads','https://ai-mira.tech/?mira_test=1','https://ai-mira.tech/?synthetic=1']){
  const t=createFunnelTracker({url,referrer:'',enabled:true,id:randomUUID,now:()=>0,send:()=>assert.fail('excluded traffic')});t.page();t.open('hero');assert.equal(t.context(),null);
 }
 const failing=createFunnelTracker({url:'https://ai-mira.tech/',referrer:'',enabled:true,id:randomUUID,now:()=>0,send:()=>{throw Error('offline');}});assert.doesNotThrow(()=>failing.open('hero'));
});
test('event ingress allowlist, synthetic exclusions, auth and opaque direct-object access',async()=>{
 const original=globalThis.fetch;const payloads:any[]=[];
 const env={GROWTH_ANALYTICS_ENABLED:'true',SUPABASE_URL:'https://mock.test',SUPABASE_SERVICE_ROLE_KEY:'test',ADMIN_EMAILS:'a@example.test,b@example.test'};
 try {
  globalThis.fetch=async(input,init)=>{if(String(input).endsWith('/auth/v1/user'))return Response.json({email:'a@example.test'});payloads.push(JSON.parse(String(init?.body)));return Response.json(null);};
  const event={visit_id:randomUUID(),page_id:randomUUID(),attempt_id:randomUUID(),event_id:randomUUID(),name:'page_view',path:'/',source:'hero',referrer:'https://linkedin.com/private?secret=yes'};
  const request=(data:any,url='https://ai-mira.tech/api/events')=>new Request(url,{method:'POST',headers:{Origin:new URL(url).origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
  assert.equal((await events({request:request(event),env})).status,204);assert.equal(payloads[0].p_event.referrer,'https://linkedin.com');
  assert.equal((await events({request:request({...event,name:'lead_created'}),env})).status,400);
  for(const data of [{...event,synthetic:true},event]) assert.equal((await events({request:request(data),env:{...env,CF_PAGES_BRANCH:'feature'}})).status,204);
  assert.equal(payloads.length,1);
  const req=(id=event.visit_id,auth=false)=>new Request('https://ai-mira.tech/api/admin/growth?lead='+id,{headers:auth?{Authorization:'Bearer test'}:{}});
  assert.equal((await report({request:req(),env})).status,401);
  assert.equal((await report({request:req('not-uuid',true),env})).status,400);
  assert.equal((await report({request:req(event.visit_id,true),env})).status,404);
  globalThis.fetch=async()=>Response.json({email:'outsider@example.test'});
  assert.equal((await report({request:req(event.visit_id,true),env})).status,403);
 } finally {globalThis.fetch=original;}
});
test('one/two recipients, invalid configuration, Telegram privacy/deep-link and independent outcomes',async()=>{
 assert.deepEqual(recipients(' ONE@example.test , two@example.test,one@example.test '),['one@example.test','two@example.test']);assert.deepEqual(recipients('one@example.test'),['one@example.test']);assert.deepEqual(recipients('valid@example.test,not-an-address'),[]);
 const original=globalThis.fetch;const requests:any[]=[];
 const lead={id:randomUUID(),email:'personal@acme.test',created_at:new Date().toISOString(),country:'GB',device:'Desktop',source:'hero',utm_source:'linkedin',utm_medium:null,utm_campaign:'launch',referrer:null};
 try {
  globalThis.fetch=async(input,init)=>{requests.push({url:String(input),body:JSON.parse(String(init?.body))});return String(input).includes('telegram')?Response.json({ok:true}):Response.json({id:'accepted'});};
  await sendNotifications({SUPABASE_URL:'https://mock.test',SUPABASE_SERVICE_ROLE_KEY:'test',GROWTH_CRM_ENABLED:'true',RESEND_API_KEY:'test',LEAD_NOTIFICATION_EMAIL:'one@example.test,two@example.test',TELEGRAM_BOT_TOKEN:'secret-test-token',TELEGRAM_CHAT_ID:'test'},lead);
  const email=requests.find(r=>r.url==='https://api.resend.com/emails');assert.deepEqual(email.body.to,['one@example.test','two@example.test']);assert.ok(email.body.html.includes(lead.email));
  const tg=requests.find(r=>r.url.includes('api.telegram.org'));
  assert.equal(tg.body.reply_markup.inline_keyboard[0][0].url,`https://ai-mira.tech/admin/leads?lead=${lead.id}`);
  assert.ok(!tg.body.text.includes(lead.email));assert.ok(!tg.body.text.includes('secret-test-token'));assert.ok(!tg.body.text.includes('Country'));assert.match(tg.body.text,/Company.*acme.test/);
  assert.equal(requests.filter(r=>r.body.p_outcome==='attempted').length,2);assert.equal(requests.filter(r=>r.body.p_outcome==='provider_accepted').length,2);assert.ok(!requests.some(r=>r.body.p_outcome==='delivery_confirmed'));
 }finally{globalThis.fetch=original;}
});
