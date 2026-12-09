# Consolidated platform handoff — expanded applications + growth CRM

**Review artifact, not an execution instruction.** No platform file, live schema, Production secret or configuration was changed. Implemented website request contract comes from the recovered founder-approved 3 December email supplied in this workstream. A single published-branch/PR check found no separate form implementation; the existing form in PR #12 was extended.

## 1. Pinned source and migration dependency

The platform ref was rechecked once: `KofAlina22/-mira-platform-clean` main remains **`a541dde86259f1fa8a9c208aab593b3904534041`**, whose reviewed sole source Alembic head is **`b7c8d9e0f1a2`**. The owner must allocate one new **forward** revision with `down_revision = 'b7c8d9e0f1a2'` at that source, or explicitly rebase to a newer reconciled head. Its new revision ID and the actual database's applied predecessor are external evidence, not invented here. Do not branch a migration from the historical `d8e9f0a1b2c3` isolation revision.

The base ten-argument `api.submit_early_access_lead` and the other three legacy RPCs remain unchanged. Exact base input/output definitions and the pinned chain are recorded in [RELEASE_GATE.md](RELEASE_GATE.md#pinned-reconciliation-evidence). That isolation contract plus the `f0` ACL repair and later forward chain must already be present. The platform security manifest currently approves only the legacy four RPCs; the owner must version the forward delta and its verification without rewriting historical migrations or casually refreshing old seals.

**Complete proposed SQL:** [sql/growth-analytics-v1.sql](sql/growth-analytics-v1.sql). Port this consolidated artifact through the existing platform chain once, not as website CI SQL. Reconcile source ownership, applied RPC definitions and security verification before activation.

## 2. Website application contract

Required on the expanded path: `email` (existing email validation, max 254), `company` (2–120 Unicode code points), `role` (`head_ld`, `sales_enablement`, `cro_vp_sales`, `sales_manager`, `hr`, `other`), `team_size` (`lt50`, `50_100`, `101_250`, `251_1000`, `gt1000`).

Optional: `name` (max 100), `crm` (`salesforce`, `hubspot`, `other`, `none`), `call_recording` (`gong`, `zoom`, `other`, `none`), `goal` (max 500). Trim text and remove U+0000–001F/U+007F–009F controls before validation; no truncation as a substitute for rejecting overlength values. Blank optional values normalize to null; explicit enum `none` is a meaningful nonempty update.

Preserved envelope fields: `early_access_consent`, `source`, `created_at`, `locale`, `utm_source`, `utm_medium`, `utm_campaign`, `referrer`, `company_website`, `analytics`, `synthetic`. Unknown top-level fields and wrong scalar types are rejected with HTTP 400 `VALIDATION_ERROR` and a `fields` map (no submitted values echoed). Invalid email/consent retain explicit existing errors. `created_at` is legacy accepted metadata, never an authoritative contact clock. Client-supplied `last_contact_at` is unknown and rejected.

Analytics remains optional and best effort: malformed context or context with unknown keys is discarded in full rather than blocking a valid application. Only the existing UUID/path/source/attribution allowlist is forwarded. No company, role, team size, personal name, email, tools or goal enters anonymous events or first-touch attribution. This is distinct from the intentionally contact-linked business application table.

`GROWTH_CRM_ENABLED=true` enforces the required expanded fields. With that flag false, the legacy email/consent-only path still supports the old rollback artifact. An expanded payload is validated but returns HTTP 503 `APPLICATION_STORAGE_UNAVAILABLE` while the flag is false: it is never silently downgraded into the old RPC with lost application data. New website clients always send the approved expanded payload.

## 3. Schema and update semantics

Nullable columns on `public.early_access_leads`: `company text`, `role text`, `team_size text`, `name text`, `crm text`, `call_recording text`, `goal text`, `last_contact_at timestamptz`. Existing rows remain valid and null; **no fabricated company/profile/contact-time backfill**. Nullable length/enum/clean-text constraints are included. SQL repeats the type/value validation for the approved fields before invoking the legacy insertion routine.

The growth wrapper invokes the existing atomic normalized-email insertion/dedup RPC, then stores the approved fields in the **same transaction**. Successful repeats update only nonempty submitted application fields; omitted/null/blank optional values preserve stored values, while explicit `none` updates a tool selection. Existing status, notes and original created_at are not overwritten. Only a confirmed new insertion sends notifications. Optional telemetry remains isolated and cannot undo valid core storage.

Company identity stays the normalized corporate email domain, not a guess from the submitted company string. The report shows the earliest contact's first available submitted company name and distinct actually submitted role/team-size buckets across contacts in that domain. Missing historic values remain Unknown; public email providers remain separate. No anonymous company identification or inference of missing profiles is added.

### Authoritative last contact

- A successful **consented inbound application**, new or repeat, records the database server's clock via `clock_timestamp()`.
- An authenticated founder can explicitly select **Record contact now** in the existing CRM after a real conversation or correspondence. `POST /api/admin/leads` accepts exactly `{id, action: 'record_contact'}`; the server authenticates/authorizes first and calls `api.record_lead_contact_v1`. No client date is accepted. This is a founder attestation, not automatic inbox/provider verification.
- Notes, status changes, page events, notification acceptance/failure and analytics operations **do not** advance last_contact_at.
- Existing nulls mean unknown. Never substitute updated_at/created_at. Historical backfill needs independent last-contact evidence and the owner's approved operator workflow; until reconciled, automatic contact retention skips unknown timestamps rather than inventing a contact date.

## 4. Exact added RPC surface / return contracts

All are security-definer, owner `postgres`, `search_path=''`, execute only for `service_role`. No overload replaces a legacy signature.

| Exact signature | Return contract |
| --- | --- |
| `api.submit_early_access_growth_v1(p_lead jsonb, p_context jsonb, p_excluded boolean DEFAULT false)` | `SETOF jsonb`, PostgREST array; each result has the base 10 fields (`inserted`, `lead_id`, `email`, `created_at`, `country`, `device`, `utm_source`, `utm_medium`, `utm_campaign`, `referrer`) plus `company`, `role`, `team_size`, `name`, `crm`, `call_recording`, `goal`, `last_contact_at` (nullable application values, server contact timestamp). |
| `api.record_growth_event_v1(p_event jsonb)` | void; no contact data. |
| `api.record_lead_notification_v1(p_lead_id uuid, p_provider text, p_outcome text, p_http_status integer DEFAULT NULL)` | void; safe outcomes only, no raw provider/recipient payload. |
| `api.growth_report_v1(p_from date, p_to date, p_channel text DEFAULT NULL, p_company_page integer DEFAULT 1)` | jsonb: measurement/coverage/quality, funnel, segments, CTAs, trends, company_summary, company_page/pages and companies. Company rows now include nullable `company`, `roles text[]`, `team_sizes text[]` in addition to domain/contacts/country/channel/campaign/milestones. No name, goal, email, CRM or call-recording text in anonymous aggregates. |
| `api.growth_lead_detail_v1(p_id uuid)` | jsonb or SQL null: authorized lead row excluding user_agent, including all application fields and last_contact_at, plus company_domain, first_touch, excluded, notifications. |
| `api.list_growth_leads_v1(p_page integer, p_page_size integer, p_email text DEFAULT NULL, p_status text DEFAULT NULL, p_from date DEFAULT NULL, p_to date DEFAULT NULL)` | TABLE `(id uuid,email text,created_at timestamptz,country text,device text,source text,status text,notes text,utm_source text,utm_medium text,utm_campaign text,referrer text,company_domain text,notifications jsonb,excluded boolean,total_count bigint,company text,role text,team_size text,name text,crm text,call_recording text,goal text,last_contact_at timestamptz)`. |
| `api.update_growth_lead_v1(p_id uuid,p_status text DEFAULT NULL,p_notes text DEFAULT NULL)` | SETOF jsonb updated lead row, excluding user_agent; does not advance last_contact_at. |
| `api.record_lead_contact_v1(p_id uuid)` | jsonb updated lead row excluding user_agent, or SQL null if missing; server clock only. |
| `api.request_lead_deletion_v1(p_lead_id uuid)` | jsonb `{id, requested_at, due_at}`; idempotent first deadline, at most 30 days. Only a verified request may be registered by the existing privacy operator. |
| `api.fulfill_lead_deletion_v1(p_lead_id uuid)` | boolean; deletes only an existing registered request's contact; cascades contact-linked data/conversion events. Not a public deletion endpoint. |
| `api.purge_growth_v1()` | void: fulfill verified deletion requests, then run independently gated automatic contacts/events/diagnostics retention. |

`p_lead` contains the existing `p_email`, `p_early_access_consent`, `p_source`, `p_locale`, `p_utm_source`, `p_utm_medium`, `p_utm_campaign`, `p_referrer`, `p_country`, `p_device`, optional `channel`, plus exactly the seven approved application keys. Unknown keys/types/enum/lengths are rejected by SQL too. Nullable/missing application keys are accepted internally for the unchanged ten-field rollback caller; required fields are enforced at the expanded public API. `p_context` contains only the existing anonymous correlation/attribution keys.

CSV preserves the original column prefix, pagination checks and 25,000-row limit. Growth mode appends the eight new column names; all user text is quoted/escaped and formula-prefixed cells are neutralized. Legacy export mode remains unchanged in column shape.

## 5. Security manifest delta / RLS / grants

Add exactly the **11** signatures above to the owner's approved RPC manifest, each with `execute_roles: ['service_role']`, `security_definer: true`, `owner: 'postgres'`, `search_path: ''`. Preserve all four legacy manifest entries, api-only Data API exposure, role membership/default-ACL checks and no base-table/sequence grants. Private helper functions are not approved public RPCs.

Private schema `mira_growth`: settings, visits, events, first_touch, conversion_links, notifications, milestones, retention_policy and deletion_requests. All have RLS and no client-role policies. Revoke all base-table and helper-function privileges from PUBLIC/anon/authenticated/service_role; private schema has no client USAGE. No service-role key reaches the browser. Existing Supabase Auth and ADMIN_EMAILS checks protect CRM routes, including the new contact action. Privacy deletion RPCs have no public HTTP surface and are used only via the existing authorized operator workflow.

The platform owner must include the nullable public-column/constraint delta, trigger, private schema and new api function identities/definitions in the forward security verification. The SQL review artifact does not itself alter the platform manifest or d8/f0 state seals. Validate the security forward/downgrade policy in that repository under its owner; do not edit historical revisions or restore public/base-table grants.

## 6. Retention and existing maintenance integration

Approved contact policy: up to **24 months after last contact**, per merged PR #9 and the current founder instruction. New anonymous event period **30 days** and diagnostic period **90 days** remain proposed pending approval. Verified individual deletion requests must be completed within **30 days**.

`mira_growth.retention_policy` starts with `contacts_enabled=false`, `analytics_enabled=false`, `diagnostics_enabled=false`. Enabling any requires nonnull `approved_at` and a nonempty `approval_reference` from the authorized policy owner. Cloudflare flags cannot activate retention. Do not change these rows without the relevant duration/workflow approval; a reference string alone is not proof of that approval.

The existing maintenance owner must supply its real job ID/name, owner, cadence, authorization, last successful run and alert destination. No scheduler/service is created. Add `SELECT api.purge_growth_v1();` to that existing **daily** path only through its approved change process. Before collection flags turn on, approve/enable the corresponding retention periods and verify the job. Purge handles:

1. Already verified individual deletion requests independently of automatic-retention gates, normally on the next daily run; `requested_at/due_at` and a monitoring/operator deadline preserve the at-most-30-day obligation. Repeated requests do not extend the first deadline. The existing operator may call fulfill immediately.
2. Contacts only when enabled and `last_contact_at < server_now - interval '24 months'`. Unknown legacy last contact is explicitly excluded from automatic eligibility and must be reconciled by the privacy owner.
3. Anonymous visits/events/links older than 30 days only when analytics retention is enabled.
4. Safe notification outcomes older than 90 days only when diagnostics retention is enabled.

Contact deletion cascades application, first-touch, milestones, outcomes and associated conversion events. Shared non-identifying visits expire separately; a known synthetic test cohort can be removed by the authorized private operator path. The privacy operator must retain minimal non-PII fulfillment evidence in the existing workflow because the contact-linked request row cascades on deletion. No claim of real deadline enforcement is made until the actual job/operator monitoring is verified.

## 7. Privacy and notification boundary

Email: full stored approved application, consent, attribution and server timestamps to the existing validated/deduplicated comma-separated recipient list (target after approval: `hello@ai-mira.tech,s.kofanov@ai-mira.tech`). Missing optional values are omitted rather than invented. Existing Resend integration and separate provider acceptance/failure records remain.

Telegram: only submitted company (corporate domain fallback for historical records), role, team-size bucket and source plus protected opaque CRM link. Possible email/phone-like company text is reduced to Unknown in Telegram only. No name, customer email, tools, goal, IP, raw form/analytics context or credentials are transmitted there. HTML is escaped. New/repeat dedup still prevents duplicate notifications, and provider failure cannot lose the core application.

## 8. Forward/rollback compatibility and activation order

Use the single [activation checklist](RELEASE_GATE.md#single-activation-checklist--owner-approved-execution-only); this handoff supplies its database evidence, not a second execution checklist.

- Forward: owner assigns/reviews/applies the one consolidated migration and manifest delta first; validates the 18-field submission result and 24-column list; verifies maintenance/retention and privacy handling; then founders approve website activation with GROWTH_CRM_ENABLED and production analytics build/runtime flags. This website artifact must not accept-and-drop application fields before migration.
- Rollback: deploy the previously approved **email-only** artifact together with disabling GROWTH_CRM_ENABLED and the analytics flags. Disabling only GROWTH_CRM_ENABLED while leaving the expanded form live intentionally causes explicit 503, not data loss. Preserve new stored columns/RPCs and privacy/deletion maintenance. No table drops, automatic destructive downgrade or historical security-seal edits. Reactivation must use this integrated contract, not the previous truncated wrapper.
- The SQL file is a one-time unapplied review migration, not idempotent DDL. If an earlier review-only variant was applied outside this task, stop and have the owner author a forward reconciliation instead of rerunning CREATEs or dropping data. No live schema state was inspected here.

## 9. Bounded evidence and remaining dependencies

Targeted local tests exercise required/optional fields, validation/controls/unknown keys, actual pinned base insertion RPC + expanded storage, repeat preservation, last-contact authority, company reporting, full email/private Telegram, CSV safety, grants, gated purge and deletion deadlines, and the changed rendered form/CRM flow. All external requests in automated tests are test-only intercepted calls; no real notifications or permanent test service. Final targeted command covered 8/8 tests (application/normalization, RPC storage/reporting/retention, notification/privacy, event ingress and release-gate contracts), the changed rendered application/CRM browser scenario passed 1/1, and the final website build passed.

Still external: assigned/applied platform revision and approved manifest/security integration; actual existing maintenance job + legacy last-contact reconciliation; approved retention activation/privacy notice; verified numeric existing Telegram group ID and memberships; founder approval for activation/rollback and one bounded real E2E with both recipients/accounts and synthetic cleanup. The missing-form-implementation dependency is resolved by this approved contract and its implementation in PR #12. No new Production secret or extra infrastructure is requested.
