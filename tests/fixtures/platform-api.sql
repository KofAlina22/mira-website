-- Pinned SQL excerpt, not a platform migration.
-- Source: KofAlina22/-mira-platform-clean @ a541dde86259f1fa8a9c208aab593b3904534041
-- backend/alembic/versions/d8e9f0a1b2c3_supabase_data_api_isolation.py, _create_api_contract
-- Executed only in ephemeral automated-test PostgreSQL; no live SQL execution.
create schema api;
grant usage on schema api to service_role;
CREATE FUNCTION api.submit_early_access_lead(
                p_email text,
                p_early_access_consent boolean,
                p_source text DEFAULT 'unknown',
                p_locale text DEFAULT NULL,
                p_utm_source text DEFAULT NULL,
                p_utm_medium text DEFAULT NULL,
                p_utm_campaign text DEFAULT NULL,
                p_referrer text DEFAULT NULL,
                p_country text DEFAULT NULL,
                p_device text DEFAULT 'Unknown'
            )
            RETURNS TABLE (
                inserted boolean,
                lead_id uuid,
                email text,
                created_at timestamptz,
                country text,
                device text,
                utm_source text,
                utm_medium text,
                utm_campaign text,
                referrer text
            )
            LANGUAGE plpgsql
            SECURITY DEFINER
            SET search_path = pg_catalog, pg_temp
            AS $$
            DECLARE
                v_email text := lower(btrim(p_email));
                v_source text := replace(lower(COALESCE(NULLIF(btrim(p_source), ''), 'unknown')), '-', '_');
                v_locale text := NULLIF(left(btrim(p_locale), 35), '');
                v_utm_source text := NULLIF(left(btrim(p_utm_source), 120), '');
                v_utm_medium text := NULLIF(left(btrim(p_utm_medium), 120), '');
                v_utm_campaign text := NULLIF(left(btrim(p_utm_campaign), 160), '');
                v_referrer text := NULLIF(left(btrim(p_referrer), 1024), '');
                v_country text := upper(NULLIF(left(btrim(p_country), 2), ''));
                v_device text := COALESCE(NULLIF(left(btrim(p_device), 20), ''), 'Unknown');
                v_row public.early_access_leads%ROWTYPE;
            BEGIN
                IF p_email IS NULL OR length(v_email) > 254
                   OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
                    RAISE EXCEPTION 'invalid early-access email' USING ERRCODE = '22023';
                END IF;
                IF p_early_access_consent IS DISTINCT FROM true THEN
                    RAISE EXCEPTION 'early-access consent is required' USING ERRCODE = '22023';
                END IF;
                IF v_source NOT IN (
                    'header','mobile_header','hero','product_preview','comparison',
                    'organization_cta','organization_cta_design_partner','final_cta',
                    'final_cta_design_partner','faq','mobile_sticky','report_copy','report_preview'
                ) THEN
                    v_source := 'unknown';
                END IF;
                IF v_country IS NOT NULL AND v_country !~ '^[A-Z]{2}$' THEN
                    v_country := NULL;
                END IF;
                IF v_device NOT IN ('Desktop','Mobile','Tablet') THEN
                    v_device := 'Unknown';
                END IF;

                INSERT INTO public.early_access_leads (
                    email, normalized_email, early_access_consent, source, locale,
                    utm_source, utm_medium, utm_campaign, referrer, country, device
                ) VALUES (
                    v_email, v_email, true, v_source, v_locale,
                    v_utm_source, v_utm_medium, v_utm_campaign, v_referrer, v_country, v_device
                )
                ON CONFLICT (normalized_email) DO NOTHING
                RETURNING * INTO v_row;

                IF FOUND THEN
                    RETURN QUERY SELECT true, v_row.id, v_row.email, v_row.created_at,
                        v_row.country, v_row.device, v_row.utm_source, v_row.utm_medium,
                        v_row.utm_campaign, v_row.referrer;
                    RETURN;
                END IF;

                UPDATE public.early_access_leads AS lead
                SET email = v_email,
                    early_access_consent = true,
                    source = CASE WHEN v_source <> 'unknown' THEN v_source ELSE lead.source END,
                    locale = COALESCE(v_locale, lead.locale),
                    utm_source = COALESCE(v_utm_source, lead.utm_source),
                    utm_medium = COALESCE(v_utm_medium, lead.utm_medium),
                    utm_campaign = COALESCE(v_utm_campaign, lead.utm_campaign),
                    referrer = COALESCE(v_referrer, lead.referrer),
                    country = COALESCE(v_country, lead.country),
                    device = CASE WHEN v_device <> 'Unknown' THEN v_device ELSE lead.device END
                WHERE lead.normalized_email = v_email
                RETURNING lead.* INTO v_row;

                IF NOT FOUND THEN
                    RAISE EXCEPTION 'early-access conflict target disappeared' USING ERRCODE = '40001';
                END IF;
                RETURN QUERY SELECT false, v_row.id, v_row.email, v_row.created_at,
                    v_row.country, v_row.device, v_row.utm_source, v_row.utm_medium,
                    v_row.utm_campaign, v_row.referrer;
            END;
            $$
