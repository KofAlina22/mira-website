import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';
import { PGlite } from '@electric-sql/pglite';
import { onRequest as signup } from '../functions/api/early-access.ts';
import { onRequest as events } from '../functions/api/events.ts';
import { onRequest as growth } from '../functions/api/admin/growth.ts';
import { onRequest as leads } from '../functions/api/admin/leads.ts';
import { onRequest as stats } from '../functions/api/admin/stats.ts';
import { onRequest as session } from '../functions/api/admin/session.ts';

// Transient in-process integration test. No mock server, external notification or live database.
test('rendered public visit → consent/retry/new/repeat → existing protected CRM tabs/deep link',async()=>{
 const db=new PGlite();const original=globalThis.fetch;
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 const pending:Promise<unknown>[]=[];const notifications:any[]=[];let failNext=false;let leak=false;
 const env={SUPABASE_URL:'https://db.mock.test',SUPABASE_SERVICE_ROLE_KEY:'test-service-role',ADMIN_EMAILS:'founder1@example.test,founder2@example.test',GROWTH_CRM_ENABLED:'true',GROWTH_ANALYTICS_ENABLED:'true',RESEND_API_KEY:'test',LEAD_NOTIFICATION_EMAIL:'founder1@example.test,founder2@example.test',TELEGRAM_BOT_TOKEN:'test',TELEGRAM_CHAT_ID:'private-test-group'};
 try {
  await db.exec('create role anon;create role authenticated;create role service_role;');
  for(const f of ['supabase/migrations/202608050001_create_early_access_leads.sql','supabase/migrations/202608060001_design_partner_crm.sql','tests/fixtures/platform-api.sql','docs/sql/growth-analytics-v1.sql'])await db.exec(readFileSync(f,'utf8'));
  globalThis.fetch=async(input,init={})=>{
   const url=new URL(String(input));const body=init.body?JSON.parse(String(init.body)):{};
   if(url.hostname==='api.resend.com'||url.hostname==='api.telegram.org') {notifications.push({provider:url.hostname,body});return url.hostname.includes('telegram')?Response.json({ok:true}):new Response('provider failure',{status:503});}
   if(url.hostname!=='db.mock.test'){leak=true;throw Error('Unexpected outbound');}
   if(url.pathname==='/auth/v1/token')return body.password==='test-password'&&env.ADMIN_EMAILS.split(',').includes(body.email)?Response.json({access_token:body.email,expires_in:3600,user:{email:body.email}}):Response.json({}, {status:401});
   if(url.pathname==='/auth/v1/user'){const email=new Headers(init.headers).get('Authorization')?.replace('Bearer ','');return Response.json({email});}
   const name=url.pathname.split('/').pop()!;
   if(name==='lead_statistics')return Response.json([]);
   const allowed=['record_growth_event_v1','submit_early_access_growth_v1','record_lead_notification_v1','growth_report_v1','growth_lead_detail_v1','list_growth_leads_v1','update_growth_lead_v1','record_lead_contact_v1'];assert.ok(allowed.includes(name));
   if(name==='submit_early_access_growth_v1'&&failNext){failNext=false;return new Response('simulated storage failure',{status:503});}
   const entries=Object.entries(body);
   const result=await db.query<any>(`select * from api.${name}(${entries.map(([k],i)=>`${k} => $${i+1}`).join(',')})`,entries.map(([,v])=>v&&typeof v==='object'?JSON.stringify(v):v));
   if(name==='submit_early_access_growth_v1'||name==='update_growth_lead_v1')return Response.json(result.rows.map(r=>r[name]));
   if(name==='growth_report_v1'||name==='growth_lead_detail_v1'||name==='record_lead_contact_v1')return Response.json(result.rows[0]?.[name]??null);
   return Response.json(result.rows);
  };
  const context=await browser.newContext();
  const handlers:Record<string,any>={'/api/early-access':signup,'/api/events':events,'/api/admin/growth':growth,'/api/admin/leads':leads,'/api/admin/stats':stats,'/api/admin/session':session};
  await context.route('**/*',async route=>{
   const request=route.request();const url=new URL(request.url());
   if(url.hostname!=='ai-mira.tech')return route.fulfill({status:204,body:''});
   const handler=handlers[url.pathname];
   if(handler){
    const headers=new Headers(request.headers()); headers.set('Origin','https://ai-mira.tech'); headers.set('CF-IPCountry','GB');
    const req=new Request(url,{method:request.method(),headers,...(request.postData()?{body:request.postData()!}:{})});
    const response=await handler({request:req,env,waitUntil:(p:Promise<unknown>)=>pending.push(p)});
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
   }
   const path=url.pathname==='/'?'index.html':['/privacy','/security','/terms','/admin/leads'].includes(url.pathname)?url.pathname.slice(1)+'/index.html':url.pathname.slice(1);
   try {const file=resolve('dist',path);assert.ok(file.startsWith(resolve('dist')+'/'));const mime:Record<string,string>={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};await route.fulfill({status:200,body:readFileSync(file),contentType:mime[extname(file)]??'application/octet-stream'});}catch{await route.fulfill({status:404,body:''});}
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);const errors:string[]=[];page.on('pageerror',e=>{errors.push(e.message);console.error('Browser JS error:',e.message);});
  async function open(){await page.locator('.c-hero a[href="#early-access"]').click();await page.getByRole('dialog').waitFor();}
  let capturedApplication=false;
  async function fill(email:string){
    await page.getByLabel('Work email',{exact:true}).fill(email);
    await page.getByLabel('Company *',{exact:true}).fill('Acme & Co');
    await page.getByLabel('Role *',{exact:true}).selectOption('head_ld');
    await page.getByLabel('Team size *',{exact:true}).selectOption('50_100');
    await page.getByText('Optional details',{exact:true}).click();
    await page.getByLabel('Name (optional)',{exact:true}).fill('Test Founder');
    await page.getByLabel('CRM (optional)',{exact:true}).selectOption('hubspot');
    await page.getByLabel('Call recording (optional)',{exact:true}).selectOption('gong');
    await page.getByLabel('Goal (optional)',{exact:true}).fill('Evaluate coaching for the team');
    if(!capturedApplication){
      mkdirSync('artifacts',{recursive:true});await page.screenshot({path:'artifacts/application-desktop.png',fullPage:true});
      await page.setViewportSize({width:390,height:844});assert.ok(await page.getByRole('dialog').isVisible());
      await page.screenshot({path:'artifacts/application-mobile.png',fullPage:true});await page.setViewportSize({width:1280,height:900});capturedApplication=true;
    }
    await page.getByRole('button',{name:'Continue',exact:true}).click();
  }
  await page.goto('https://ai-mira.tech/?utm_source=linkedin&utm_campaign=browser-test');
  await open();await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
  await open();await fill('declined@acme.test');await page.getByRole('button',{name:'Not now',exact:true}).click();await page.getByRole('button',{name:'Close',exact:true}).click();
  await open();await fill('lead@acme.test');failNext=true;await page.getByRole('button',{name:'Yes, contact me',exact:true}).click();await page.getByRole('alert').waitFor();
  await page.getByRole('button',{name:'Yes, contact me',exact:true}).click();await page.getByRole('heading',{name:'We received your request.'}).waitFor();await page.getByRole('button',{name:'Done',exact:true}).click();
  await open();await fill('LEAD@ACME.TEST');await page.getByRole('button',{name:'Yes, contact me',exact:true}).click();await page.getByRole('heading',{name:'We received your request.'}).waitFor();await page.getByRole('button',{name:'Done',exact:true}).click();
  await Promise.all(pending);
  const rows=(await db.query<any>('select * from public.early_access_leads')).rows;assert.equal(rows.length,1);assert.equal(rows[0].email,'lead@acme.test');assert.equal(rows[0].company,'Acme & Co');assert.equal(rows[0].crm,'hubspot');assert.ok(rows[0].last_contact_at);
  assert.equal(notifications.length,2);assert.deepEqual(notifications.find(n=>n.provider==='api.resend.com').body.to,['founder1@example.test','founder2@example.test']);
  const tg=notifications.find(n=>n.provider==='api.telegram.org').body;assert.ok(!tg.text.includes('lead@'));assert.ok(tg.text.includes('Acme &amp; Co'));assert.ok(!tg.text.includes('Test Founder'));assert.ok(!tg.text.includes('Evaluate coaching'));assert.ok(!tg.text.includes('HubSpot'));assert.equal(tg.reply_markup.inline_keyboard[0][0].url,`https://ai-mira.tech/admin/leads?lead=${rows[0].id}`);
  const today=new Date().toISOString().slice(0,10);
  const r=(await db.query<any>('select api.growth_report_v1($1,$1) as r',[today])).rows[0].r;
  assert.equal(r.funnel.visits,1);assert.equal(r.funnel.page_views,1);assert.equal(r.funnel.form_opens,4);assert.equal(r.funnel.form_starts,3);assert.equal(r.funnel.consent_steps,3);assert.equal(r.funnel.submissions,3);assert.equal(r.funnel.new_leads,1);assert.equal(r.funnel.repeat_submissions,1);assert.equal(r.funnel.form_errors,1);assert.equal(r.funnel.consent_declined,1);assert.equal(r.funnel.visit_to_lead,1);assert.equal(r.funnel.form_open_to_lead,.25);
  await page.goto(`https://ai-mira.tech/admin/leads?lead=${rows[0].id}`);await page.getByLabel('Email',{exact:true}).fill('founder1@example.test');await page.getByLabel('Password',{exact:true}).fill('test-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByRole('region',{name:'Selected lead'}).waitFor();await page.getByRole('region',{name:'Selected lead'}).getByText('lead@acme.test',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Record contact now',exact:true}).click();
  await page.getByRole('button',{name:'Record contact now',exact:true}).waitFor();
  await page.getByRole('button',{name:'FUNNEL',exact:true}).click();await page.getByText('100.0%',{exact:true}).first().waitFor();
  mkdirSync('artifacts',{recursive:true});await page.screenshot({path:'artifacts/funnel-desktop.png',fullPage:true});
  await page.getByRole('button',{name:'COMPANIES',exact:true}).click();await page.getByText('acme.test',{exact:true}).waitFor();await page.screenshot({path:'artifacts/companies-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'artifacts/companies-mobile.png',fullPage:true});
  await page.getByRole('button',{name:'LEADS',exact:true}).click();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.getByLabel('Email',{exact:true}).fill('founder2@example.test');await page.getByLabel('Password',{exact:true}).fill('test-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByRole('region',{name:'Selected lead'}).getByText('lead@acme.test',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);assert.equal(leak,false);
 }finally{await browser.close();globalThis.fetch=original;await db.close();}
});
