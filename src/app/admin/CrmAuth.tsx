import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import miraLogo from '../../assets/mira-wordmark-header.png';
import '../../styles/admin.css';
import '../../styles/admin-auth.css';

type Mode = 'checking'|'login'|'request'|'requested'|'password'|'invalid'|'complete';
const sessionKey='mira_admin_session';
const hasCallback=()=>Object.hasOwn(window,'__miraPasswordCallback');
async function passwordApi(body:unknown) {
  const response=await fetch('/api/admin/password',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await response.json().catch(()=>({}));return {response,data};
}
export function CrmCallbackGate({children}:{children:ReactNode}) {
  const [callback,setCallback]=useState(()=>hasCallback()?1:0);
  useEffect(()=>{const changed=()=>setCallback(value=>value+1);window.addEventListener('mira:password-callback',changed);return()=>window.removeEventListener('mira:password-callback',changed);},[]);
  return callback ? <CrmAuth key={callback} done={()=>setCallback(0)}/> : <>{children}</>;
}
export function CrmAuth({done}:{done:()=>void}) {
  const [mode,setMode]=useState<Mode>('checking'),[email,setEmail]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[nonce,setNonce]=useState('');
  const started=useRef<Promise<{response:Response;data:any}>|null>(null);
  const hadCallback=useRef(hasCallback());
  useEffect(()=>{
    let active=true;
    if(!started.current){
      const callback=(window as any).__miraPasswordCallback;
      delete (window as any).__miraPasswordCallback;
      if(callback){
        sessionStorage.removeItem(sessionKey);
        started.current=callback.invalid?Promise.resolve({response:new Response(null,{status:401}),data:{}}):passwordApi({action:'exchange',...callback});
      }else started.current=passwordApi({action:'status'});
    }
    started.current.then(({response,data})=>{
      if(!active)return;
      if(response.ok&&data.ok){setNonce(data.nonce);setMode('password');}
      else setMode(hadCallback.current?'invalid':'login');
    }).catch(()=>{if(active){setError('Authentication is temporarily unavailable.');setMode(hadCallback.current?'invalid':'login');}});
    return()=>{active=false;};
  },[]);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError('');
    const form=new FormData(event.currentTarget);
    try{
      if(mode==='login'){
        const r=await fetch('/api/admin/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.trim(),password:form.get('password')})});
        const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.error||'Unable to sign in.');
        sessionStorage.setItem(sessionKey,data.access_token);done();
      }else if(mode==='request'){
        const {response,data}=await passwordApi({action:'request',email:email.trim()});if(!response.ok)throw Error(data.error||'Recovery is temporarily unavailable.');setMode('requested');
      }else if(mode==='password'){
        const password=String(form.get('password')??''),confirmation=String(form.get('confirmation')??'');
        if(password!==confirmation)throw Error('Passwords must match.');
        if([...password].length<12||!password.trim()||new TextEncoder().encode(password).length>72)throw Error('Use at least 12 characters and at most 72 UTF-8 bytes.');
        const {response,data}=await passwordApi({action:'update',nonce,password,confirmation});
        if(response.status===401){setMode('invalid');setNonce('');return;}
        if(!response.ok)throw Error(data.error||'Unable to update password.');
        sessionStorage.removeItem(sessionKey);setNonce('');setMode('complete');
        if(data.session_revoked===false)setError('Password changed. The recovery session could not be revoked; do not reuse this link. Sign in with your new password.');
      }
    }catch(e){setError(e instanceof Error?e.message:'Authentication failed.');}finally{setBusy(false);}
  }
  async function leave(next:Mode){setBusy(true);try{await passwordApi({action:'cancel'});}catch{/* No credentials are retained client-side. */}setNonce('');setError('');setMode(next);setBusy(false);}
  const title=mode==='password'?'Set your password':mode==='request'?'Reset your password':mode==='requested'?'Check your inbox':mode==='invalid'?'Password link unavailable':mode==='complete'?'Password updated':mode==='checking'?'Checking secure link…':'Lead dashboard';
  return <main className="crm-auth core-ui"><form onSubmit={submit} aria-label="CRM authentication"><img src={miraLogo} alt="MIRA"/><p className="c-eyebrow">Private workspace</p><h1>{title}</h1>
    {mode==='login'&&<><p>Sign in with your authorised MIRA account.</p><label>Email<input name="email" type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input name="password" type="password" autoComplete="current-password" required/></label><button className="c-btn c-btn--primary" disabled={busy}>Sign in</button><button type="button" className="c-btn c-btn--link" disabled={busy} onClick={()=>{setError('');setMode('request');}}>Forgot password?</button></>}
    {mode==='request'&&<><p>Enter your MIRA account email. Use this for initial password setup too if your invitation has expired.</p><label>Email<input name="email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><button className="c-btn c-btn--primary" disabled={busy}>Send password link</button></>}
    {mode==='requested'&&<p role="status">If this address is authorized, a password link will arrive. Check your inbox or request a new link later.</p>}
    {mode==='password'&&<><p>Choose a new password for the account verified by your invitation or recovery link. Use at least 12 characters and at most 72 UTF-8 bytes.</p><label>New password<input name="password" type="password" autoComplete="new-password" required/></label><label>Confirm new password<input name="confirmation" type="password" autoComplete="new-password" required/></label><button className="c-btn c-btn--primary" disabled={busy}>Save password</button></>}
    {mode==='invalid'&&<><p role="alert">This password link is invalid, expired or already used. Request a new link to continue.</p><button type="button" className="c-btn c-btn--primary" disabled={busy} onClick={()=>void leave('request')}>Request a new password link</button></>}
    {mode==='complete'&&<p role="status">Sign in with your new password.</p>}
    {error&&<div className="crm-auth__error" role="alert">{error}</div>}
    {!['login','checking'].includes(mode)&&<button type="button" className="c-btn c-btn--link" disabled={busy} onClick={()=>void leave('login')}>Back to sign in</button>}
    <a className="c-btn c-btn--link crm-auth__home" href="/">← Back to MIRA</a>
  </form></main>;
}
