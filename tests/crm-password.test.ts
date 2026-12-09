import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {onRequest,passwordError,PASSWORD_REDIRECT} from '../functions/api/admin/password.ts';
import {onRequest as login} from '../functions/api/admin/session.ts';

const origin='https://ai-mira.tech';
const env={SUPABASE_URL:'https://auth.mock.test',SUPABASE_SERVICE_ROLE_KEY:'test-only-server-key',ADMIN_EMAILS:'sergei@example.test,alina@example.test',GROWTH_CRM_ENABLED:'false'};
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
  await Promise.all(jobs);assert.equal(f.calls.length,1);assert.equal(f.calls[0].url.searchParams.get('redirect_to'),PASSWORD_REDIRECT);assert.equal(f.calls[0].body.email,'sergei@example.test');
  globalThis.fetch=async()=>new Response(null,{status:429});assert.deepEqual(await (await call({action:'request',email:'sergei@example.test'})).json(),await good.json());
 }finally{globalThis.fetch=original;}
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
