# MIRA early-access leads

## Architecture

The React modal sends consented leads to the same-origin endpoint `POST /api/early-access`. A Cloudflare Pages Function validates the request and invokes an allowlisted Supabase RPC in the exposed `api` schema using a server-side service-role key.

```text
React modal -> Cloudflare Pages Function -> api.submit_early_access_lead -> public.early_access_leads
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
- `updated_at`: general row update time; never the last-contact retention clock
- `company`, `role`, `team_size`, `name`, `crm`, `call_recording`, `goal`: nullable approved application fields
- `last_contact_at`: server timestamp of a consented application or explicitly recorded authenticated contact; null for unreconciled historical records

Row Level Security is enabled. No public table policies are created. `anon`, `authenticated`, and `service_role` have no direct base-table privileges. The service role can use only the reviewed `api` RPC allowlist; the security-definer routine performs the bounded write.

## CTA source contract

`source` identifies the UI entry point that opened the early-access modal. It is not an acquisition channel, UTM source, lifecycle stage, or permanent lead type. The shared contract is defined in `src/shared/earlyAccessSources.ts` and consumed by both the frontend and the Cloudflare Function.

The active source values are:

- `header`
- `mobile_header`
- `hero`
- `organization_cta_design_partner`
- `final_cta_design_partner`
- `faq`
- `mobile_sticky`

The two `_design_partner` variants are a temporary compatibility mechanism that preserves visitor intent while the current schema has no `lead_type` field. A future CRM lifecycle gate should replace this temporary source distinction with a dedicated lead-type field while keeping CTA placement separate.

`report_copy`, `report_preview`, `product_preview`, `comparison`, `organization_cta`, and `final_cta` are deprecated and are not emitted by the current frontend. The API continues to accept them temporarily so previously deployed or cached clients are not broken.

## Expanded application

Required/optional application fields, last-contact semantics, nullable schema, exact RPCs and gated retention are consolidated in [PLATFORM_GROWTH_HANDOFF.md](PLATFORM_GROWTH_HANDOFF.md). The existing form and CRM are extended; no second workflow is created.

## Consent behavior

A record is written only after the visitor selects **Yes, notify me**. Entering application details, selecting **Continue**, selecting **Not now**, or closing the dialog performs no storage request. The endpoint independently requires `early_access_consent === true`.

## Required environment variables

```dotenv
SUPABASE_URL=https://PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-secret
EARLY_ACCESS_ALLOWED_ORIGIN=https://ai-mira.tech
```

Never prefix the service-role key with `VITE_`. In Cloudflare Pages, add `SUPABASE_SERVICE_ROLE_KEY` as an encrypted secret under **Settings -> Variables and Secrets**. Add the URL and allowed origin as production variables. Configure Preview values separately if previews should accept submissions from a preview domain.

## Database prerequisites

The historical table migrations remain the base-table origin:

- `supabase/migrations/202608050001_create_early_access_leads.sql`
- `supabase/migrations/202608060001_design_partner_crm.sql`

The controlled Data API cutover is owned by MIRA platform Alembic revision
`d8e9f0a1b2c3`. Do not deploy this website contract until that revision and the
`api` exposed-schema setting have been validated in staging. Do not grant direct
`service_role` access to `public.early_access_leads` as a compatibility shortcut.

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

Repeat the request with different email casing and surrounding whitespace. The row count must remain one because `normalized_email` is unique. The RPC atomically inserts new addresses; on a conflict it updates only normalized email/consent and supplied, non-empty attribution fields. Confirm that the original `created_at`, `status`, `notes`, and other manually managed CRM fields remain unchanged while `updated_at` advances.

Also verify:

- invalid email returns `INVALID_EMAIL`;
- consent other than literal `true` returns `CONSENT_REQUIRED`;
- missing Supabase variables return only `STORAGE_ERROR`;
- an unapproved `Origin` returns `ORIGIN_NOT_ALLOWED`;
- non-POST requests return `METHOD_NOT_ALLOWED`;
- oversized bodies return `PAYLOAD_TOO_LARGE`.

## View and filter leads

Use the protected `/admin/leads` dashboard. Filtering, pagination, and updates are
served by `api.list_early_access_leads` and `api.update_early_access_lead` after
server-side Supabase Auth and `ADMIN_EMAILS` authorization.

## Export leads to CSV

Use **Export CSV** in the protected dashboard. The server function obtains
deterministically ordered 1,000-row pages through
`api.list_early_access_leads`; it rejects count changes, duplicate identities,
gaps, later-page failures, and exports above the explicit 25,000-row safety
limit rather than returning a silently truncated CSV. It does not query the base
table directly.

## Design Partner CRM

Create the authorised dashboard users in Supabase Authentication. The protected dashboard is available at `/admin/leads`.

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

Treat Supabase as the consent source of truth. A future server-side sync requires a separately reviewed bounded RPC; do not restore direct base-table grants. Keep provider API keys server-side, make the sync idempotent, and record provider failures without exposing them to the browser.

## Deployment checklist

1. Build and validate this website artifact against an isolated/staging database with the reviewed `api` RPCs.
2. In Cloudflare Pages, configure `SUPABASE_URL` and add `SUPABASE_SERVICE_ROLE_KEY` as an encrypted secret.
3. Set `EARLY_ACCESS_ALLOWED_ORIGIN` to the exact public site origin, without a trailing slash.
4. Configure the optional Resend and Telegram variables if notifications are required.
5. During the controlled live window, pause/queue acquisition writes, apply the reviewed platform migration, set Data API exposed schemas to exactly `api`, and activate the already-built website artifact.
6. Submit one isolated synthetic lead, repeat it with different casing, and verify one row and one notification set in Supabase/provider logs.
7. Confirm the repeat signup preserved `created_at`, `status`, and `notes`, updated only supplied attribution, and advanced `updated_at`.
8. Verify admin list/update/export/statistics and Supabase Auth before resuming writes.
9. Test invalid input and temporarily missing secrets to confirm safe error responses.

## Growth & Conversion Analytics v1

See [GROWTH_ANALYTICS.md](GROWTH_ANALYTICS.md) for metric definitions, activation gates, privacy, notification outcomes and the platform-owned SQL review contract.
