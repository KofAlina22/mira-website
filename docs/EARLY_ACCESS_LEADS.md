# MIRA early-access leads

## Architecture

The React modal sends consented leads to the same-origin endpoint `POST /api/early-access`. A Cloudflare Pages Function validates the request and writes to Supabase through its REST API using a server-side service-role key.

```text
React modal -> Cloudflare Pages Function -> Supabase early_access_leads
```

The browser never receives Supabase credentials and never writes to Supabase directly.

## Table fields

`public.early_access_leads` contains:

- `id`: generated UUID primary key
- `email`: trimmed, lowercased email value
- `normalized_email`: lowercased email, unique deduplication key
- `early_access_consent`: explicit early-access consent; stored records are always `true`
- `source`: originating CTA
- `status`: `new`, `contacted`, `interview_scheduled`, `design_partner`, or `rejected`
- `country`: ISO country code from Cloudflare (`CF-IPCountry`) when available
- `device`: inferred from user-agent (`Desktop`, `Mobile`, `Tablet`, or fallback `Unknown`)
- `notes`: internal CRM notes editable from the admin dashboard
- `locale`: browser/request locale
- `utm_source`, `utm_medium`, `utm_campaign`: campaign attribution
- `referrer`: bounded referring URL
- `user_agent`: legacy nullable column; the current endpoint does not retain the raw user-agent
- `created_at`: original server-side creation time
- `updated_at`: last insert or repeat-signup update time

Row Level Security is enabled. No public table policies are created and `anon`/`authenticated` privileges are revoked. Only the server-side service role writes records.

## CTA source contract

`source` identifies the UI entry point that opened the early-access modal. It is not an acquisition channel, UTM source, lifecycle stage, or permanent lead type. The shared contract is defined in `src/shared/earlyAccessSources.ts` and consumed by both the frontend and the Cloudflare Function.

The active source values are:

- `header`
- `mobile_header`
- `hero`
- `product_preview`
- `comparison`
- `organization_cta`
- `organization_cta_design_partner`
- `final_cta`
- `final_cta_design_partner`
- `faq`
- `mobile_sticky`

The two `_design_partner` variants are a temporary compatibility mechanism that preserves visitor intent while the current schema has no `lead_type` field. A future CRM lifecycle gate should replace this temporary source distinction with a dedicated lead-type field while keeping CTA placement separate.

`report_copy` and `report_preview` are deprecated and are not emitted by the current frontend. The API continues to accept them temporarily so previously deployed or cached clients are not broken.

## Consent behavior

A record is written only after the visitor selects **Yes, notify me**. Entering an email, selecting **Continue**, selecting **Not now**, or closing the dialog performs no storage request. The endpoint independently requires `early_access_consent === true`.

## Required environment variables

```dotenv
SUPABASE_URL=https://PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-secret
EARLY_ACCESS_ALLOWED_ORIGIN=https://ai-mira.tech
```

Never prefix the service-role key with `VITE_`. In Cloudflare Pages, add `SUPABASE_SERVICE_ROLE_KEY` as an encrypted secret under **Settings -> Variables and Secrets**. Add the URL and allowed origin as production variables. Configure Preview values separately if previews should accept submissions from a preview domain.

## Apply the migration

Apply both migrations in order:

- `supabase/migrations/202608050001_create_early_access_leads.sql`
- `supabase/migrations/202608060001_design_partner_crm.sql`

With a linked Supabase CLI project:

```sh
supabase db push
```

Alternatively, open **Supabase Dashboard -> SQL Editor**, run both migrations in order, and confirm that `public.early_access_leads` exists with RLS enabled and no public policies.

## Local development

1. Build the site:

   ```sh
   npm run build
   ```

2. Copy `.env.example` to `.dev.vars` and add development Supabase credentials. Do not commit `.dev.vars`.
3. Set `EARLY_ACCESS_ALLOWED_ORIGIN` to the exact origin printed by Wrangler, commonly `http://localhost:8788`.
4. Run the Pages application and Functions together:

   ```sh
   npx wrangler pages dev dist
   ```

Vite alone serves the frontend but does not emulate the `functions/` directory. Use Wrangler for end-to-end endpoint testing.

## Test the endpoint

Set the `Origin` header to the configured allowed origin:

```sh
curl -i -X POST http://localhost:8788/api/early-access \
  -H "Origin: http://localhost:8788" \
  -H "Content-Type: application/json" \
  --data '{"email":"name@company.com","early_access_consent":true,"source":"hero","locale":"en-US","utm_source":"manual-test"}'
```

Expected success body:

```json
{"ok":true}
```

Repeat the request with different email casing and surrounding whitespace. The row count must remain one because `normalized_email` is unique. The endpoint atomically inserts new addresses with `ignore-duplicates`; on a conflict it updates only normalized email/consent and supplied, non-empty attribution fields. Confirm that the original `created_at`, `status`, `notes`, and other manually managed CRM fields remain unchanged while `updated_at` advances.

Also verify:

- invalid email returns `INVALID_EMAIL`;
- consent other than literal `true` returns `CONSENT_REQUIRED`;
- missing Supabase variables return only `STORAGE_ERROR`;
- an unapproved `Origin` returns `ORIGIN_NOT_ALLOWED`;
- non-POST requests return `METHOD_NOT_ALLOWED`;
- oversized bodies return `PAYLOAD_TOO_LARGE`.

## View and filter leads

Open **Supabase Dashboard -> Table Editor -> early_access_leads**. For the active opt-in pool, filter:

```text
status = new
early_access_consent = true
```

Equivalent SQL:

```sql
select *
from public.early_access_leads
where status = 'new'
  and early_access_consent = true
order by created_at desc;
```

## Export leads to CSV

In the Table Editor, apply the filters above and use **Export data -> CSV**. For automation later, query from a trusted server-side job with the service role; never expose the service role in browser code.

## Design Partner CRM

Apply `supabase/migrations/202608060001_design_partner_crm.sql`, then create the authorised dashboard users in Supabase Authentication. The protected dashboard is available at `/admin/leads`.

Configure these server-side Cloudflare Pages variables/secrets:

- `ADMIN_EMAILS`: comma-separated email allowlist for dashboard access
- `RESEND_API_KEY`: Resend API key for lead notifications
- `LEAD_NOTIFICATION_EMAIL`: notification recipient
- `LEAD_NOTIFICATION_FROM`: optional verified sender, for example `MIRA Leads <leads@ai-mira.tech>`
- `TELEGRAM_BOT_TOKEN`: optional Telegram bot token
- `TELEGRAM_CHAT_ID`: optional Telegram destination chat ID

`SUPABASE_SERVICE_ROLE_KEY` must remain a server-side secret. Never create a `VITE_`-prefixed copy. Email and Telegram delivery run only after a newly inserted database row. Repeat signups return the same normal success response without generating duplicate notifications. Provider calls have a 6.5-second timeout; timeout or provider failure is logged without losing the registration or changing the success response.

## Remove a lead on request

Use the Supabase SQL Editor or another authenticated administrative workflow:

```sql
delete from public.early_access_leads
where normalized_email = lower(trim('person@example.com'));
```

Confirm the deletion before responding to the requester. Public deletion is intentionally unavailable because RLS has no public policies.

## Optional downstream provider sync

Treat Supabase as the consent source of truth. A future server-side sync or scheduled Cloudflare job can select records where `status = 'new'` and `early_access_consent = true`, send them to another provider, and update `status` to `contacted`. Keep provider API keys server-side, make the sync idempotent, and record provider failures without exposing them to the browser.

## Deployment checklist

1. Apply both Supabase migrations in order.
2. In Cloudflare Pages, configure `SUPABASE_URL`.
3. Add `SUPABASE_SERVICE_ROLE_KEY` as an encrypted secret.
4. Set `EARLY_ACCESS_ALLOWED_ORIGIN` to the exact public site origin, without a trailing slash.
5. Deploy the repository; Cloudflare Pages automatically maps `functions/api/early-access.ts` to `/api/early-access`.
6. Configure the optional Resend and Telegram variables if notifications are required.
7. Submit one test lead, repeat it with different casing, and verify one row and one notification set in Supabase/provider logs.
8. Confirm the repeat signup preserved `created_at`, `status`, and `notes`, updated only supplied attribution, and advanced `updated_at`.
9. Test invalid input and temporarily missing secrets to confirm safe error responses.
