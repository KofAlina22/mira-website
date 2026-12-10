import { config, reply } from './_shared.ts';
import type { AdminContext } from './_shared.ts';

export const PASSWORD_REDIRECT = 'https://ai-mira.tech/admin/leads';
const COOKIE = '__Host-mira-password';
const LIFETIME = 15 * 60;
const INVALID_LINK = 'This password link is invalid, expired or already used. Request a new link.';
const GENERIC_REQUEST = 'If this address is authorized, a password link will arrive. Check your inbox or request a new link later.';
type Ticket = { token:string; userId:string; updatedAt:string; nonce:string; expires:number };
type PasswordContext = AdminContext & { waitUntil?: (work:Promise<unknown>)=>void };
class AuthRedirectError extends Error {
  status:number;
  constructor(status:number){super('AUTH_REDIRECT_REJECTED');this.status=status;}
}
const encode = (v:Uint8Array) => btoa(String.fromCharCode(...v)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decode = (v:string) => Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const cookie = (value:string,age=LIFETIME) => `${COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`;
function result(body:unknown,status=200,value?:string,age=LIFETIME) {
  const r=reply(body,status);r.headers.set('Referrer-Policy','no-referrer');
  if(value!==undefined)r.headers.set('Set-Cookie',cookie(value,age));return r;
}
const invalid = () => result({error:INVALID_LINK,code:'INVALID_LINK'},401,'',0);
function allowed(email:unknown,env:AdminContext['env']) {
  return typeof email==='string' && (env.ADMIN_EMAILS??'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean).includes(email.trim().toLowerCase());
}
async function ticketKey(secret:string) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`mira-password-ticket-v1\0${secret}`));
  return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
}
async function seal(ticket:Ticket,secret:string) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(COOKIE)},await ticketKey(secret),new TextEncoder().encode(JSON.stringify(ticket)));
  return `${encode(iv)}.${encode(new Uint8Array(data))}`;
}
async function open(request:Request,secret:string):Promise<Ticket|null> {
  try {
    const values=(request.headers.get('Cookie')??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+'='));
    if(values.length!==1)return null;
    const [iv,data,extra]=values[0].slice(COOKIE.length+1).split('.');if(extra||!iv||!data||data.length>5000)return null;
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:new TextEncoder().encode(COOKIE)},await ticketKey(secret),decode(data));
    const t=JSON.parse(new TextDecoder().decode(clear));
    if(typeof t.token!=='string'||t.token.length>2048||typeof t.userId!=='string'||typeof t.updatedAt!=='string'||typeof t.nonce!=='string'||typeof t.expires!=='number'||t.expires<=Date.now()/1000||t.expires>Date.now()/1000+LIFETIME+5)return null;
    return t;
  }catch{return null;}
}
function claims(token:string):Record<string,any>|null {
  try {return JSON.parse(new TextDecoder().decode(decode(token.split('.')[1])));}catch{return null;}
}
export function passwordError(value:unknown,confirmation:unknown) {
  if(typeof value!=='string'||typeof confirmation!=='string'||value!==confirmation)return 'Passwords must match.';
  if([...value].length<12||!value.trim()||new TextEncoder().encode(value).length>72)return 'Use at least 12 characters and at most 72 UTF-8 bytes.';
  return null;
}

export async function onRequest(context:PasswordContext):Promise<Response> {
  const {request,env}=context;
  if(request.method!=='POST')return result({error:'Method not allowed.'},405);
  const url=new URL(request.url);
  // Callbacks and email requests are for the production CRM only, never a preview redirect.
  if(url.origin!=='https://ai-mira.tech'||request.headers.get('Origin')!==url.origin)return result({error:'Open the production CRM to manage your password.'},403);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return result({error:'JSON required.'},415);
  const cfg=config(env);if(!cfg)return result({error:'Password recovery is temporarily unavailable.'},503);
  async function auth(path:string,method='GET',body?:unknown,token?:string) {
    const control=new AbortController(),timer=setTimeout(()=>control.abort(),6500);
    try{
      // Manual works on pre-2026-12-22 Workers without a compatibility flag; never forward credentials.
      const response=await fetch(`${cfg!.url}/auth/v1/${path}`,{method,redirect:'manual',signal:control.signal,headers:{apikey:cfg!.key,'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
      if(response.status>=300&&response.status<400){
        try{await response.body?.cancel();}catch{/* Reject even if discarding the body fails. */}
        throw new AuthRedirectError(response.status);
      }
      return response;
    }finally{clearTimeout(timer);}
  }
  async function verified(token:string) {
    const r=await auth('user','GET',undefined,token);if(r.status>=500||r.status===429)throw Error('AUTH_UNAVAILABLE');if(!r.ok)return null;
    const user=await r.json() as Record<string,any>;
    if(!allowed(user.email,env)||typeof user.id!=='string'||typeof user.updated_at!=='string'||!(user.email_confirmed_at||user.confirmed_at))return null;
    return user;
  }
  try {
    if(Number(request.headers.get('Content-Length'))>4096)return result({error:'Request too large.'},413);
    const reader=request.body?.getReader();const chunks:Uint8Array[]=[];let count=0;
    if(reader)while(true){const {done,value}=await reader.read();if(done)break;count+=value.length;if(count>4096){await reader.cancel();return result({error:'Request too large.'},413);}chunks.push(value);}
    const bytes=new Uint8Array(count);let position=0;for(const chunk of chunks){bytes.set(chunk,position);position+=chunk.length;}
    let body:Record<string,unknown>;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{return result({error:'Invalid request.'},400);}
    if(!body||typeof body!=='object'||Array.isArray(body))return result({error:'Invalid request.'},400);
    const action=body.action;
    const fields:Record<string,string[]>={request:['action','email'],exchange:['action','type','token_hash','access_token'],status:['action'],update:['action','nonce','password','confirmation'],cancel:['action']};
    if(typeof action!=='string'||!Object.hasOwn(fields,action)||Object.keys(body).some(k=>!fields[action].includes(k)))return result({error:'Invalid request.'},400);
    if(action==='request') {
      const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
      const requestId=crypto.randomUUID(),started=Date.now();
      const diagnostic=(outcome:'received'|'not_dispatched'|'dispatch_started'|'provider_accepted'|'provider_rejected'|'timeout'|'transport_failure',providerStatus:number|null=null,gate:'input'|'admin_configuration'|'allowlist'|null=null)=>{
        // Fixed fields only: never log the address, account state, URL, headers, body or exception.
        console.info(JSON.stringify({event:'crm_password_recovery',request_id:requestId,outcome,provider_status:providerStatus,gate,elapsed_ms:Math.max(0,Date.now()-started)}));
      };
      diagnostic('received');
      const work=async()=>{
        const gate=!(email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))?'input':!(env.ADMIN_EMAILS??'').split(',').some(s=>s.trim())?'admin_configuration':!allowed(email,env)?'allowlist':null;
        if(gate){diagnostic('not_dispatched',null,gate);return;}
        diagnostic('dispatch_started');
        try{
          const response=await auth(`recover?redirect_to=${encodeURIComponent(PASSWORD_REDIRECT)}`,'POST',{email});
          diagnostic(response.ok?'provider_accepted':'provider_rejected',response.status);
        }catch(error){
          if(error instanceof AuthRedirectError)diagnostic('provider_rejected',error.status);
          else diagnostic(error instanceof DOMException&&['AbortError','TimeoutError'].includes(error.name)?'timeout':'transport_failure');
        }
      };
      // Uniform response: existing Pages lifetime hook keeps email I/O out of the observable request path.
      if(context.waitUntil)context.waitUntil(work());else await work();
      const response=result({message:GENERIC_REQUEST},202);
      response.headers.set('X-Mira-Recovery-Request-Id',requestId);
      return response;
    }
    if(action==='exchange') {
      if(body.type!=='invite'&&body.type!=='recovery')return invalid();
      let token=body.access_token;
      if(body.token_hash!==undefined) {
        if(typeof body.token_hash!=='string'||body.token_hash.length<16||body.token_hash.length>512||body.access_token!==undefined)return invalid();
        const r=await auth('verify','POST',{token_hash:body.token_hash,type:body.type});if(r.status>=500||r.status===429)throw Error('AUTH_UNAVAILABLE');if(!r.ok)return invalid();
        token=(await r.json() as Record<string,unknown>).access_token;
      }
      if(typeof token!=='string'||token.length>2048)return invalid();
      // Decode claims only AFTER Supabase verifies the token, current user and current session.
      const user=await verified(token);if(!user)return invalid();
      const c=claims(token),now=Date.now()/1000;
      const freshOtp=c&&Array.isArray(c.amr)&&c.amr.some((a:any)=>a&&['otp','recovery','invite'].includes(a.method)&&typeof a.timestamp==='number'&&a.timestamp<=now+30&&a.timestamp>=now-LIFETIME);
      if(!c||c.sub!==user.id||c.role!=='authenticated'||typeof c.session_id!=='string'||!/^[0-9a-f-]{36}$/i.test(c.session_id)||typeof c.exp!=='number'||c.exp<=now||!freshOtp)return invalid();
      const ticket:Ticket={token,userId:user.id,updatedAt:user.updated_at,nonce:crypto.randomUUID(),expires:Math.min(now+LIFETIME,c.exp)};
      return result({ok:true,nonce:ticket.nonce},200,await seal(ticket,cfg.key));
    }
    const ticket=await open(request,cfg.key);
    if(action==='cancel') {
      if(ticket)try{await auth('logout?scope=local','POST',undefined,ticket.token);}catch{/* Clear local capability regardless. */}
      return result({ok:true},200,'',0);
    }
    if(!ticket)return invalid();
    const user=await verified(ticket.token);
    if(!user||user.id!==ticket.userId||user.updated_at!==ticket.updatedAt)return invalid();
    if(action==='status')return result({ok:true,nonce:ticket.nonce});
    if(typeof body.nonce!=='string'||body.nonce!==ticket.nonce)return result({error:'Invalid request.'},403);
    const error=passwordError(body.password,body.confirmation);if(error)return result({error,code:'PASSWORD_POLICY'},400);
    const update=await auth('user','PUT',{password:body.password},ticket.token);
    if(!update.ok){
      if([400,422].includes(update.status))return result({error:'Choose a different, stronger password that meets the account policy.',code:'PASSWORD_POLICY'},400);
      if([401,403].includes(update.status))return invalid();
      return result({error:'Password update is temporarily unavailable. Try again.'},503);
    }
    // A consumed recovery session is never promoted to a regular CRM login session.
    let revoked=false;try{revoked=(await auth('logout?scope=local','POST',undefined,ticket.token)).ok;}catch{/* Password has already changed. */}
    return result({ok:true,session_revoked:revoked},200,'',0);
  }catch{return result({error:'Password recovery is temporarily unavailable. Request a new link if necessary.'},503);}
}
