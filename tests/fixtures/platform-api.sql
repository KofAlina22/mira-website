-- Automated test double for the externally owned reviewed RPC. NOT a migration.
create schema api;
grant usage on schema api to service_role;
create function api.submit_early_access_lead(p_email text,p_early_access_consent boolean,p_source text,p_locale text,p_utm_source text,p_utm_medium text,p_utm_campaign text,p_referrer text,p_country text,p_device text)
returns table(inserted boolean,lead_id uuid,email text,created_at timestamptz,country text,device text,utm_source text,utm_medium text,utm_campaign text,referrer text)
language plpgsql security definer set search_path='' as $$
declare l public.early_access_leads; fresh boolean;
begin
 if not p_early_access_consent then raise exception 'consent required'; end if;
 insert into public.early_access_leads(email,normalized_email,early_access_consent,source,locale,utm_source,utm_medium,utm_campaign,referrer,country,device)
 values(lower(trim(p_email)),lower(trim(p_email)),true,p_source,p_locale,p_utm_source,p_utm_medium,p_utm_campaign,p_referrer,p_country,p_device)
 on conflict(normalized_email) do nothing returning * into l;
 fresh:=found;
 if not fresh then update public.early_access_leads x set updated_at=clock_timestamp(),source=coalesce(p_source,x.source),utm_source=coalesce(p_utm_source,x.utm_source),utm_medium=coalesce(p_utm_medium,x.utm_medium),utm_campaign=coalesce(p_utm_campaign,x.utm_campaign) where normalized_email=lower(trim(p_email)) returning * into l; end if;
 return query select fresh,l.id,l.email,l.created_at,l.country,l.device,l.utm_source,l.utm_medium,l.utm_campaign,l.referrer;
end $$;
