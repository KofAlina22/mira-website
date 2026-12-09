-- REVIEW CONTRACT ONLY. Source reviewed at platform commit a541dde86259f1fa8a9c208aab593b3904534041.
-- Add a platform-owned forward revision after b7c8d9e0f1a2 (source head), not a new branch at d8e9f0a1b2c3.
-- Rebase that dependency if the platform head advances. A new revision ID is assigned by its owner.
-- Extend the platform security manifest/verification for these RPCs; preserve the historical d8/f0 seals.
-- Never apply from website CI. Existing api RPCs must exist with their reviewed signatures.
begin;
create schema if not exists mira_growth;
revoke all on schema mira_growth from public, anon, authenticated, service_role;
create table mira_growth.settings (id boolean primary key default true check(id), measurement_started_at timestamptz not null default clock_timestamp());
insert into mira_growth.settings default values;
create table mira_growth.visits (
  id uuid primary key, started_at timestamptz not null default clock_timestamp(),
  channel text not null, utm_source text, utm_medium text, utm_campaign text,
  referrer_origin text, country text, device text not null
);
create table mira_growth.events (
  event_id uuid primary key, visit_id uuid not null references mira_growth.visits on delete cascade,
  page_id uuid not null, attempt_id uuid, name text not null check (name in
    ('page_view','design_partner_click','form_open','form_start','consent_step_view','form_submit','consent_declined','form_close','form_error','lead_created','repeat_submission')),
  cta text not null, path text not null, occurred_at timestamptz not null default clock_timestamp()
);
create index on mira_growth.events(visit_id, name);
create unique index on mira_growth.events(visit_id,page_id) where name='page_view';
create unique index on mira_growth.events(visit_id,attempt_id,name) where name in ('design_partner_click','form_open','form_start','consent_step_view','consent_declined','form_close','lead_created','repeat_submission');
create table mira_growth.first_touch (
  lead_id uuid primary key references public.early_access_leads on delete cascade,
  attribution jsonb not null, excluded boolean not null default false
);
-- No contact identifiers in anonymous events. Separate, private mapping for deletion only.
create table mira_growth.conversion_links (
  lead_id uuid not null references public.early_access_leads on delete cascade,
  event_id uuid not null unique references mira_growth.events on delete cascade,
  primary key(lead_id,event_id)
);
create table mira_growth.notifications (
  lead_id uuid not null references public.early_access_leads on delete cascade,
  provider text not null check(provider in ('email','telegram')),
  outcome text not null check(outcome in ('not_configured','invalid_configuration','attempted','provider_accepted','provider_failed')),
  attempted_at timestamptz, updated_at timestamptz not null default clock_timestamp(),
  http_status integer check(http_status between 100 and 599), primary key(lead_id,provider)
);
create table mira_growth.milestones (
  lead_id uuid not null references public.early_access_leads on delete cascade,
  stage text not null, reached_at timestamptz not null default clock_timestamp(), primary key(lead_id,stage)
);
-- Add only the pilot stage; interview_scheduled already models scheduled meetings.
alter table public.early_access_leads drop constraint early_access_leads_status_check;
alter table public.early_access_leads add constraint early_access_leads_status_check
  check(status in ('new','contacted','interview_scheduled','design_partner','pilot','rejected'));

create function mira_growth.capture_milestone() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into mira_growth.milestones(lead_id,stage) values(new.id,new.status) on conflict do nothing;
  return new;
exception when others then
  -- Optional CRM telemetry must not roll back the existing insertion/update RPC.
  return new;
end $$;
create trigger growth_milestone after insert or update of status on public.early_access_leads
  for each row execute function mira_growth.capture_milestone();
-- Current state only: no invented dates or prerequisite stages for historical contacts.
insert into mira_growth.milestones(lead_id,stage) select id,status from public.early_access_leads on conflict do nothing;

create function mira_growth.domain(p_email text) returns text language sql immutable set search_path='' as $$
  select case when lower(split_part(trim(p_email),'@',2)) ~ '^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$'
    and lower(split_part(trim(p_email),'@',2)) <> all(array[
      'gmail.com','googlemail.com','outlook.com','hotmail.com','live.com','msn.com','yahoo.com','yahoo.co.uk','ymail.com','icloud.com','me.com','mac.com','aol.com','proton.me','protonmail.com','pm.me','mail.com','gmx.com','gmx.de','web.de','yandex.ru','yandex.com','ya.ru','mail.ru','bk.ru','inbox.ru','list.ru','qq.com','163.com','126.com','fastmail.com','tuta.com','tutanota.com','hey.com'])
    then lower(split_part(trim(p_email),'@',2)) else null end
$$;

-- Internal insertion; caller decides eligibility. No raw request headers or contact fields accepted.
create function mira_growth.event(p_event jsonb, p_server boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare v uuid; n text; a uuid; created timestamptz;
begin
  v := (p_event->>'visit_id')::uuid; a := (p_event->>'attempt_id')::uuid; n := p_event->>'name';
  if v is null or (p_event->>'page_id')::uuid is null or (p_event->>'event_id')::uuid is null then return; end if;
  if not p_server and n not in ('page_view','design_partner_click','form_open','form_start','consent_step_view','form_submit','consent_declined','form_close','form_error') then return; end if;
  if n <> 'page_view' and a is null then return; end if;
  if p_event->>'path' not in ('/','/security','/privacy','/terms') then return; end if;
  if p_event->>'channel' not in ('Direct','LinkedIn','Google','Referral','Campaign','Other') then return; end if;
  insert into mira_growth.visits(id,channel,utm_source,utm_medium,utm_campaign,referrer_origin,country,device)
    values(v,p_event->>'channel',left(p_event->>'utm_source',120),left(p_event->>'utm_medium',120),left(p_event->>'utm_campaign',160),left(p_event->>'referrer',255),left(p_event->>'country',2),coalesce(p_event->>'device','Unknown')) on conflict do nothing;
  select started_at into created from mira_growth.visits where id=v;
  if clock_timestamp() > created + interval '30 minutes' then return; end if;
  if not p_server and (select count(*) from mira_growth.events where visit_id=v) >= 500 then return; end if;
  insert into mira_growth.events(event_id,visit_id,page_id,attempt_id,name,cta,path)
    values((p_event->>'event_id')::uuid,v,(p_event->>'page_id')::uuid,a,n,left(coalesce(p_event->>'source','unknown'),80),p_event->>'path') on conflict do nothing;
end $$;
create function api.record_growth_event_v1(p_event jsonb) returns void
language sql security definer set search_path='' as $$ select mira_growth.event(p_event,false) $$;

-- Calls the reviewed existing insertion RPC, so deduplication/consent/CRM preservation stays authoritative.
create function api.submit_early_access_growth_v1(p_lead jsonb,p_context jsonb,p_excluded boolean default false)
returns setof jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; e jsonb; eid uuid;
begin
  select to_jsonb(x) into r from api.submit_early_access_lead(
    p_email => p_lead->>'p_email', p_early_access_consent => (p_lead->>'p_early_access_consent')::boolean,
    p_source => p_lead->>'p_source', p_locale => p_lead->>'p_locale',
    p_utm_source => p_lead->>'p_utm_source', p_utm_medium => p_lead->>'p_utm_medium', p_utm_campaign => p_lead->>'p_utm_campaign',
    p_referrer => p_lead->>'p_referrer', p_country => p_lead->>'p_country', p_device => p_lead->>'p_device') x;
  if r is null then return; end if;
  -- Optional telemetry lives in a subtransaction. Failure cannot roll back the lead insertion.
  begin
    if (r->>'inserted')::boolean then
      insert into mira_growth.first_touch(lead_id,attribution,excluded) values((r->>'lead_id')::uuid,p_lead - 'p_email',p_excluded) on conflict do nothing;
    end if;
    if not p_excluded and p_context is not null and p_context->>'attempt_id' is not null then
      eid := gen_random_uuid();
      e := p_context || jsonb_build_object('event_id',eid,'name',case when (r->>'inserted')::boolean then 'lead_created' else 'repeat_submission' end,
        'country',p_lead->>'p_country','device',p_lead->>'p_device');
      perform mira_growth.event(e,true);
      insert into mira_growth.conversion_links(lead_id,event_id) select (r->>'lead_id')::uuid,eid where exists(select 1 from mira_growth.events where event_id=eid);
    end if;
  exception when others then null; -- No SQL detail or contact data logged.
  end;
  return next r;
end $$;

create function api.record_lead_notification_v1(p_lead_id uuid,p_provider text,p_outcome text,p_http_status integer default null)
returns void language plpgsql security definer set search_path='' as $$
begin
  insert into mira_growth.notifications(lead_id,provider,outcome,http_status,attempted_at)
    values(p_lead_id,p_provider,p_outcome,p_http_status,case when p_outcome='attempted' then clock_timestamp() end)
    on conflict(lead_id,provider) do update set outcome=excluded.outcome,http_status=excluded.http_status,
      attempted_at=coalesce(mira_growth.notifications.attempted_at,excluded.attempted_at),updated_at=clock_timestamp();
end $$;

create function api.growth_lead_detail_v1(p_id uuid) returns jsonb language sql security definer set search_path='' as $$
  select to_jsonb(l) - 'user_agent' || jsonb_build_object('company_domain',mira_growth.domain(l.email),
    'first_touch',f.attribution,'excluded',coalesce(f.excluded,false),'notifications',coalesce((select jsonb_object_agg(n.provider,jsonb_build_object('outcome',n.outcome,'attempted_at',n.attempted_at,'updated_at',n.updated_at,'http_status',n.http_status)) from mira_growth.notifications n where n.lead_id=l.id),'{}'::jsonb))
  from public.early_access_leads l left join mira_growth.first_touch f on f.lead_id=l.id where l.id=p_id
$$;

-- One cohort: visits with a measured page_view, dated by visit start (UTC), and first-visit channel.
-- Per-CTA ratios use unique opened attempts; no contact-distribution denominator.
create function api.growth_report_v1(p_from date,p_to date,p_channel text default null,p_company_page integer default 1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if p_from is null or p_to is null or p_to < p_from or p_to-p_from>30 or p_to>(clock_timestamp() at time zone 'UTC')::date or p_company_page<1 then raise exception 'Invalid report range'; end if;
  with scoped as (
    select v.* from mira_growth.visits v where v.started_at >= p_from::timestamp at time zone 'UTC'
      and v.started_at < (p_to+1)::timestamp at time zone 'UTC' and (p_channel is null or v.channel=p_channel)
  ), cohort as (
    select v.* from scoped v where exists(select 1 from mira_growth.events e where e.visit_id=v.id and e.name='page_view')
  ), ev as (select e.*,v.channel,v.utm_campaign,v.started_at from mira_growth.events e join cohort v on v.id=e.visit_id),
  gaps as (
    select count(*) filter(where not exists(select 1 from mira_growth.events e where e.visit_id=v.id and e.name='page_view')) missing_pages,
      (select count(*) from (select e.visit_id,e.attempt_id from mira_growth.events e join scoped s on s.id=e.visit_id
        where e.attempt_id is not null and e.name <> 'page_view' group by e.visit_id,e.attempt_id
        having not bool_or(e.name='form_open')) a) missing_opens from scoped v
  ),
  attempts as (
    select visit_id,attempt_id,max(cta) filter(where name='form_open') cta,
      bool_or(name='form_open') opened,bool_or(name='lead_created') converted,
      bool_or(name in ('lead_created','repeat_submission')) succeeded,
      bool_or(name='consent_declined') declined,min(occurred_at) opened_at
    from ev where attempt_id is not null and name <> 'page_view' group by visit_id,attempt_id
  ), summary as (
    select count(*) filter(where name='page_view') page_views,
      count(*) filter(where name='design_partner_click') cta_clicks,
      count(*) filter(where name='form_open') form_opens,count(*) filter(where name='form_start') form_starts,
      count(*) filter(where name='consent_step_view') consent_steps,count(*) filter(where name='form_submit') submissions,
      count(*) filter(where name='lead_created') new_leads,count(*) filter(where name='repeat_submission') repeat_submissions,
      count(*) filter(where name='form_error') form_errors,count(*) filter(where name='form_close') form_closes,
      count(*) filter(where name='consent_declined') consent_declined,
      count(distinct visit_id) filter(where name='lead_created') converted_visits from ev
  ), segments as (
    select 'channel' dimension,channel label,count(*) visits,
      count(*) filter(where exists(select 1 from ev where ev.visit_id=cohort.id and name='lead_created')) converted_visits
    from cohort group by channel
    union all
    select 'campaign',coalesce(utm_campaign,'(untagged)'),count(*),
      count(*) filter(where exists(select 1 from ev where ev.visit_id=cohort.id and name='lead_created')) from cohort group by utm_campaign
  ), trends as (
    select (started_at at time zone 'UTC')::date as "day",count(*) visits,
      count(*) filter(where exists(select 1 from ev where ev.visit_id=cohort.id and name='lead_created')) converted_visits from cohort group by 1
  ), contacts as (
    select l.*,mira_growth.domain(l.email) domain,f.attribution,
      coalesce(f.attribution->>'channel',case when f.attribution->>'p_utm_source' ilike 'linkedin' then 'LinkedIn' when f.attribution->>'p_utm_source' ilike 'google' then 'Google' when coalesce(f.attribution->>'p_utm_source',l.utm_source) is not null then 'Campaign' else 'Other' end) channel
    from public.early_access_leads l left join mira_growth.first_touch f on f.lead_id=l.id where not coalesce(f.excluded,false)
  ), companies_all as (
    select c.domain,min(c.created_at) first_contact_at,count(*) contacts,
      (array_agg(c.country order by c.created_at,c.id) filter(where c.country is not null))[1] country,
      (array_agg(c.channel order by c.created_at,c.id))[1] channel,
      (array_agg(coalesce(c.attribution->>'p_utm_campaign',c.utm_campaign) order by c.created_at,c.id))[1] campaign,
      bool_or(exists(select 1 from mira_growth.milestones m where m.lead_id=c.id and m.stage='interview_scheduled')) meeting,
      bool_or(exists(select 1 from mira_growth.milestones m where m.lead_id=c.id and m.stage='design_partner')) design_partner,
      bool_or(exists(select 1 from mira_growth.milestones m where m.lead_id=c.id and m.stage='pilot')) pilot
    from contacts c where c.domain is not null group by c.domain
  ), companies as (
    select * from companies_all where first_contact_at>=p_from::timestamp at time zone 'UTC' and first_contact_at<(p_to+1)::timestamp at time zone 'UTC' and (p_channel is null or channel=p_channel)
  ), company_counts as (select count(*) identified_companies,count(*) filter(where meeting) meetings,count(*) filter(where design_partner) design_partners,count(*) filter(where pilot) pilots from companies)
  select jsonb_build_object(
    'measurement','first_party','retention_days',30,'coverage_from',(select greatest(measurement_started_at,clock_timestamp()-interval '30 days') from mira_growth.settings),'from',p_from,'to',p_to,'channel',p_channel,
    'quality',(select jsonb_build_object('visits_missing_page_view',missing_pages,'attempts_missing_form_open',missing_opens,
      'visit_rate_available',missing_pages=0,'attempt_rate_available',missing_pages=0 and missing_opens=0) from gaps),
    'funnel',(select to_jsonb(s)||jsonb_build_object('visits',(select count(*) from cohort),
      'converted_open_attempts',(select count(*) from attempts where opened and converted),
      'abandoned_attempts',(select count(*) from attempts where opened and not succeeded and opened_at<clock_timestamp()-interval '30 minutes'),
      'visit_to_lead',case when (select missing_pages=0 from gaps) then converted_visits::numeric/nullif((select count(*) from cohort),0) end,
      'form_open_to_lead',case when (select missing_pages=0 and missing_opens=0 from gaps) then (select count(*) from attempts where opened and converted)::numeric/nullif((select count(*) from attempts where opened),0) end) from summary s),
    'segments',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('conversion',case when (select missing_pages=0 from gaps) then converted_visits::numeric/nullif(visits,0) end) order by dimension,label) from segments s),'[]'::jsonb),
    'ctas',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('conversion',case when (select missing_pages=0 and missing_opens=0 from gaps) then converted::numeric/nullif(opens,0) end)) from (select cta,count(*) filter(where opened) opens,count(*) filter(where opened and converted) converted from attempts group by cta) s),'[]'::jsonb),
    'trends',coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object('conversion',case when (select missing_pages=0 from gaps) then converted_visits::numeric/nullif(visits,0) end) order by t."day") from trends t),'[]'::jsonb),
    'company_summary',(select to_jsonb(s)||jsonb_build_object('company_to_meeting',meetings::numeric/nullif(identified_companies,0),'company_to_design_partner',design_partners::numeric/nullif(identified_companies,0),'company_to_pilot',pilots::numeric/nullif(identified_companies,0),
      'public_or_unknown_contacts',(select count(*) from contacts c where domain is null and created_at>=p_from::timestamp at time zone 'UTC' and created_at<(p_to+1)::timestamp at time zone 'UTC' and (p_channel is null or c.channel=p_channel))) from company_counts s),
    'company_page',p_company_page,'company_pages',greatest(1,ceil((select count(*) from companies)/50.0)),
    'companies',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from companies order by first_contact_at desc,domain limit 50 offset (p_company_page-1)*50) c),'[]'::jsonb)
  ) into result;
  return result;
end $$;

-- Growth variants preserve the existing bounded list/update/CSV contracts and add optional metadata.
create function api.list_growth_leads_v1(p_page integer,p_page_size integer,p_email text default null,p_status text default null,p_from date default null,p_to date default null)
returns table(id uuid,email text,created_at timestamptz,country text,device text,source text,status text,notes text,utm_source text,utm_medium text,utm_campaign text,referrer text,company_domain text,notifications jsonb,excluded boolean,total_count bigint)
language sql security definer set search_path='' as $$
  select l.id,l.email,l.created_at,l.country,l.device,l.source,l.status,l.notes,l.utm_source,l.utm_medium,l.utm_campaign,l.referrer,mira_growth.domain(l.email),
    coalesce((select jsonb_object_agg(n.provider,jsonb_build_object('outcome',n.outcome,'attempted_at',n.attempted_at)) from mira_growth.notifications n where n.lead_id=l.id),'{}'::jsonb),coalesce(f.excluded,false),count(*) over()
  from public.early_access_leads l left join mira_growth.first_touch f on f.lead_id=l.id
  where (p_email is null or l.normalized_email like '%'||left(p_email,254)||'%') and (p_status is null or l.status=p_status)
    and (p_from is null or l.created_at>=p_from::timestamp at time zone 'UTC') and (p_to is null or l.created_at<(p_to+1)::timestamp at time zone 'UTC')
  order by l.created_at desc,l.id limit least(greatest(p_page_size,1),1000) offset (greatest(p_page,1)-1)*least(greatest(p_page_size,1),1000)
$$;
create function api.update_growth_lead_v1(p_id uuid,p_status text default null,p_notes text default null)
returns setof jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
  if p_status is not null and p_status not in ('new','contacted','interview_scheduled','design_partner','pilot','rejected') then raise exception 'Invalid status'; end if;
  if p_status is null and p_notes is null then raise exception 'Empty update'; end if;
  update public.early_access_leads l set status=coalesce(p_status,l.status),notes=coalesce(left(p_notes,5000),l.notes) where l.id=p_id returning to_jsonb(l)-'user_agent' into r;
  if r is not null then return next r; end if;
end $$;

-- Run from the existing platform maintenance schedule, not a new worker/queue.
create function api.purge_growth_v1() returns void language plpgsql security definer set search_path='' as $$
begin
  delete from mira_growth.visits where started_at<clock_timestamp()-interval '30 days';
  delete from mira_growth.notifications where updated_at<clock_timestamp()-interval '90 days';
end $$;
-- Delete anonymous conversion events associated with a deleted contact; don't delete shared visit/page events.
create function mira_growth.delete_contact_events() returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from mira_growth.events where event_id in(select event_id from mira_growth.conversion_links where lead_id=old.id);
  return old;
end $$;
create trigger growth_contact_delete before delete on public.early_access_leads for each row execute function mira_growth.delete_contact_events();

alter table mira_growth.settings enable row level security;
alter table mira_growth.visits enable row level security;
alter table mira_growth.events enable row level security;
alter table mira_growth.first_touch enable row level security;
alter table mira_growth.conversion_links enable row level security;
alter table mira_growth.notifications enable row level security;
alter table mira_growth.milestones enable row level security;
revoke all on all tables in schema mira_growth from public,anon,authenticated,service_role;
revoke all on all functions in schema mira_growth from public,anon,authenticated,service_role;
revoke all on function api.list_growth_leads_v1(integer,integer,text,text,date,date),api.update_growth_lead_v1(uuid,text,text),api.record_growth_event_v1(jsonb),api.submit_early_access_growth_v1(jsonb,jsonb,boolean),api.record_lead_notification_v1(uuid,text,text,integer),api.growth_lead_detail_v1(uuid),api.growth_report_v1(date,date,text,integer),api.purge_growth_v1() from public,anon,authenticated;
grant execute on function api.list_growth_leads_v1(integer,integer,text,text,date,date),api.update_growth_lead_v1(uuid,text,text),api.record_growth_event_v1(jsonb),api.submit_early_access_growth_v1(jsonb,jsonb,boolean),api.record_lead_notification_v1(uuid,text,text,integer),api.growth_lead_detail_v1(uuid),api.growth_report_v1(date,date,text,integer),api.purge_growth_v1() to service_role;
commit;
