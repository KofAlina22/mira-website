import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {onRequest as password} from '../functions/api/admin/password.ts';
import {onRequest as session} from '../functions/api/admin/session.ts';

test('existing CRM recovery/invitation UI, clean URL, cookie-only proof and legacy login without growth SQL',async()=>{
 const original=globalThis.fetch;const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 const env={SUPABASE_URL:'https://auth.mock.test',SUPABASE_SERVICE_ROLE_KEY:'test-only-key',ADMIN_EMAILS:'sergei@example.test',GROWTH_CRM_ENABLED:'false'};
 const calls:any[]=[];const jobs:Promise<unknown>[]=[];const users=new Map<string,any>();const used=new Set<string>();let accountPassword='Initial password 123';
 const issue=()=>{const id=randomUUID();const payload={sub:id,role:'authenticated',session_id:randomUUID(),exp:Math.floor(Date.now()/1000)+3600,amr:[{method:'otp',timestamp:Math.floor(Date.now()/1000)}]};const token='e30.'+Buffer.from(JSON.stringify(payload)).toString('base64url')+'.fixture';users.set(token,{id,email:'sergei@example.test',email_confirmed_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z'});return token;};
 const recovery=issue(),invite=issue();
 try{
  globalThis.fetch=async(input,init={})=>{
   const u=new URL(String(input));assert.equal(u.hostname,'auth.mock.test');assert.ok(!u.pathname.includes('/rest/'));const body=init.body?JSON.parse(String(init.body)):null;const headers=new Headers(init.headers);calls.push({u,body,method:init.method??'GET'});
   if(u.pathname==='/auth/v1/recover'){assert.equal(u.searchParams.get('redirect_to'),'https://ai-mira.tech/admin/leads');return Response.json({});}
   if(u.pathname==='/auth/v1/verify'){if(used.has(body.token_hash))return Response.json({},{status:403});used.add(body.token_hash);return Response.json({access_token:recovery});}
   if(u.pathname==='/auth/v1/token')return body.email==='sergei@example.test'&&body.password===accountPassword?Response.json({access_token:'normal-crm-token',expires_in:3600,user:{email:'sergei@example.test'}}):Response.json({},{status:400});
   const t=headers.get('Authorization')?.replace('Bearer ','')??'',user=users.get(t);if(!user)return Response.json({},{status:401});
   if(u.pathname==='/auth/v1/user'&&init.method==='PUT'){assert.deepEqual(Object.keys(body),['password']);accountPassword=body.password;user.updated_at='2026-12-09T15:00:00Z';return Response.json(user);}
   if(u.pathname==='/auth/v1/user')return Response.json(user);
   if(u.pathname==='/auth/v1/logout'){users.delete(t);return new Response(null,{status:204});}assert.fail('Unexpected Auth endpoint');
  };
  const context=await browser.newContext();const apiCalls:string[]=[];
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());assert.equal(u.hostname,'ai-mira.tech');
   if(u.pathname==='/api/admin/password'||u.pathname==='/api/admin/session'){
    apiCalls.push(u.pathname);assert.ok(!u.search&&!u.hash);const headers=new Headers(req.headers());headers.set('Origin','https://ai-mira.tech');
    const request=new Request(u,{method:req.method(),headers,body:req.postData()??undefined});const r=await(u.pathname.endsWith('password')?password:session)({request,env,waitUntil:(p:Promise<unknown>)=>jobs.push(p)});
    return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()});
   }
   if(u.pathname==='/api/admin/leads'||u.pathname==='/api/admin/stats'){
    assert.equal(req.headers().authorization,'Bearer normal-crm-token');apiCalls.push(u.pathname);
    return route.fulfill({json:u.pathname.endsWith('/leads')?{leads:[],total:0,page:1,pages:1}:{total:0,today:0,week:0,month:0,sources:[],countries:[],campaigns:[]}});
   }
   const path=u.pathname.startsWith('/admin/leads')?'admin/leads/index.html':u.pathname.slice(1);const file=resolve('dist',path);assert.ok(file.startsWith(resolve('dist')+'/'));
   try{const mime:any={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
    const headers=u.pathname.startsWith('/admin/leads')?{'Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"}:{};
    return route.fulfill({body:readFileSync(file),contentType:mime[extname(file)]??'application/octet-stream',headers});
   }catch{return route.fulfill({status:404,body:''});}
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('https://ai-mira.tech/admin/leads');await page.getByRole('button',{name:'Forgot password?',exact:true}).click();await page.getByLabel('Email',{exact:true}).fill('sergei@example.test');await page.getByRole('button',{name:'Send password link',exact:true}).click();await page.getByRole('heading',{name:'Check your inbox'}).waitFor();await Promise.all(jobs);assert.equal(calls.filter(c=>c.u.pathname.endsWith('/recover')).length,1);
  const lead=randomUUID();await page.goto(`https://ai-mira.tech/admin/leads?lead=${lead}#token_hash=valid-one-time-token-hash&type=recovery`);await page.getByRole('heading',{name:'Set your password'}).waitFor();
  assert.equal(page.url(),`https://ai-mira.tech/admin/leads?lead=${lead}`);assert.equal(await page.evaluate(()=>sessionStorage.getItem('mira_admin_session')),null);assert.equal(await page.evaluate(()=>Object.hasOwn(window,'__miraPasswordCallback')),false);
  assert.ok((await context.cookies()).some(c=>c.name==='__Host-mira-password'&&c.httpOnly&&c.secure));
  mkdirSync('artifacts',{recursive:true});await page.screenshot({path:'artifacts/crm-password-setup.png',fullPage:true});
  await page.getByLabel('New password',{exact:true}).fill('New strong password 123');await page.getByLabel('Confirm new password',{exact:true}).fill('Mismatch password');await page.getByRole('button',{name:'Save password',exact:true}).click();await page.getByRole('alert').waitFor();assert.equal(calls.filter(c=>c.method==='PUT').length,0);
  await page.getByLabel('Confirm new password',{exact:true}).fill('New strong password 123');await page.getByRole('button',{name:'Save password',exact:true}).click();await page.getByRole('heading',{name:'Password updated'}).waitFor();assert.ok(!(await context.cookies()).some(c=>c.name==='__Host-mira-password'));
  await page.getByRole('button',{name:'Back to sign in',exact:true}).click();await page.getByLabel('Email',{exact:true}).fill('sergei@example.test');await page.getByLabel('Password',{exact:true}).fill('New strong password 123');await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByRole('heading',{name:'Growth & leads'}).waitFor();
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('mira_admin_session')),'normal-crm-token');
  const before=apiCalls.filter(p=>p==='/api/admin/leads').length;
  await page.goto(`https://ai-mira.tech/admin/leads#access_token=${invite}&refresh_token=NEVER_STORE_THIS&type=invite`);await page.getByRole('heading',{name:'Set your password'}).waitFor();assert.equal(page.url(),'https://ai-mira.tech/admin/leads');assert.equal(await page.evaluate(()=>sessionStorage.length),0);assert.equal(apiCalls.filter(p=>p==='/api/admin/leads').length,before);
  await page.getByLabel('New password',{exact:true}).fill('Initial new password 456');await page.getByLabel('Confirm new password',{exact:true}).fill('Initial new password 456');await page.getByRole('button',{name:'Save password',exact:true}).click();await page.getByRole('heading',{name:'Password updated'}).waitFor();
  await page.goto(`https://ai-mira.tech/admin/leads#access_token=${invite}&type=invite`);await page.getByRole('heading',{name:'Password link unavailable'}).waitFor();
  await page.goto('https://ai-mira.tech/admin/leads#error=access_denied&error_code=otp_expired&error_description=do-not-echo');await page.getByRole('heading',{name:'Password link unavailable'}).waitFor();assert.ok(!page.url().includes('#'));assert.ok(!(await page.locator('body').innerText()).includes('do-not-echo'));
  await page.goto('https://ai-mira.tech/admin/leads?code=unsupported-pkce');await page.getByRole('heading',{name:'Password link unavailable'}).waitFor();assert.equal(page.url(),'https://ai-mira.tech/admin/leads');
  assert.deepEqual(errors,[]);assert.ok(apiCalls.every(p=>!p.includes('events')));
 }finally{await browser.close();globalThis.fetch=original;}
});
