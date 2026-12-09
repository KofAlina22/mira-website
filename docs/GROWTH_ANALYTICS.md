# Growth & Conversion Analytics v1

This extends the existing `/admin/leads` CRM. It does not replace Cloudflare Web Analytics, deploy a new service or provision a database. Production activation requires founder approval and the platform-owned migration. Passing local tests does not verify real providers.

## Identity and events

The browser creates cryptographically random UUIDs in memory only. A measured **visit** starts on a public page load; it expires after 30 minutes. A reload or another tab starts another visit: this is deliberately not a unique-person/session estimate. A **page** is one load of `/`, `/security`, `/privacy` or `/terms`. After 30 minutes measurement stops for that page; only a new page load creates another visit. Later form submissions still work, but have no expired correlation context. A page_view is never invented for a render or idle timeout. No cookies, storage, cross-session IDs or fingerprinting are used for analytics. Existing CRM authentication storage is unrelated.

Each CTA activation starts a new **form attempt**. `design_partner_click` and `form_open` each occur once. `form_start` is the first input change per attempt, with no contents recorded. Continue emits `consent_step_view` once; every deliberate consented submit (including retries) emits `form_submit`. Failure emits `form_error`; explicit decline emits `consent_declined`; closing emits `form_close`. Closing after success is still a close, not abandonment. Events have independent UUIDs; PostgreSQL deduplicates event IDs, page views and one-time attempt events. Submit/error actions remain independently countable. There is no unload-based fabricated close event.

Only the server's reviewed insertion RPC result can emit `lead_created` or `repeat_submission`. The public event endpoint rejects these names. The growth submission wrapper calls the existing `submit_early_access_lead`, preserving atomic email deduplication and existing CRM fields. Its optional telemetry is a subtransaction: errors cannot roll back a valid insertion. A duplicate never sends new notifications. Honeypot success performs no storage, conversion or notification work. The browser never treats an HTTP 200 as a new-lead event.

Public business metrics require the exact `https://ai-mira.tech` origin and production branch. Admin/legal-unsupported paths, preview hosts, localhost, `?mira_test`, `?synthetic`, `synthetic: true` and `X-Mira-Synthetic: 1` are excluded. Legal public pages are included. Exclusion markers are analytical hygiene, not authentication or an anti-bot mechanism. Configure the existing Cloudflare WAF/rate-limiting rules for `/api/events` before enabling high-volume collection; payloads are at most 2 KiB and visits at most 500 accepted events. Do not treat anonymous client signals as fraud-proof.

## Attribution and historical data

Acquisition channel is independent of CTA placement (`source`). Sanitized UTM source/medium/campaign are bounded to 120/120/160 characters and accept only letters, digits, spaces, `_`, `-`, `.`. Email-like and URL-like tags are dropped. Referrers are HTTP(S) **origin only**: no credentials, paths, fragments or query strings. Known explicit LinkedIn/Google source tags take precedence, other explicit tags are Campaign; otherwise known referrer hosts map to LinkedIn/Google, other external origins to Referral, and absent/internal referrers to Direct. Unknown historical acquisition is Other rather than invented Direct. Country is a Cloudflare country code; device is a coarse category. Raw UA and IP are not stored.

Anonymous visits retain their first attribution. A separate private `first_touch` row preserves the first consented contact's acquisition fields; the existing lead RPC may continue its established last-nonempty repeat-submission attribution behavior. The CRM selected-lead view shows both. Historic lead values are not overwritten or retroactively interpreted as historical visits. No historical funnel is backfilled. Coverage begins at activation and rolls forward with retention; partial coverage is explicitly displayed.

## Funnel definitions

Date filters select visit **start** in UTC (inclusive dates, at most 31 days), and the visit's first channel. Events/outcomes belong to that visit's 30-minute observation window even across midnight. Cohorts younger than 30 minutes are incomplete.

- Visits: distinct visit IDs with a measured page_view. Page views: distinct measured page IDs in those visits.
- Clicks, opens, starts, consent views, submit attempts, errors, closes and declines: deduplicated corresponding events in that same measured visit cohort.
- New leads: server-confirmed new insertions with valid, correlated context. Repeat submissions: successful existing-email results with context. Uncorrelated/historical leads are not assigned invented visits.
- Visit-to-lead: **distinct visits with at least one new lead / measured visits**. Several contacts in a visit still yield one converted visit.
- Form-open-to-lead: **opened attempts with a new lead / opened attempts**. Errors followed by successful retries are one converted attempt, not several leads.
- CTA conversion: converted opened attempts / opened attempts at that placement.
- Channel/campaign conversion and UTC daily trends: converted visits / measured visits, grouped on first-visit attributes or visit-start date. Untagged campaigns remain explicitly untagged.
- Abandonment: opened attempts without any successful new/repeat submission, observed for at least 30 minutes. An error alone is not abandonment. Declines/closes are shown independently and may overlap abandonment.
- All rates with zero/unavailable denominators are null → **N/A**. Lead distribution is labelled distribution, never conversion. These denominators must never be mixed with Cloudflare Web Analytics counts.

## Companies and leads

No company name, role or team size is collected by the current form. Those fields display Unknown. Corporate domain is derived only from a voluntarily submitted work email, lowercased and syntax-checked; there is no anonymous company identification or enrichment. Known public email providers and invalid/unknown domains are separate from identified companies. The maintained provider list is intentionally finite and must be expanded when an uncategorized public provider is observed.

A company is one corporate domain. Its cohort date/channel/campaign/country come from its earliest non-excluded contact; its contact count includes all its business contacts. Date/channel filters select **first-contact company cohorts**. Lifecycle numerators use those same domains and reached milestones **as of report time**, not a fixed-length sales-cycle estimate. Meeting means `interview_scheduled` (scheduled, not confirmed attended); design-partner and pilot counts use explicitly reached stages. `pilot` is the only added status. A later status change does not erase recorded milestones. For historical records only the actual current status is seeded at migration time; no earlier stages/dates are inferred. There is no company-level website conversion denominator.

Leads retain the existing authentication, filtering, pagination, notes and 25,000-row bounded CSV export. When activated, compatible growth RPC variants add company domain, synthetic exclusion and separate email/Telegram outcomes. An opaque `?lead=<uuid>` link selects the lead after sign-in, regardless of list pagination/filters. Every read/update/export/statistics and direct-object request still verifies Supabase Auth and ADMIN_EMAILS server-side. Both founders use their own accounts. The identifier confers no authorization; URLs contain no personal information or access token.

## Notifications

`LEAD_NOTIFICATION_EMAIL` accepts one or multiple comma-separated addresses; trim, case-normalize and deduplicate. A maximum of 10 entries is accepted. Any malformed/empty entry fails the email configuration closed, records `invalid_configuration`, and does not block storage or Telegram. Full currently approved lead fields go to Resend. The target after approval is `hello@ai-mira.tech,s.kofanov@ai-mira.tech`.

Telegram uses the existing bot and chat ID. Its payload contains **only Company (domain if no submitted name), Role, Team size and Source** plus an inline `Open lead in CRM` button to `https://ai-mira.tech/admin/leads?lead=<opaque uuid>`. It excludes email, name, phone, IP, free-text goals, raw form data and credentials. The founders must privately add the existing bot to their group `MIRA — Design Partner Leads`; verify membership and permissions before changing the existing chat ID. No bot or group is created by this branch.

Each provider independently records `attempted` then `provider_accepted` or `provider_failed`, or records `not_configured`/`invalid_configuration`. Safe diagnostics contain provider, outcome, HTTP status and timestamps only. Provider responses, recipient addresses, token-bearing URLs and raw errors are not logged. `provider_accepted` is not confirmed recipient delivery; no `delivery_confirmed` claim is made without actual evidence. Resend uses a lead-ID idempotency key. Pages `waitUntil` keeps delivery independent of the form response; there is no queue or retry service. A process interruption may leave `attempted`; a failed outcome write may leave unknown/stale status. Retrying the public form does not resend a new-lead notification. Manual follow-up must inspect the existing provider logs rather than silently duplicating messages.

## Migration ownership / exact review artifact

The existing docs identify MIRA platform Alembic revision `d8e9f0a1b2c3` as owner of the reviewed Data API contract. **Do not apply website migrations directly to Production.** `docs/sql/growth-analytics-v1.sql` is the complete SQL review artifact to port into that existing chain, after reconciling the live insertion RPC signature and ownership. It has been executed against PostgreSQL in-process with a clearly labelled test double for the externally owned existing RPC, not against the live database.

It adds a private `mira_growth` schema for anonymous visits/events, contact first-touch, conversion deletion links, notification outcomes, coverage start and lifecycle milestones, plus the `pilot` constraint extension. All tables have RLS; PUBLIC/anon/authenticated/service_role receive **no base-table grants**. Security-definer functions use an empty search_path. Only reviewed `api` RPCs are granted to service_role:

- `record_growth_event_v1(jsonb)`
- `submit_early_access_growth_v1(jsonb,jsonb,boolean)`
- `record_lead_notification_v1(uuid,text,text,integer)`
- `growth_report_v1(date,date,text,integer)`
- `growth_lead_detail_v1(uuid)`
- `list_growth_leads_v1(integer,integer,text,text,date,date)`
- `update_growth_lead_v1(uuid,text,text)`
- `purge_growth_v1()`

The existing insertion RPC, base-table grants, exposed-schema allowlist (`api` only), Supabase Auth and ADMIN_EMAILS stay in place. Optional growth tables must not become an alternative public Data API. Platform review must validate the status trigger and existing RPC integration with its actual migration definitions before activation. No platform repository or branch was modified.

## Retention / deletion

Raw anonymous visits/events and private conversion links: at most **30 days**; notification outcome diagnostics: **90 days**. Run `api.purge_growth_v1()` daily from the **existing platform maintenance schedule**, not a new worker/queue. Activation is blocked until that owner confirms the schedule. The UI states the rolling coverage window. Contact first-touch/milestones follow the existing Privacy Notice's up-to-24-months-after-last-contact policy and cascade on contact deletion. Deleting a lead also removes its associated conversion events and notification records. Remaining non-identifying shared visit/page events expire within 30 days. A specifically identified synthetic test visit can be deleted from `mira_growth.visits` by the authorized platform operator to remove its entire event cohort; never expose a public deletion endpoint. Review the updated website Privacy Notice before activation.

## Exact Cloudflare activation changes (after approval only)

1. Reconcile/apply the reviewed SQL via the existing platform migration chain; verify RPC grants, RLS, status transition trigger and daily purge. No extra project/database/service or browser service-role binding.
2. Keep existing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAILS, RESEND_API_KEY, LEAD_NOTIFICATION_FROM and bot token. No additional Production secrets are requested.
3. Set server runtime **GROWTH_CRM_ENABLED=true** only after all growth RPCs exist. With it absent/false, legacy lead/list/update/CSV RPCs remain used.
4. Set server runtime **GROWTH_ANALYTICS_ENABLED=true** and build variable **VITE_GROWTH_ANALYTICS_ENABLED=true**, production context only. Rebuild the Pages artifact. Preview and localhost remain excluded even if misconfigured true; keep both flags false there. The event endpoint never accepts an alternate preview origin.
5. Keep **EARLY_ACCESS_ALLOWED_ORIGIN=https://ai-mira.tech**. Set **LEAD_NOTIFICATION_EMAIL=hello@ai-mira.tech,s.kofanov@ai-mira.tech**. Set the existing **TELEGRAM_CHAT_ID** to the verified private group ID only after founders approve membership and destination. Do not change ADMIN_EMAILS or replace founders' personal logins.
6. Ensure existing WAF limits cover `/api/events`; preserve the existing Cloudflare Web Analytics deployment. No Cloudflare Web Analytics query API or fabricated dashboard values are added.
7. Public routing uses the existing physical multi-page build (`/`, `/admin/leads`, `/security`, `/privacy`, `/terms`). The invalid catch-all rewrite to `/index.html` is removed; Pages' clean-URL resolution retains opaque query parameters. No deployment redesign.
8. Disable the two analytics flags to stop collection; disable GROWTH_CRM_ENABLED to return to legacy RPC paths. Preserve stored data for the approved retention/deletion path. Do not drop tables as an improvised rollback.

## Bounded validation and remaining real checks

- `npm run test:early-access`: existing form/backend/CRM regression suite with the corrected seven-active-CTA expectation; deprecated sources remain accepted for deployed clients.
- `npm run test:growth`: pure tracker, ingress/privacy/auth/notifications and PostgreSQL SQL-contract tests. PGlite is an ephemeral in-process PostgreSQL engine, not persistent test infrastructure.
- `VITE_GROWTH_ANALYTICS_ENABLED=true npm run build`, then `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:growth:browser` in Cloud (or install Playwright Chromium locally). Browser tests intercept every request, use the real React UI/Functions/SQL contract with test-only provider/Auth doubles, and send no real notifications. Screenshots under `artifacts/` contain synthetic records only.

Before calling this production-ready, after separately approved deployment perform one bounded real synthetic test using the existing infrastructure: one consented record + case-insensitive repeat; inspect server insertion/dedup, measured funnel definitions and synthetic exclusion, domain grouping, Resend acceptance for both founders (and actual inbox delivery separately), Telegram private-group message/privacy/button, both founders' authorized deep-link access and denied outsider access. Explicitly marked test traffic is excluded from business metrics, so do not demand it raise production conversion counters; verify exclusion and the correlated flow in the local automated test. Record the synthetic lead/visit IDs from the controlled test and ask the authorized existing platform operator to remove the contact and associated synthetic cohort through the approved deletion path. Do not remove unrelated visits or claim provider success proves delivery. No real check, live configuration change or deployment has been performed by this branch.
