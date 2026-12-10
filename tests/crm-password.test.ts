import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {onRequest,passwordError,PASSWORD_REDIRECT} from '../functions/api/admin/password.ts';
import {onRequest as login} from '../functions/api/admin/session.ts';

const origin='https://ai-mira.tech';
const env={SUPABASE_URL:'https://auth.mock.test',SUPABASE_SERVICE_ROLE_KEY:'test-only-server-key',ADMIN_EMAILS:'sergei@example.test,alina@example.test'};
const makeToken=(userId:string,extra:any={})=>'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:userId,role:'authenticated',session_id:randomUUID(),exp:Math.floor(Date.now()/1000)+3600,amr:[{method:'otp',timestamp:Math.floor(Date.now()/1000)}],...extra})).toString('base64url')+'.fixture-signature';
function fixture(){
 const user={id:randomUUID(),email:'sergei@example.test',email_confirmed_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z'};
 const token=makeToken(user.id);let revoked=false,password='original-password';const used=new Set<string>();const calls:any[]=[];
 const fetchMock:typeof fetch=async(input,init={})=>{
  const url=new URL(String(input));assert.equal(url.hostname,'auth.mock.test');const headers=new Headers(init.headers);assert.equal(headers.get('apikey'),env.SUPABASE_SERVICE_ROLE_KEY);const body=init.body?JSON.parse(String(init.body)):null;calls.push({url,method:init.method??'GET',body,headers});
  if(url.pathname==='/auth/v1/recover')return new Response(null,{status:200});
  if(url.pathname==='/auth/v1/verify'){
   if(!['invite','recovery'].includes(body.type)||used.has(body.token_hash)||body.token_hash==='expired-token-hash-fixture')return Response.json({error_code:'otp_expired'},{status:403});
   used.add(body.token_hash);return Response.json({access_token:token,refresh_token:'never-forward-this-refresh-token'});
  }
  if(url.pathname==='/auth/v1/token')return body.email.toLowerCase()===user.email&&body.password===password?Response.json({access_token:'regular-login-token',expires_in:3600,user}):Response.json({},{status:400});
  if(headers.get('Authorization')!==`Bearer ${token}`||revoked)return Response.json({},{status:401});
  if(url.pathname==='/auth/v1/user'&&init.method==='PUT'){assert.deepEqual(Object.keys(body),['password']);password=body.password;user.updated_at='2026-12-09T12:00:00.123Z';return Response.json(user);}
  if(url.pathname==='/auth/v1/user')return Response.json(user);
  if(url.pathname==='/auth/v1/logout'){assert.equal(url.searchParams.get('scope'),'local');revoked=true;return new Response(null,{status:204});}
  assert.fail('Unexpected Auth operation');
 };
 return {user,token,calls,fetchMock};
}
async function call(body:any,cookie='',customEnv=env,extraHeaders:Record<string,string>={}){
 return onRequest({request:new Request(origin+'/api/admin/password',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...extraHeaders},body:JSON.stringify(body)}),env:customEnv});
}
const cookieOf=(r:Response)=>r.headers.get('Set-Cookie')!.split(';')[0];

test('recovery request has fixed production redirect and uniform anti-enumeration response',async()=>{
 const original=globalThis.fetch,f=fixture();globalThis.fetch=f.fetchMock;
 try{
  const jobs:Promise<unknown>[]=[];
  const request=async(email:any)=>onRequest({request:new Request(origin+'/api/admin/password',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action:'request',email})}),env,waitUntil:p=>jobs.push(p)});
  const good=await request(' SERGEI@example.test '),outside=await request('outsider@example.test'),missing=await request('unknown@example.test'),malformed=await request(42);
  assert.equal(good.status,202);for(const r of [outside,missing,malformed]){assert.equal(r.status,202);assert.deepEqual(await r.json(),await good.clone().json());}
  await Promise.all(jobs);assert.equal(f.calls.length,1);assert.equal(f.calls[0].method,'POST');assert.equal(f.calls[0].url.pathname,'/auth/v1/recover');assert.equal(f.calls[0].url.searchParams.get('redirect_to'),PASSWORD_REDIRECT);assert.equal(f.calls[0].body.email,'sergei@example.test');
  globalThis.fetch=async()=>new Response(null,{status:429});assert.deepEqual(await (await call({action:'request',email:'sergei@example.test'})).json(),await good.json());
 }finally{globalThis.fetch=original;}
});
test('recovery diagnostics distinguish request gates without contact data or account-existence checks',async()=>{
 const originalFetch=globalThis.fetch,originalInfo=console.info,logs:any[]=[];console.info=(line:string)=>logs.push(JSON.parse(line));
 let fetches=0;globalThis.fetch=async()=>{fetches++;return Response.json({});};
 try{
  for(const [email,customEnv,gate] of [[42,env,'input'],['sergei@example.test',{...env,ADMIN_EMAILS:' , '},'admin_configuration'],['outside@example.test',env,'allowlist']] as const){
   logs.length=0;const response=await call({action:'request',email},'',customEnv);
   assert.equal(response.status,202);const id=response.headers.get('X-Mira-Recovery-Request-Id');assert.match(id!,/^[0-9a-f-]{36}$/);
   assert.deepEqual(logs.map(v=>v.outcome),['received','not_dispatched']);assert.equal(logs[1].gate,gate);assert.ok(logs.every(v=>v.request_id===id&&v.provider_status===null));
   assert.ok(!JSON.stringify(logs).includes('@'));assert.ok(!(await response.text()).includes(gate));
  }
  assert.equal(fetches,0);
  logs.length=0;assert.equal((await call({action:'request',email:'sergei@example.test'},'',env,{Origin:'https://evil.example'})).status,403);assert.equal(fetches,0);assert.equal(logs.length,0);
 }finally{globalThis.fetch=originalFetch;console.info=originalInfo;}
});
test('background recovery records provider status, timeout and transport failures with identical public replies',async()=>{
 const originalFetch=globalThis.fetch,originalInfo=console.info,logs:any[]=[];console.info=(line:string)=>logs.push(JSON.parse(line));
 const privateDetail='sergei@example.test password-secret token-secret '+env.SUPABASE_SERVICE_ROLE_KEY;
 let publicBody='';
 try{
  for(const scenario of [200,202,400,401,403,429,500,503,'timeout','transport_failure'] as const){
   logs.length=0;let finish!:(response:Response)=>void,fail!:(error:Error)=>void;const pending=new Promise<Response>((resolve,reject)=>{finish=resolve;fail=reject;});let sent=0;
   globalThis.fetch=async(input,init)=>{sent++;const url=new URL(String(input));assert.equal(url.href,env.SUPABASE_URL+'/auth/v1/recover?redirect_to='+encodeURIComponent(PASSWORD_REDIRECT));assert.equal(init?.method,'POST');assert.equal(new Headers(init?.headers).get('apikey'),env.SUPABASE_SERVICE_ROLE_KEY);assert.deepEqual(JSON.parse(String(init?.body)),{email:'alina@example.test'});return pending;};
   const jobs:Promise<unknown>[]=[];
   const response=await onRequest({request:new Request(origin+'/api/admin/password',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action:'request',email:' ALINA@example.test '})}),env,waitUntil:p=>jobs.push(p)});
   assert.equal(response.status,202);assert.equal(sent,1);assert.equal(jobs.length,1);const text=await response.text();if(!publicBody)publicBody=text;assert.equal(text,publicBody);
   assert.deepEqual(logs.map(v=>v.outcome),['received','dispatch_started']);
   if(typeof scenario==='number')finish(new Response(privateDetail,{status:scenario}));else fail(scenario==='timeout'?new DOMException(privateDetail,'AbortError'):new Error(privateDetail));
   await Promise.all(jobs);const final=logs.at(-1);assert.equal(final.outcome,typeof scenario==='number'?(scenario<300?'provider_accepted':'provider_rejected'):scenario);assert.equal(final.provider_status,typeof scenario==='number'?scenario:null);
   const id=response.headers.get('X-Mira-Recovery-Request-Id');assert.match(id!,/^[0-9a-f-]{36}$/);assert.ok(logs.every(v=>v.request_id===id&&v.event==='crm_password_recovery'&&v.gate===null&&Number.isFinite(v.elapsed_ms)));
   assert.deepEqual(Object.keys(final).sort(),['elapsed_ms','event','gate','outcome','provider_status','request_id']);
   const serialized=JSON.stringify(logs);for(const secret of [privateDetail,'@','password-secret','token-secret',env.SUPABASE_SERVICE_ROLE_KEY,env.SUPABASE_URL])assert.ok(!serialized.includes(secret));
  }
 }finally{globalThis.fetch=originalFetch;console.info=originalInfo;}
});
test('invitation and recovery proofs are validated, cookie is encrypted and update is self-only/single-session',async()=>{
 const original=globalThis.fetch;
 try{for(const type of ['invite','recovery']){
  const f=fixture();globalThis.fetch=f.fetchMock;
  const r=await call({action:'exchange',type,token_hash:'valid-one-time-hash-fixture'});assert.equal(r.status,200);const data=await r.json();const ck=cookieOf(r);const flags=r.headers.get('Set-Cookie')!;
  assert.match(flags,/Secure; HttpOnly; SameSite=Strict; Max-Age=900/);assert.ok(!flags.includes(f.token));assert.ok(!flags.includes(env.SUPABASE_SERVICE_ROLE_KEY));assert.ok(!JSON.stringify(data).includes('token'));assert.equal((await call({action:'exchange',type,token_hash:'valid-one-time-hash-fixture'})).status,401);
  assert.equal((await call({action:'status'},ck)).status,200);
  assert.equal((await call({action:'update',nonce:'wrong',password:'New strong password 123',confirmation:'New strong password 123'},ck)).status,403);
  assert.equal((await call({action:'update',nonce:data.nonce,password:'short',confirmation:'different'},ck)).status,400);
  assert.equal((await call({action:'update',nonce:data.nonce,password:'New strong password 123',confirmation:'New strong password 123',userId:randomUUID()},ck)).status,400);
  const update=await call({action:'update',nonce:data.nonce,password:'New strong password 123',confirmation:'New strong password 123'},ck);assert.equal(update.status,200);assert.deepEqual(await update.json(),{ok:true,session_revoked:true});assert.match(update.headers.get('Set-Cookie')!,/Max-Age=0/);
  assert.equal(f.calls.filter(c=>c.method==='PUT').length,1);assert.equal((await call({action:'status'},ck)).status,401);assert.equal((await call({action:'exchange',type,access_token:f.token})).status,401);
  const signIn=await login({request:new Request(origin+'/api/admin/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:f.user.email,password:'New strong password 123'})}),env});assert.equal(signIn.status,200);assert.equal((await signIn.json()).access_token,'regular-login-token');
  assert.ok(f.calls.every(c=>!c.url.pathname.includes('/rest/')));
 }}finally{globalThis.fetch=original;}
});
test('invalid, expired, unconfirmed, unauthorized, stale, tampered and password-login sessions cannot change a password',async()=>{
 const original=globalThis.fetch,f=fixture();globalThis.fetch=f.fetchMock;
 try{
  assert.equal((await call({action:'exchange',type:'recovery',token_hash:'expired-token-hash-fixture'})).status,401);
  assert.equal((await call({action:'exchange',type:'magiclink',access_token:f.token})).status,401);
  const confirmed=f.user.email_confirmed_at;f.user.email_confirmed_at='';assert.equal((await call({action:'exchange',type:'recovery',access_token:f.token})).status,401);f.user.email_confirmed_at=confirmed;
  assert.equal((await call({action:'update',nonce:'x',password:'Valid long password',confirmation:'Valid long password'})).status,401);
  assert.equal((await call({action:'exchange',type:'recovery',access_token:f.token},'',env,{Origin:'https://evil.example'})).status,403);
  assert.equal((await call({action:'exchange',type:'recovery',access_token:f.token},'',{...env,ADMIN_EMAILS:'other@example.test'})).status,401);
  const expired=makeToken(f.user.id,{exp:1}),normal=makeToken(f.user.id,{amr:[{method:'password',timestamp:Math.floor(Date.now()/1000)}]}),old=makeToken(f.user.id,{amr:[{method:'otp',timestamp:1}]});
  const validFetch=f.fetchMock;
  globalThis.fetch=async(input,init={})=>String(input).endsWith('/user')?Response.json(f.user):validFetch(input,init);
  for(const token of [expired,normal,old])assert.equal((await call({action:'exchange',type:'recovery',access_token:token})).status,401);
  globalThis.fetch=validFetch;
  const r=await call({action:'exchange',type:'recovery',access_token:f.token});assert.equal(r.status,200);const ck=cookieOf(r),data=await r.json();
  assert.equal((await call({action:'status'},ck.slice(0,-8)+'tampered')).status,401);
  const now=Date.now;try{const later=now()+901000;Date.now=()=>later;assert.equal((await call({action:'status'},ck)).status,401);}finally{Date.now=now;}
  f.user.updated_at='2026-12-08T00:00:00Z';assert.equal((await call({action:'update',nonce:data.nonce,password:'Valid long password',confirmation:'Valid long password'},ck)).status,401);
  assert.equal(f.calls.filter(c=>c.method==='PUT').length,0);
  assert.ok(passwordError('twelve-plus-characters','different'));assert.ok(passwordError('😃'.repeat(30),'😃'.repeat(30)));assert.equal(passwordError('  Valid passphrase 123  ','  Valid passphrase 123  '),null);
 }finally{globalThis.fetch=original;}
});
test('provider failures never disclose raw errors and a saved password is reported separately from failed revocation',async()=>{
 const original=globalThis.fetch,f=fixture();globalThis.fetch=f.fetchMock;
 try{
  const r=await call({action:'exchange',type:'recovery',access_token:f.token});assert.equal(r.status,200);const ck=cookieOf(r),data=await r.json();
  globalThis.fetch=async(input,init)=>String(input).includes('/logout')?Response.json({error:'sensitive upstream detail'},{status:503}):f.fetchMock(input,init);
  const update=await call({action:'update',nonce:data.nonce,password:'Changed password 123',confirmation:'Changed password 123'},ck);
  assert.equal(update.status,200);assert.deepEqual(await update.json(),{ok:true,session_revoked:false});assert.match(update.headers.get('Set-Cookie')!,/Max-Age=0/);
  assert.equal((await call({action:'status'},ck)).status,401);
  globalThis.fetch=async()=>Response.json({error:'sensitive upstream detail'},{status:503});
  const unavailable=await call({action:'exchange',type:'recovery',access_token:f.token});assert.equal(unavailable.status,503);assert.ok(!(await unavailable.text()).includes('sensitive upstream detail'));
 }finally{globalThis.fetch=original;}
});
test('bootstrap scrubs credentials/errors/PKCE before app scripts and preserves only the opaque CRM lead',()=>{
 const source=readFileSync('public/admin-auth-callback.js','utf8'),id=randomUUID();
 const run=(href:string)=>{const location=new URL(href),window:any={location,addEventListener(){},dispatchEvent(){},history:{replaceState(_a:any,_b:any,path:string){window.location=new URL(path,origin);}}};vm.runInNewContext(source,{window,URL,URLSearchParams,Object,Event});return window;};
 const w=run(origin+'/admin/leads?lead='+id+'#access_token=secret-access&refresh_token=secret-refresh&type=recovery');
 assert.equal(w.location.href,origin+'/admin/leads?lead='+id);assert.deepEqual(JSON.parse(JSON.stringify(w.__miraPasswordCallback)),{type:'recovery',access_token:'secret-access'});assert.ok(!JSON.stringify(w.__miraPasswordCallback).includes('secret-refresh'));
 for(const suffix of ['#error=access_denied&error_code=otp_expired&error_description=sensitive','?code=pkce-secret','?token_hash=aaaaaaaaaaaaaaaaaaaa&type=invite&next=https://evil.example']){
  const v=run(origin+'/admin/leads'+suffix);assert.equal(v.location.href,origin+'/admin/leads');assert.ok(v.__miraPasswordCallback);
 }
 const duplicate=run(origin+'/admin/leads?type=recovery#access_token=secret&type=invite');assert.equal(duplicate.__miraPasswordCallback.invalid,true);
 assert.ok(readFileSync('public/_headers','utf8').includes("script-src 'self'"));
});
