# Growth Analytics v1 — bounded release gate

**Verdict: BLOCKED.** Website review/fixes are complete; the external activation evidence listed below is not available. No merge, live SQL, Production configuration/deployment or platform repository modification was performed. The initial review started at PR #12 HEAD `3732ba2f3f61869e2b94cd424de22e99f184fc94`; the expanded-application integration continues from `7d81ca7307ac80bd5d08abc96b5d1c00a7e4dcf4`.

The CRM password setup/recovery fix is technically independent of the growth migration. Its separate bounded evidence, auth-only backport and exact existing-project activation steps are in [CRM_PASSWORD_RECOVERY.md](CRM_PASSWORD_RECOVERY.md). This does not clear the growth activation dependencies below.

## Pinned reconciliation evidence

Platform source was read through GitHub API, without a checkout or modifications, at [`a541dde86259f1fa8a9c208aab593b3904534041`](https://github.com/KofAlina22/-mira-platform-clean/tree/a541dde86259f1fa8a9c208aab593b3904534041). The complete source migration graph has one head, **`b7c8d9e0f1a2`**. No later source migration in that graph redefines the website lead table/RPCs. Source review is not evidence of the revision actually applied to a database.

The relevant forward chain, oldest first:

```text
c6d7e8f9a0b1 -> d8e9f0a1b2c3 -> e9f0a1b2c3d4 -> f0a1b2c3d4e5
-> a1b2c3d4e5f6 -> b2c3d4e5f6a7 -> c3d4e5f6a7b8 -> d4e5f6a7b8c9
-> f7a8b9c0d1e2 -> a8b9c0d1e2f3 -> b9c0d1e2f3a4 -> c0d1e2f3a4b5
-> d2e3f4a5b6c7 -> e3f4a5b6c7d8 -> f4a5b6c7d8e9 -> a5b6c7d8e9f0
-> b6c7d8e9f0a1 -> a6b7c8d9e0f1 -> b7c8d9e0f1a2
-> NEW PLATFORM-OWNED GROWTH REVISION (ID not yet assigned)
```

The new growth migration must have `down_revision = 'b7c8d9e0f1a2'` at this pinned source, **not** branch off `d8e9f0a1b2c3`. Its owner must assign a real revision ID and reconcile the dependency if the head advances. Do not execute unrelated platform migrations from this website workstream.

Actual legacy RPCs, from [`d8e9f0a1b2c3_supabase_data_api_isolation.py`](https://github.com/KofAlina22/-mira-platform-clean/blob/a541dde86259f1fa8a9c208aab593b3904534041/backend/alembic/versions/d8e9f0a1b2c3_supabase_data_api_isolation.py):

| RPC | Actual input signature | Result |
| --- | --- | --- |
| submit_early_access_lead | `(p_email text, p_early_access_consent boolean, p_source text DEFAULT 'unknown', p_locale text DEFAULT NULL, p_utm_source text DEFAULT NULL, p_utm_medium text DEFAULT NULL, p_utm_campaign text DEFAULT NULL, p_referrer text DEFAULT NULL, p_country text DEFAULT NULL, p_device text DEFAULT 'Unknown')` | TABLE `(inserted boolean, lead_id uuid, email text, created_at timestamptz, country text, device text, utm_source text, utm_medium text, utm_campaign text, referrer text)` |
| list_early_access_leads | `(p_page integer DEFAULT 1, p_page_size integer DEFAULT 20, p_email text DEFAULT NULL, p_status text DEFAULT NULL, p_from date DEFAULT NULL, p_to date DEFAULT NULL)` | lead fields plus `total_count bigint` |
| update_early_access_lead | `(p_id uuid, p_status text DEFAULT NULL, p_notes text DEFAULT NULL)` | updated lead row |
| lead_statistics | `()` | TABLE `(metric text, label text, value bigint)` |

The current growth wrapper's ten named arguments and ten returned submission fields match the actual source contract. `tests/fixtures/platform-api.sql` now contains a provenance-labelled **exact submission SQL excerpt**, replacing the hand-written double; it executes only inside ephemeral test PostgreSQL. This does not prove the live deployed RPC definition matches source.

The actual [`database_security_manifest_v1.json`](https://github.com/KofAlina22/-mira-platform-clean/blob/a541dde86259f1fa8a9c208aab593b3904534041/backend/database_security_manifest_v1.json) currently allowlists only the four legacy RPCs. `d8` seals managed security state; `f0` repairs PUBLIC function-default ACLs and refreshes its prescribed seal. Therefore merely executing the website SQL is **insufficient**. The platform owner must review/version the additional eleven RPCs, ownership/search_path, private schema classification, trigger/constraint delta and forward/downgrade security verification. Do not edit historical migrations, casually refresh historical seals, expand exposed schemas, or restore direct base-table grants.

## Expanded lead form compatibility

The recovered founder-approved 3 December contract is now implemented in the existing form and PR #12; this dependency is **resolved**. A single new branch/PR check found no separate implementation to merge. Required email/company/role/team-size and optional name/CRM/call-recording/goal flow through strict website validation, atomic growth storage, the existing CRM/company report and notification allowlists. Unknown fields are rejected; no duplicate form/dashboard or fabricated profile is added.

The base platform RPC still has its verified ten arguments. The consolidated growth wrapper retains its jsonb signature and atomically stores the nullable expanded fields after the base RPC returns. The exact schema/RPC/security/maintenance/rollback contract is now in the single [PLATFORM_GROWTH_HANDOFF.md](PLATFORM_GROWTH_HANDOFF.md). Expanded application requests fail explicitly, rather than losing fields, if the growth storage flag/migration is not active.

## Retention reconciliation

- Founder instruction reported for **3 December**: 12 months after last contact.
- Later merged [legal PR #9](https://github.com/KofAlina22/mira-website/pull/9), **8 December**, explicitly records: “24 месяца подтвердил Сергей”, and changes the website notice to **up to 24 months after last contact**, with earlier deletion on request. Merge commit: `e496a4e2f90fe08f04fcd6b505338b969af819f7`.
- [PR #10](https://github.com/KofAlina22/mira-website/pull/10), HEAD `36306f8f261a1b5958ec64638af4a72c0164c2dd`, is still OPEN/DRAFT, with no approval reviews. It concerns the controller address and individual-employee FAQ; it does not amend retention and contains explicit unresolved confirmation markers.
- The accepted platform ADR-020 concerns product work-data contracts, explicitly invents no duration, and is not a replacement website retention policy.

**Resolution on accessible approval evidence:** 24 months is the later founder-confirmed, merged website contract; the earlier 12-month instruction is superseded by the explicit 8 December record. No remaining 12-vs-24 conflict appears in the reviewed published sources. The underlying external legal/chat approval was not independently retrieved; do not represent repository evidence as a signed legal opinion. Do not import PR #10's pending clauses or change contact retention to 12 months without a new approved amendment.

The new 30-day anonymous-event and 90-day diagnostic periods still need approval. The integration adds authoritative last_contact_at: database-clock consented inbound applications or an explicitly recorded, authenticated founder contact. Notes/status changes do not advance it; existing nulls are not backfilled from updated_at. Automatic contact/event/diagnostic retention starts disabled and requires recorded owner approval. Verified deletion requests use a separate at-most-30-day deadline and fulfillment path. The actual existing maintenance job and historical last-contact reconciliation remain external dependencies; see the consolidated handoff.

## Event-order and failure findings / fixes

1. **Confirmed storage defect:** the optional milestone trigger could throw outside the wrapper's telemetry subtransaction and roll back a valid lead insert/status update. Its exception boundary now returns the underlying row unchanged on telemetry failure. Missing milestones mean incomplete lifecycle history, never invented milestones.
2. **Confirmed measurement defect:** reports previously hid visits missing page_view and attempts missing form_open without exposing known incomplete denominators. Reports now return quality counters. A known missing page_view makes visit/channel/campaign/trend rates N/A; a known missing form_open also makes attempt/CTA rates N/A. Counts are labelled received/measured, not complete traffic. A later event reconciles by visit/attempt UUID and restores rates without generating a synthetic denominator event. Filtering is applied before computing quality.
3. **Confirmed cap defect:** the anonymous 500-event cap also discarded authoritative server outcomes. The cap now applies only to client ingestion; it cannot suppress a confirmed server conversion.
4. The wrapper still calls the real insertion RPC before optional telemetry. A missing/invalid context, unavailable event table or unavailable milestone table cannot roll back the lead. Event-ID and one-shot indexes prevent duplicate counts. The report cohort start is **first server receipt**, not an untrusted browser timestamp; time/channel attribution stays fixed after that first receipt. Server receipt timing and lost events can differ from user action timing.

This is best-effort anonymous measurement, not guaranteed delivery. Completely lost visits/events that never reach storage cannot be detected or reconstructed. A telemetry outage may undercount conversions without a recoverable event; optional milestone failure may leave history unknown. Do not equate zero known gaps with proof of complete collection, interpolate history, or compare these rates against Cloudflare traffic totals. No queue or permanent retry service was introduced.

## Single activation checklist — owner-approved execution only

This is the authoritative checklist for PR #12. Items marked BLOCKED require concrete evidence; placeholders are deliberately not deployable values.

- [ ] **A1 — Platform dependency (BLOCKED):** platform owner supplies the assigned forward growth revision ID, actual applied predecessor and approved source/manifest delta. Expected source predecessor at review: `b7c8d9e0f1a2`. Confirm the deployed ten-argument insertion RPC matches the pinned definition. Use the consolidated expanded-application SQL/RPC handoff when finalizing this revision; do not run source-head upgrades from the website task.
- [x] **A2 — Approved expanded form:** recovered contract implemented once in the existing form/CRM and consolidated growth wrapper. Required/optional fields, consent, unknown-field validation, repeat semantics, reporting and safe notifications have targeted coverage. Exact contract: [PLATFORM_GROWTH_HANDOFF.md](PLATFORM_GROWTH_HANDOFF.md).
- [ ] **A3 — Legal/retention owner:** retain the later approved 24-month contact policy, approve the new 30/90-day notice, resolve PR #10's separate pending clauses without assuming approval, and approve the expanded-field notice, verify the implemented server/CRM last-contact semantics, reconcile unknown historical contacts and confirm the existing privacy-operator deletion procedure.
- [ ] **A4 — Existing maintenance schedule (BLOCKED):** record the real existing job name/ID, owner, cadence, last successful run, failure alert destination and authorization. Add `SELECT api.purge_growth_v1();` to that existing daily path through its owner. No source-visible scheduler/job ID was found in the bounded platform metadata inspection and no runtime schedule was inspected. This is not a claim that none exists. Verify contact retention/verified-request processing, approve the relevant retention_policy flags/reference before activating collection, and monitor deletion deadlines. Do not invent a cron name or substitute lead updated_at for last contact.
- [ ] **A5 — Reviewed migration:** after the above dependencies and founder approval, have the platform owner apply the new forward migration through the existing chain. Verify RLS on private tables, postgres ownership, no PUBLIC/anon/authenticated EXECUTE and no service_role base-table grants, api-only exposure and the reviewed manifests/security tests. Keep legacy RPCs. The exact added service_role RPC identities are:

  ```text
  api.record_growth_event_v1(jsonb)
  api.submit_early_access_growth_v1(jsonb,jsonb,boolean)
  api.record_lead_notification_v1(uuid,text,text,integer)
  api.growth_report_v1(date,date,text,integer)
  api.growth_lead_detail_v1(uuid)
  api.list_growth_leads_v1(integer,integer,text,text,date,date)
  api.update_growth_lead_v1(uuid,text,text)
  api.purge_growth_v1()
  api.record_lead_contact_v1(uuid)
  api.request_lead_deletion_v1(uuid)
  api.fulfill_lead_deletion_v1(uuid)
  ```

- [ ] **A6 — Telegram destination (BLOCKED):** obtain the verified numeric **existing private group ID**, current bot membership/permission and both founders' membership. Intended group name: `MIRA — Design Partner Leads`. Its numeric ID is not in accessible configuration evidence; the group name is not an ID. Only then set `TELEGRAM_CHAT_ID` to that exact verified value. Do not create a bot/group or send a discovery/test message during this review.
- [ ] **A7 — Configuration after deployment approval:** retain existing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAILS, RESEND_API_KEY, LEAD_NOTIFICATION_FROM and TELEGRAM_BOT_TOKEN. Set runtime `GROWTH_CRM_ENABLED=true` only after migration. Set `EARLY_ACCESS_ALLOWED_ORIGIN=https://ai-mira.tech` and `LEAD_NOTIFICATION_EMAIL=hello@ai-mira.tech,s.kofanov@ai-mira.tech`. Set the verified A6 TELEGRAM_CHAT_ID. Confirm verified Resend sender/destination and existing WAF protection for `/api/events`; leave Cloudflare Web Analytics intact. No new Production secrets or connections.
- [ ] **A8 — Collection flags/build:** in production context only, set runtime `GROWTH_ANALYTICS_ENABLED=true` and build `VITE_GROWTH_ANALYTICS_ENABLED=true`; build/deploy the approved website commit. Keep both analytics flags false in preview. Local/admin/preview/synthetic exclusions remain enforced. No rollout here is authorized by preparing this checklist.
- [ ] **A9 — One separately approved real E2E:** use one unique founder-controlled synthetic work email with consent and an explicit synthetic marker. Confirm one record plus case-insensitive dedup; safe Telegram message and exact opaque CRM link; Resend acceptance and actual inbox delivery to **both** recipients separately; both founders' own Auth accounts can open the lead, outsider/direct-object requests cannot. Synthetic events/company contacts must stay excluded from business metrics. The production synthetic test validates exclusion, not positive production conversion counts: do not disable exclusion to make charts move. Use the retained controlled local-test evidence to validate the correlated positive funnel. If a positive live funnel/company conversion test is required, approve a narrowly isolated labelled measurement cohort/cleanup plan before executing; current public API deliberately does not collect synthetic funnel events.
- [ ] **A10 — Cleanup/evidence:** capture only safe test lead/visit identifiers and provider outcomes, not tokens or personal contents. Authorized owner deletes the synthetic contact through the existing approved workflow; cascades remove associated private outcomes/conversions. Remove any explicitly identified test visit through the private operator path, without touching other visits. Confirm no synthetic contact/event in business cohorts, attach real-check evidence and unresolved delivery/access findings. Keep logs within approved retention.
- [ ] **A11 — Rollback if needed:** set runtime `GROWTH_ANALYTICS_ENABLED=false`, remove/false build `VITE_GROWTH_ANALYTICS_ENABLED` and rebuild the previously approved website artifact; set `GROWTH_CRM_ENABLED=false` to resume legacy RPCs **together with the approved pre-expanded email-only website artifact**. Leaving the expanded form live with that flag false deliberately returns explicit 503; it must never silently discard application fields. Preserve data and maintenance purges. No dropping tables, downgrading the platform chain, restoring base grants or editing historical ACL seals. Record the existing rollback artifact/commit and owner before activation.

## Bounded validation evidence

Reused at original PR HEAD: build PASS, existing CRM/API tests 24/24, growth tests 5/5, browser E2E 1/1 and local Pages route checks. These are not claimed as new runs or real provider integration.

Targeted tests for this gate: `node --test --experimental-strip-types tests/growth-sql.test.ts tests/growth-release-gate.test.ts` — **2/2 PASS**, no skips. Tests execute the pinned actual base submission SQL plus the website review contract in ephemeral PostgreSQL. They cover conversion-before-page/open, a lost denominator event, late reconciliation, deduplication, the public event cap, unavailable milestone/event storage, date/channel cohorts, lifecycle grouping and grants. No live DB/provider call or installation occurred. The changed UI only displays the new quality diagnostics; no broad browser/regression suite was rerun.

## Expanded integration update

The complete database handoff is [PLATFORM_GROWTH_HANDOFF.md](PLATFORM_GROWTH_HANDOFF.md), including the pinned dependency, nullable columns, 18-field submission result, 24-column list result, eleven-RPC manifest delta, authoritative contact clock, disabled retention gates, deletion-request deadline and forward/rollback behavior. No extra form, infrastructure or live SQL was introduced. Remaining external gates are A1/A3–A11; A2 is resolved.

Current expanded-application validation: 8/8 targeted application/storage/notification/reporting/analytics contract tests PASS; changed form/CRM browser scenario 1/1 PASS; final website build PASS. The additional field contract, authoritative contact clock, retention gates and deletion deadlines are implemented locally. These results are not live migration, maintenance, inbox or Telegram integration evidence.
