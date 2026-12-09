# CRM auth-only release

Source: PR #12, `4fb59ecc5e49c4a0e2662063ee695ad95c77f33d`, `docs/patches/crm-password-auth-only.patch`. Applied unchanged to main `fd057f05e50d002ae557f31aa7ffe2393ac52d6b` on `codex/crm-password-recovery-release`. The eight runtime files are accompanied only by auth-specific coverage, its npm script, this note and a type-only/explicit-extension import correction in the existing login endpoint so Node can load it for auth regression tests. Login logic, existing website application, CRM data APIs, database contracts, dependencies and lockfile are preserved.

## Behavior and security

The existing `/admin/leads` login includes Forgot password, invitation/recovery setup, confirmation and invalid/expired/used-link handling. Recovery requests always use `https://ai-mira.tech/admin/leads` and return a generic response independent of the address/provider outcome. Only ADMIN_EMAILS can trigger email and update their own confirmed account.

One-time token_hash and standard implicit invitation/recovery callbacks are verified against the existing Supabase Auth user/session boundary. Ordinary password/OAuth sessions cannot be relabelled as recovery. A blocking first-party bootstrap immediately removes sensitive query/fragments, handles hash navigation and discards refresh/provider tokens. Only an opaque CRM lead query may remain. Unsupported PKCE codes fail closed and offer a fresh link.

The short-lived recovery capability is encrypted in a Secure/HttpOnly/SameSite cookie for at most 15 minutes, bounded by token expiry. Updates recheck the production Origin, nonce, ADMIN_EMAILS, confirmed user/session and unchanged user snapshot. Only the user's own Auth `/user` password update is used, never an admin password mutation. Existing provider password/MFA/reauthentication policies stay authoritative. Passwords must match, contain at least 12 characters and at most 72 UTF-8 bytes, and cannot be whitespace-only; they are not trimmed.

Success clears the cookie and revokes that local recovery session; the user then signs in normally. Recovery credentials are never stored as a regular CRM login. If password storage succeeds but provider logout fails, the UI distinguishes saved password from unconfirmed revocation. A copied implicit bearer may remain valid until provider revocation/expiry in that failure case; an old encrypted ticket cannot update after its user snapshot changes. Verify provider revocation in the approved real test.

The new handler does not log tokens, passwords, cookies or provider bodies. Admin no-referrer/CSP prevents third-party/referrer exposure. Fragment email templates avoid putting token hashes in upstream access-log query strings.

## Activation after founder approval

1. The exact Supabase Redirect URL `https://ai-mira.tech/admin/leads` is **already configured, per founder confirmation**. Leave the global Site URL unchanged. Retain existing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAILS, the separate founder accounts, sender, verification and provider limits. No new environment variable or database migration is needed.
2. Inspect only Reset password and Invite user email links. Standard `{{ .ConfirmationURL }}` works when the request supplies the production redirect. If the affected template hardcodes localhost or uses `{{ .SiteURL }}`, replace only that link with the corresponding one-time fragment URL; keep approved surrounding copy:

   ```html
   <!-- Reset password -->
   <a href="https://ai-mira.tech/admin/leads#token_hash={{ .TokenHash }}&amp;type=recovery">Set a new MIRA password</a>
   <!-- Invite user -->
   <a href="https://ai-mira.tech/admin/leads#token_hash={{ .TokenHash }}&amp;type=invite">Set your MIRA password</a>
   ```

3. Future invitations through the existing authorized workflow must use `redirectTo: 'https://ai-mira.tech/admin/leads'` (REST `/auth/v1/invite?redirect_to=https%3A%2F%2Fai-mira.tech%2Fadmin%2Fleads`). Dashboard invites that fall back to Site URL need the fragment template above or the redirect-aware operator path. No public invite endpoint is added.
4. After explicit approval, merge/release this dedicated PR and deploy API, bootstrap, admin headers and UI together through the existing website process. No release/configuration operation is performed by preparing this PR.
5. Sergei's account is already confirmed: use Forgot password to obtain a fresh production link, set/confirm the password, then sign in. Do not delete/recreate his account or reuse old localhost/consumed invitation links.
6. Perform one approved real Auth check on the existing project: correct email recipient and production landing; clean URL; password update; ordinary CRM login; replay/expired-link rejection; both founders' own authorized accounts and outsider denial. Confirm actual provider revocation. Record safe outcomes only, never email links or credentials. Live delivery/configuration and password changes are not proven by automated tests.

Rollback: redeploy the previous approved website artifact if necessary. Preserve changed passwords, corrected templates/Redirect URLs and email verification. No user deletion, SQL or global Site URL workaround. Recovery cookies expire and the older artifact cannot process new setup links until the handler is restored.

## Bounded release validation

Run `npm run test:auth` and `npm run build` once on the actual release branch. Auth tests use only Node built-ins and intercept all provider calls; they cover generic recovery responses/fixed redirect, allowed confirmed accounts, encrypted-cookie tampering/expiry, own-user updates/confirmation, replay/stale/unauthorized sessions, provider failures and early URL scrubbing. No real email or permanent test service is used.

The existing Cloud-installed headless Playwright can also exercise the source PR's auth-only browser scenario against the release build, using the unchanged CRM heading/contract and mocked providers. It is a test harness, not a release dependency. No package installation is required. Release test outcomes are recorded in the PR; live email/password/access verification remains a post-approval step.

9 December 2026, actual release branch: **5/5 auth tests PASS**, **1/1 rendered auth browser scenario PASS**, **website build PASS (one build)**, **Pages Functions compilation PASS**. The first test attempts stopped before execution on the legacy login import; correcting its type/extension declaration allowed the targeted tests to run. No login logic changed and the website build was not repeated. Final diff review confirms that the public application form, shared/admin data APIs, schema/RPC contracts, lockfile and dependency versions match the pinned main.

## Recovery dispatch incident — minimal follow-up

Baseline: deployed/merged PR #13, main `0964629291967fd212092854a4ff2cf8451c90da`. Confirmed code defect: recovery discarded every provider response and swallowed transport errors with no diagnostics. The generic 202/Check your inbox also covers skipped input/ADMIN_EMAILS gates, so it never proved a subrequest was made. The existing async work starts immediately and is attached to Pages waitUntil; the delayed-provider regression verifies that completion remains observable after the public response. No evidence justifies replacing this lifetime mechanism or changing Auth headers/authorization.

The exact cause of the reported Production attempt is **not established**: no corresponding Pages Functions request/dispatch record was supplied. Missing Supabase Auth logs alone cannot distinguish a local gate, transport failure or an upstream gateway rejection. The reported old magiclink verification at 20:03:44 with localhost is a different Auth action; this request path issues only POST `/auth/v1/recover` with the fixed production redirect. Do not treat that verification as evidence of a new recovery request, or change global Site URL to explain it.

The follow-up now checks `response.ok`/numeric HTTP status and records fixed JSON fields only: `event`, random per-request `request_id`, `outcome`, `provider_status`, `gate`, `elapsed_ms`. It never reads/logs a provider body or error message, email, account record/existence, password, token, headers, cookie, IP or URL. Public 202/body are unchanged for every request outcome; `X-Mira-Recovery-Request-Id` is always a fresh UUID for those responses, never a status/account hint. Provider acceptance is not proof of email delivery or account existence.

### One next Production attempt, after approved deployment

No secret, database, retention, Site URL or extra service change is required. Use the existing Cloudflare Pages Functions real-time log view/tail, capturing this attempt without sampling gaps; do not introduce a log drain or paste raw requests. Confirm the hotfix commit is deployed before starting.

1. Open the production CRM, use Forgot password once for the intended founder's own account. Record only the UTC time, `/api/admin/password` response status and `X-Mira-Recovery-Request-Id` from the browser Network panel. Never copy request payloads, cookies, email links or credentials.
2. Filter existing Functions logs for that UUID and `event=crm_password_recovery`. Allow the 6.5-second provider timeout to finish. Interpret the final safe outcome:

   | Outcome | Meaning / next action |
   | --- | --- |
   | `not_dispatched`, gate `input` | Input did not pass the existing type/format/length gate. No Auth call was attempted. |
   | `not_dispatched`, gate `admin_configuration` | Deployed ADMIN_EMAILS has no entries. Correct the existing Production website binding through its owner; do not bypass authorization. |
   | `not_dispatched`, gate `allowlist` | Normalized input did not match the deployed comma-separated ADMIN_EMAILS. Check the intended address against the actual Production website binding, not preview; do not log or publish either value. This is an authorization gate, not a Supabase account lookup. |
   | `dispatch_started` then `provider_rejected` | A response was received: numeric `provider_status` separates gateway/auth rejection (e.g. 401/403), rate limiting (429) or provider failure (5xx). Correlate the time with existing provider logs; do not infer a specific SMTP/key error without that evidence. |
   | `timeout` or `transport_failure` | No provider response was obtained. Investigate the existing subrequest/connectivity/configuration path; no raw exception is logged. |
   | `provider_accepted` | Supabase returned a successful status. Check the corresponding recovery log and actual inbox delivery; this does not certify either. |

3. An absent header on a 202 indicates that this instrumented response is not active/being observed. A 403/415/503 before the request action is a guard/configuration rejection, not a successful dispatch. If no matching logs are captured, first verify deployment and the existing log capture; do not invent a provider result. `dispatch_started` without a terminal record is incomplete evidence, not proof of delivery/cancellation.
4. When a genuinely new recovery email arrives, use that new link, confirm clean production landing, set/confirm the password, sign in normally and verify replay denial. Record safe outcomes only. No real delivery or password mutation was performed while preparing this follow-up.

Only `password.ts`, its focused auth tests and this runbook change. Roll back to PR #13's approved artifact if needed; do not change the public application, CRM data contracts, database or other workstreams.

Follow-up validation on `codex/crm-recovery-diagnostics-fix`: **7/7 auth tests PASS**, **website build PASS**, **Pages Functions compilation PASS**. Coverage includes both configured founder entries, the exact POST/redirect/apikey contract, all dispatch gates, deferred waitUntil completion, accepted/rejected provider statuses, timeout/transport classification, uniform public responses and fixed-field log redaction. All providers are intercepted inside tests; the website and Functions builds each ran once. Real Production cause/delivery still require the correlated attempt above.
