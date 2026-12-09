import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { PUBLIC_EMAIL_DOMAINS } from '../src/shared/growth.ts';

test('review SQL: real PostgreSQL semantics, measured cohorts, companies, privacy and permissions', async () => {
 const db = new PGlite();
 try {
  await db.exec('create role anon; create role authenticated; create role service_role;');
  for (const file of ['supabase/migrations/202608050001_create_early_access_leads.sql','supabase/migrations/202608060001_design_partner_crm.sql','tests/fixtures/platform-api.sql','docs/sql/growth-analytics-v1.sql']) await db.exec(readFileSync(file,'utf8'));
  const query=async(sql:string,args:any[]=[])=> (await db.query<any>(sql,args)).rows;
  const visit=randomUUID(),page=randomUUID(),attempt=randomUUID();
  const context={visit_id:visit,page_id:page,attempt_id:attempt,source:'hero',path:'/',channel:'LinkedIn',utm_source:'linkedin',utm_campaign:'launch',device:'Desktop',country:'GB'};
  const event=async(name:string,extra={})=>query('select api.record_growth_event_v1($1::jsonb)',[JSON.stringify({...context,name,event_id:randomUUID(),...extra})]);
  await event('page_view');await event('page_view'); // one measured page despite a different event UUID
  for(const name of ['design_partner_click','form_open','form_start','consent_step_view','form_submit','form_error','form_submit']) await event(name);
  const lead={p_email:'founder@acme.test',p_early_access_consent:true,p_source:'hero',p_utm_source:'linkedin',p_utm_campaign:'launch',p_device:'Desktop',channel:'LinkedIn'};
  const submit=async(value=lead,ctx:any=context,excluded=false)=>(await query('select api.submit_early_access_growth_v1($1::jsonb,$2::jsonb,$3) as result',[JSON.stringify(value),JSON.stringify(ctx),excluded]))[0].result;
  const first=await submit();assert.equal(first.inserted,true);
  await query('select api.update_growth_lead_v1($1,$2,$3)',[first.lead_id,'interview_scheduled','Keep this note']);
  await query('select api.update_growth_lead_v1($1,$2,$3)',[first.lead_id,'design_partner',null]);
  await query('select api.update_growth_lead_v1($1,$2,$3)',[first.lead_id,'pilot',null]);
  const repeatContext={...context,attempt_id:randomUUID()}; await event('form_open',repeatContext);
  const repeat=await submit({...lead,p_email:'FOUNDER@ACME.TEST',p_utm_source:'google'}, repeatContext);assert.equal(repeat.inserted,false);
  const secondContext={...context,attempt_id:randomUUID()}; await event('form_open',secondContext);
  await submit({...lead,p_email:'colleague@acme.test'},secondContext);
  await submit({...lead,p_email:'visitor@gmail.com'},null);
  await submit({...lead,p_email:'synthetic@excluded.test'},null,true);
  await event('lead_created'); // client cannot forge server success
  const today=new Date().toISOString().slice(0,10);
  const report=async(channel:string|null=null)=>(await query('select api.growth_report_v1($1,$1,$2) as result',[today,channel]))[0].result;
  let r=await report();
  assert.equal(r.funnel.visits,1); assert.equal(r.funnel.page_views,1);assert.equal(r.funnel.submissions,2);assert.equal(r.funnel.form_errors,1);
  assert.equal(r.funnel.new_leads,2);assert.equal(r.funnel.repeat_submissions,1);
  assert.equal(r.funnel.visit_to_lead,1);assert.equal(r.funnel.form_open_to_lead,2/3);
  assert.equal(r.company_summary.identified_companies,1);assert.equal(r.companies[0].contacts,2);
  assert.equal(r.company_summary.public_or_unknown_contacts,1);assert.equal(r.company_summary.company_to_pilot,1);assert.equal(r.company_summary.company_to_meeting,1);assert.equal(r.company_summary.company_to_design_partner,1);
  const empty=await report('Google'); assert.equal(empty.funnel.visits,0);assert.equal(empty.funnel.visit_to_lead,null);assert.equal(empty.company_summary.company_to_pilot,null);
  const detail=(await query('select api.growth_lead_detail_v1($1) as result',[first.lead_id]))[0].result;
  assert.equal(detail.notes,'Keep this note');assert.equal(detail.first_touch.p_utm_source,'linkedin');assert.equal(detail.utm_source,'google');
  await query('select api.record_lead_notification_v1($1,$2,$3,$4)',[first.lead_id,'email','attempted',null]);
  await query('select api.record_lead_notification_v1($1,$2,$3,$4)',[first.lead_id,'email','provider_failed',503]);
  const listing=(await query('select * from api.list_growth_leads_v1(1,20,null,\'pilot\')'));
  assert.equal(listing.length,1);assert.equal(listing[0].notifications.email.outcome,'provider_failed');assert.equal(listing[0].total_count,1);
  assert.ok(listing[0].notifications.email.attempted_at);
  // Missing/invalid optional telemetry cannot roll back storage.
  const malformed=await submit({...lead,p_email:'safe@second.test'},{...context,visit_id:'bad'});assert.equal(malformed.inserted,true);
  // Public-provider list remains consistent between SQL and UI grouping.
  for(const domain of PUBLIC_EMAIL_DOMAINS) assert.equal((await query('select mira_growth.domain($1) as domain',['x@'+domain]))[0].domain,null);
  const denied=await query("select has_table_privilege('service_role','mira_growth.events','select') as base, has_function_privilege('anon','api.growth_report_v1(date,date,text,integer)','execute') as public, has_function_privilege('service_role','api.growth_report_v1(date,date,text,integer)','execute') as rpc");
  assert.deepEqual(denied[0],{base:false,public:false,rpc:true});
  const abandonedVisit=randomUUID(), abandonedPage=randomUUID(), abandonedAttempt=randomUUID();
  for(const name of ['page_view','form_open','form_start','consent_declined','form_close']) await event(name,{visit_id:abandonedVisit,page_id:abandonedPage,attempt_id:abandonedAttempt});
  await query("update mira_growth.visits set started_at=clock_timestamp()-interval '31 minutes' where id=$1",[abandonedVisit]);
  await query("update mira_growth.events set occurred_at=clock_timestamp()-interval '31 minutes' where visit_id=$1",[abandonedVisit]);
  r=await report();assert.equal(r.funnel.abandoned_attempts,1);assert.equal(r.funnel.visits,2);assert.equal(r.funnel.visit_to_lead,.5);
  await query("update mira_growth.visits set started_at=clock_timestamp()-interval '2 days' where id=$1",[abandonedVisit]);
  assert.equal((await report()).funnel.visits,1); // UTC date filter excludes the older visit.
  await query("update mira_growth.visits set started_at=clock_timestamp()-interval '31 days' where id=$1",[abandonedVisit]);
  await query("update mira_growth.retention_policy set analytics_enabled=true,approved_at=clock_timestamp(),approval_reference='automated test only' where id");
  await query('select api.purge_growth_v1()');
  assert.equal((await query('select count(*)::int as n from mira_growth.events where visit_id=$1',[abandonedVisit]))[0].n,0);
  await query('delete from public.early_access_leads where id=$1',[first.lead_id]);
  assert.equal((await query('select count(*)::int as n from mira_growth.conversion_links where lead_id=$1',[first.lead_id]))[0].n,0);
 } finally {await db.close();}
});
