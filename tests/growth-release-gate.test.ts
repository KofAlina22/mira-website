import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

test('release gate: actual base RPC, reordered/missing events, cap and optional trigger failure', async()=>{
 const db=new PGlite();
 try {
  await db.exec('create role anon;create role authenticated;create role service_role;');
  for(const f of ['supabase/migrations/202608050001_create_early_access_leads.sql','supabase/migrations/202608060001_design_partner_crm.sql','tests/fixtures/platform-api.sql','docs/sql/growth-analytics-v1.sql'])await db.exec(readFileSync(f,'utf8'));
  const q=async(sql:string,params:any[]=[]) => (await db.query<any>(sql,params)).rows;
  // Signature is from the pinned platform source, not the previous hand-written double.
  const args=(await q("select proargnames,pg_get_function_result(oid) result from pg_proc where oid='api.submit_early_access_lead(text,boolean,text,text,text,text,text,text,text,text)'::regprocedure"))[0];
  assert.deepEqual(args.proargnames.slice(0,10),['p_email','p_early_access_consent','p_source','p_locale','p_utm_source','p_utm_medium','p_utm_campaign','p_referrer','p_country','p_device']);assert.match(args.result,/inserted boolean, lead_id uuid/);
  const ctx={visit_id:randomUUID(),page_id:randomUUID(),attempt_id:randomUUID(),source:'hero',path:'/',channel:'Direct',device:'Desktop'};
  const lead=(email:string)=>({p_email:email,p_early_access_consent:true,p_source:'hero',p_device:'Desktop',channel:'Direct'});
  const submit=async(email:string,context:any=ctx)=>(await q('select api.submit_early_access_growth_v1($1::jsonb,$2::jsonb,false) r',[JSON.stringify(lead(email)),JSON.stringify(context)]))[0].r;
  const event=async(name:string,extra={})=>q('select api.record_growth_event_v1($1::jsonb)',[JSON.stringify({...ctx,...extra,event_id:randomUUID(),name})]);
  const today=new Date().toISOString().slice(0,10);const report=async()=>(await q('select api.growth_report_v1($1,$1) r',[today]))[0].r;
  const newLead=await submit('late@acme.test');assert.equal(newLead.inserted,true);
  let r=await report();assert.equal(r.funnel.visits,0);assert.equal(r.quality.visits_missing_page_view,1);assert.equal(r.funnel.visit_to_lead,null);assert.equal(r.funnel.form_open_to_lead,null);
  await event('form_submit');await event('page_view');
  r=await report();assert.equal(r.funnel.visits,1);assert.equal(r.funnel.new_leads,1);assert.equal(r.funnel.visit_to_lead,1);assert.equal(r.quality.attempts_missing_form_open,1);assert.equal(r.funnel.form_open_to_lead,null);assert.ok(r.ctas.every((c:any)=>c.conversion===null));
  await event('form_open');await event('form_start');await event('form_open');
  r=await report();assert.equal(r.funnel.form_opens,1);assert.equal(r.funnel.form_open_to_lead,1);assert.equal(r.quality.attempts_missing_form_open,0);
  // Lost page_view in another visit must not silently yield a biased healthy-subset rate.
  const missing={visit_id:randomUUID(),page_id:randomUUID(),attempt_id:randomUUID()};await event('form_open',missing);
  r=await report();assert.equal(r.funnel.visit_to_lead,null);assert.equal(r.funnel.form_open_to_lead,null);assert.ok(r.segments.every((s:any)=>s.conversion===null));assert.ok(r.trends.every((t:any)=>t.conversion===null));
  await event('page_view',missing);r=await report();assert.equal(r.funnel.visit_to_lead,.5);assert.equal(r.funnel.form_open_to_lead,.5);
  // A public-event limit must not discard a confirmed server conversion.
  await q("insert into mira_growth.events(event_id,visit_id,page_id,attempt_id,name,cta,path) select gen_random_uuid(),$1,$2,$3,'form_error','hero','/' from generate_series(1,500)",[ctx.visit_id,ctx.page_id,ctx.attempt_id]);
  const capAttempt={...ctx,attempt_id:randomUUID()};assert.equal((await submit('cap@acme.test',capAttempt)).inserted,true);
  assert.equal((await q("select count(*)::int n from mira_growth.events where attempt_id=$1 and name='lead_created'",[capAttempt.attempt_id]))[0].n,1);
  // Optional milestone storage unavailable: insertion and status updates still succeed.
  await db.exec('alter table mira_growth.milestones rename to unavailable_milestones;');
  const survivor=await submit('trigger-safe@acme.test',null);assert.equal(survivor.inserted,true);
  await q('select api.update_growth_lead_v1($1,$2,$3)',[survivor.lead_id,'contacted','Retain note']);
  assert.equal((await q('select status from public.early_access_leads where id=$1',[survivor.lead_id]))[0].status,'contacted');
  await db.exec('alter table mira_growth.unavailable_milestones rename to milestones;');
  // Event-table failure remains isolated to telemetry, not the committed lead.
  await db.exec('alter table mira_growth.events rename to unavailable_events;');
  assert.equal((await submit('telemetry-safe@acme.test')).inserted,true);
  assert.equal((await q("select count(*)::int n from public.early_access_leads where email='telemetry-safe@acme.test'"))[0].n,1);
 }finally{await db.close();}
});
