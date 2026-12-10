import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';

// Reuse the installed Wrangler toolchain; no new application dependency or live service.
const require=createRequire(import.meta.url);
const tooling=createRequire(process.env.WRANGLER_PACKAGE_JSON||require.resolve('wrangler'));
const {Miniflare,Log,LogLevel,convertV4MiniflareOptions}=tooling('miniflare');
const {build}=tooling('esbuild');
const date='2026-12-09';
const env={SUPABASE_URL:'https://auth.fixture.test',SUPABASE_SERVICE_ROLE_KEY:'test-only-server-key',ADMIN_EMAILS:'founder@example.test'};
const origin='https://ai-mira.tech';
const escaped='https://redirect.fixture.test/credentials-must-not-arrive';

function runtime(script,outboundService,compatibilityFlags=[]){
 const options={modules:true,script,compatibilityDate:date,compatibilityFlags,bindings:env,outboundService,cf:false,log:new Log(LogLevel.ERROR)};
 return new Miniflare(convertV4MiniflareOptions?convertV4MiniflareOptions(options):options);
}

const compiled=build({stdin:{contents:`
 import {onRequest} from ${JSON.stringify(resolve('functions/api/admin/password.ts'))};
 export default {async fetch(request,env,ctx){
  const diagnostics=[],pending=[],info=console.info;console.info=line=>diagnostics.push(JSON.parse(line));
  try{
   const response=await onRequest({request,env,waitUntil:promise=>{ctx.waitUntil(promise);pending.push(promise);}});
   // Drain background work only in this test harness, to assert its terminal outcome without polling.
   await Promise.all(pending);
   return Response.json({status:response.status,body:await response.json(),headers:Object.fromEntries(response.headers),diagnostics});
  }finally{console.info=info;}
 }};`,resolveDir:process.cwd(),loader:'ts'},bundle:true,format:'esm',platform:'browser',target:'es2022',write:false});

function fixture(){
 const user={id:randomUUID(),email:'founder@example.test',email_confirmed_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z'};
 const token='eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',session_id:randomUUID(),exp:Math.floor(Date.now()/1000)+3600,amr:[{method:'otp',timestamp:Math.floor(Date.now()/1000)}]})).toString('base64url')+'.test-signature';
 const state={user,token,calls:[],escaped:0,updates:0,revoked:false,redirect:null};
 state.fetch=async request=>{
  const url=new URL(request.url);
  if(url.hostname==='redirect.fixture.test'){state.escaped++;return Response.json({});}
  assert.equal(url.origin,env.SUPABASE_URL);assert.equal(request.headers.get('apikey'),env.SUPABASE_SERVICE_ROLE_KEY);
  const text=await request.text(),body=text?JSON.parse(text):null;
  const operation=url.pathname.endsWith('/recover')?'recover':url.pathname.endsWith('/verify')?'verify':url.pathname.endsWith('/logout')?'logout':url.pathname.endsWith('/user')?(request.method==='PUT'?'update':'user'):'unexpected';
  state.calls.push({operation,url,method:request.method,body});
  if(state.redirect?.operation===operation){
   // 304 intentionally has no Location: the helper must reject by status, not header presence.
   return new Response(null,{status:state.redirect.status,headers:state.redirect.status===304?{}:{Location:escaped}});
  }
  if(operation==='recover'){
   assert.equal(request.method,'POST');assert.equal(url.searchParams.get('redirect_to'),origin+'/admin/leads');assert.deepEqual(body,{email:user.email});
   return Response.json({});
  }
  if(operation==='verify'){
   assert.equal(request.method,'POST');assert.deepEqual(body,{token_hash:'valid-test-token-hash',type:'recovery'});
   return Response.json({access_token:token});
  }
  assert.equal(request.headers.get('Authorization'),`Bearer ${token}`);
  if(state.revoked)return Response.json({},{status:401});
  if(operation==='user')return Response.json(user);
  if(operation==='update'){
   assert.deepEqual(Object.keys(body),['password']);state.updates++;user.updated_at=new Date().toISOString();return Response.json(user);
  }
  if(operation==='logout'){assert.equal(url.searchParams.get('scope'),'local');state.revoked=true;return new Response(null,{status:204});}
  assert.fail('Unexpected Auth request');
 };
 return state;
}

async function call(mf,body,cookie=''){
 const response=await mf.dispatchFetch(origin+'/api/admin/password',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
 assert.equal(response.status,200);return response.json();
}
const cookieOf=response=>response.headers['set-cookie'].split(';')[0];

test('native workerd rejects redirect:error before I/O without its compatibility flag',async t=>{
 for(const [mode,flags,expected] of [['error',[],0],['manual',[],1],['error',['fetch_redirect_error'],1]]){
  let requests=0;
  const mf=runtime(`export default {async fetch(){try{const r=await fetch('${env.SUPABASE_URL}/auth/v1/recover',{method:'POST',redirect:'${mode}'});return Response.json({status:r.status});}catch(e){return Response.json({name:e.name,message:e.message});}}}`,async()=>{requests++;return Response.json({});},flags);
  try{
   const result=await(await mf.dispatchFetch(origin)).json();assert.equal(requests,expected);
   if(!expected){assert.equal(result.name,'TypeError');assert.match(result.message,/fetch_redirect_error/);t.diagnostic(`workerd ${date}, no flag: ${result.message}; outbound requests=0`);}
   else assert.deepEqual(result,{status:200});
  }finally{await mf.dispose();}
 }
});

test('actual Auth handler completes recovery, verification, password update and revocation in workerd',async()=>{
 const f=fixture(),mf=runtime((await compiled).outputFiles[0].text,f.fetch);
 try{
  const recovery=await call(mf,{action:'request',email:' FOUNDER@example.test '});assert.equal(recovery.status,202);
  assert.deepEqual(recovery.diagnostics.map(v=>v.outcome),['received','dispatch_started','provider_accepted']);assert.equal(recovery.diagnostics.at(-1).provider_status,200);
  assert.equal(f.calls.filter(v=>v.operation==='recover').length,1);
  const exchange=await call(mf,{action:'exchange',type:'recovery',token_hash:'valid-test-token-hash'});assert.equal(exchange.status,200);
  const cookie=cookieOf(exchange);assert.ok(!cookie.includes(f.token));assert.equal((await call(mf,{action:'status'},cookie)).status,200);
  const update=await call(mf,{action:'update',nonce:exchange.body.nonce,password:'New strong password 123',confirmation:'New strong password 123'},cookie);
  assert.equal(update.status,200);assert.deepEqual(update.body,{ok:true,session_revoked:true});assert.equal(f.updates,1);assert.equal(f.revoked,true);
  assert.equal((await call(mf,{action:'status'},cookie)).status,401);assert.equal(f.escaped,0);
  const diagnostics=JSON.stringify(recovery.diagnostics);for(const secret of [f.token,userEmail(f),env.SUPABASE_SERVICE_ROLE_KEY])assert.ok(!diagnostics.includes(secret));
 }finally{await mf.dispose();}
});

function userEmail(f){return f.user.email;}

test('workerd never follows 3xx responses from any Auth helper operation or forwards credentials',async()=>{
 let active=fixture();const mf=runtime((await compiled).outputFiles[0].text,request=>active.fetch(request));
 try{
  for(const status of [301,302,303,304,307,308])for(const operation of ['recover','verify','user','update','logout']){
   active=fixture();let result;
   if(operation==='recover'){
    active.redirect={operation,status};result=await call(mf,{action:'request',email:active.user.email});assert.equal(result.status,202);
    assert.equal(result.diagnostics.at(-1).outcome,'provider_rejected');assert.equal(result.diagnostics.at(-1).provider_status,status);
   }else if(operation==='verify'||operation==='user'){
    active.redirect={operation,status};result=await call(mf,operation==='verify'?{action:'exchange',type:'recovery',token_hash:'valid-test-token-hash'}:{action:'exchange',type:'recovery',access_token:active.token});
    assert.equal(result.status,503);assert.ok(!result.headers['set-cookie']);
   }else{
    const exchange=await call(mf,{action:'exchange',type:'recovery',access_token:active.token});assert.equal(exchange.status,200);
    active.redirect={operation,status};result=await call(mf,{action:'update',nonce:exchange.body.nonce,password:'New strong password 123',confirmation:'New strong password 123'},cookieOf(exchange));
    if(operation==='update'){assert.equal(result.status,503);assert.equal(active.updates,0);}
    else{assert.equal(result.status,200);assert.deepEqual(result.body,{ok:true,session_revoked:false});assert.equal(active.updates,1);}
   }
   assert.equal(active.escaped,0,`${operation} ${status} followed Location`);
   assert.ok(active.calls.some(v=>v.operation===operation));
   for(const secret of [escaped,active.token,env.SUPABASE_SERVICE_ROLE_KEY])assert.ok(!JSON.stringify(result).includes(secret));
  }
 }finally{await mf.dispose();}
});
