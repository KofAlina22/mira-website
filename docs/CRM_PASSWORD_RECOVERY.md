# CRM password setup / recovery activation

The existing `/admin/leads` login now has **Forgot password?**, invitation/recovery password setup, confirmation and safe expired/invalid/used-link handling. This uses the existing Supabase project and existing server-only SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and ADMIN_EMAILS. No dependency, database, growth RPC, auth service or infrastructure was added.

## Security behavior

The server always requests `POST /auth/v1/recover?redirect_to=https%3A%2F%2Fai-mira.tech%2Fadmin%2Fleads`. A client cannot choose a redirect. Every request gets the same generic 202 response regardless of account/allowlist/provider state; Pages waitUntil keeps email I/O outside the observable response path. Only configured ADMIN_EMAILS addresses can trigger a request. Keep the existing provider rate limits, sender and email verification enabled.

The blocking first-party admin bootstrap captures invitation/recovery token_hash or implicit access-token callbacks, immediately scrubs sensitive query/fragments, and handles same-document hash changes. Only a valid opaque lead query is preserved. Refresh/provider tokens and provider error descriptions are discarded. PKCE codes without the original verifier fail closed and offer a fresh recovery link; the backend recover request does not initiate PKCE.

Token hashes are exchanged once at Supabase `/auth/v1/verify`. Both callback forms are checked against `/auth/v1/user`, the confirmed account and ADMIN_EMAILS before decoding trusted claims. Only a fresh OTP/invite/recovery session with an unexpired JWT/session_id is accepted, not an ordinary password/OAuth login token. The application never uses privileged admin-user password changes.

The recovery capability lives in a purpose-bound AES-GCM encrypted `__Host-mira-password` cookie: Secure, HttpOnly, SameSite=Strict, at most 15 minutes and no longer than JWT expiry. Its key is derived from the existing server secret, so no new secret is required. The browser receives a nonce in memory, not a login token. Every update rechecks same production Origin, cookie/nonce, Supabase user/session, ADMIN_EMAILS and an unchanged user-record snapshot.

Password and confirmation must match: at least 12 characters, at most 72 UTF-8 bytes, not whitespace-only. Passwords are not trimmed/transformed. Only `{password}` is sent to the user's `/auth/v1/user` with that user's bearer token. No supplied user ID/email/admin metadata can select a different account. Supabase password/MFA/reauthentication policies remain authoritative and are not disabled.

Success clears the cookie, locally revokes the recovery session through Supabase, and returns to ordinary CRM sign-in. Recovery credentials are never promoted into the existing sessionStorage login. Replayed token_hash links and successfully revoked implicit sessions are rejected. If password storage succeeds but provider logout fails, the UI explicitly reports that revocation is unconfirmed; a copied implicit bearer may remain valid until provider revocation/expiry. The old encrypted ticket cannot update after the user snapshot changes. Do not claim distributed single-use guarantees during provider failure; verify revocation in the real activation test.

Raw tokens, passwords, provider responses and cookies are not logged by the new handler. Admin HTML applies no-referrer, first-party-only CSP, connect-src self and frame-ancestors none, excluding third-party analytics there. The existing first-party tracker already excludes admin. Auth data/actions never enter growth events. Prefer fragment templates below: query credentials may already reach upstream access logs before any website can scrub them.

## Exact activation — existing project, only after approval

1. In the existing website Supabase project, **Authentication → URL Configuration → Redirect URLs**, add exactly **`https://ai-mira.tech/admin/leads`**. **Leave global Site URL unchanged.** Supabase may otherwise fall back to the current localhost Site URL even when redirect_to is supplied.
2. Inspect only the existing **Reset password** and **Invite user** email links. Standard `{{ .ConfirmationURL }}` is supported when the request/invite specifies the production redirect. If a template hardcodes localhost or uses `{{ .SiteURL }}`, replace that affected link with the appropriate one-time fragment URL:

   ```html
   <!-- Reset password -->
   <a href="https://ai-mira.tech/admin/leads#token_hash={{ .TokenHash }}&amp;type=recovery">Set a new MIRA password</a>
   <!-- Invite user -->
   <a href="https://ai-mira.tech/admin/leads#token_hash={{ .TokenHash }}&amp;type=invite">Set your MIRA password</a>
   ```

   Keep approved surrounding copy. Never paste actual email links/tokens in chat, PRs or logs.
3. Future invites through the existing authorized administrative workflow must use `redirectTo: 'https://ai-mira.tech/admin/leads'` (REST `/auth/v1/invite?redirect_to=https%3A%2F%2Fai-mira.tech%2Fadmin%2Fleads`). No public invite endpoint is added. Dashboard-generated invites that fall back to Site URL need the fragment template above or the existing redirect-aware operator path.
4. Retain both founders' exact ADMIN_EMAILS, separate Auth accounts, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Keep email verification, existing SMTP/sender and recovery limits. No new Production secret or browser service-role key. Do not alter MIRA Brain.
5. After deployment approval, release the auth-only fix/backport below, including its API, first-party bootstrap, headers and UI together. No SQL or GROWTH_* activation is needed. Do not deploy the whole blocked growth PR just to release recovery.
6. Sergei's account is confirmed: use **Forgot password** on the deployed production CRM, then the newly issued email to set/confirm a password. Do not delete/recreate the account or reuse a consumed invitation. An old email pointing to localhost cannot be repaired by a site it never reaches; issue a new redirect-correct link after activation.
7. One approved real Auth test: email delivery to the intended account; exact production landing/URL cleanup; matching password update; ordinary CRM login; replay of the original email and recovery session denied; expired/invalid-link handling; both founders' own authorized accounts and outsider denial. Record safe outcomes only. Real project Auth/MFA/password policy and successful local-session revocation must be verified; do not bypass provider policy to make a test pass.
8. Roll back to the previous approved auth artifact if needed, preserving changed passwords, correct redirect templates/allowlist and email verification. No destructive user operation or global Site URL workaround. Cookies expire; an artifact without this handler cannot process new setup links until restored.

## Release independently of growth migration

**Yes, technically independent.** The handler uses only existing Supabase Auth recover/verify/user/logout endpoints and the unchanged CRM login/config boundary, never `/rest/v1/rpc`, growth flags or new columns.

The published main baseline was checked at `fd057f05e50d002ae557f31aa7ffe2393ac52d6b`. A minimal runtime-only patch is prepared and checked with `git apply --check` against temporary snapshots of only the affected baseline files, without a checkout/worktree or main mutation. It includes:

- new `functions/api/admin/password.ts`, `public/admin-auth-callback.js`, `src/app/admin/CrmAuth.tsx`, `src/styles/admin-auth.css`;
- admin HTML bootstrap/referrer metadata and `public/_headers`;
- the small CrmCallbackGate wrapper and replacement of the existing Login component only, not the growth dashboard/application changes.

Review artifact: [`patches/crm-password-auth-only.patch`](patches/crm-password-auth-only.patch). It contains code, not credentials. Review/backport it through a release PR; merge and deployment still require founder approval. Nothing was merged/deployed here. Do not cherry-pick the whole PR #12 as an auth backport.

Compatibility evidence: baseline source/patch validation, targeted tests with **GROWTH_CRM_ENABLED=false** and no SQL, plus build. A direct read of the Production CRM shell was attempted but blocked by the Cloud proxy (403 CONNECT). No access change was requested. Live Supabase configuration/version, email delivery and password changes were not inspected or executed; real integration remains unverified.

## Tests and reference

`npm run test:auth` covers server proof/authorization, uniform responses, password confirmation, encrypted-cookie tampering/expiry, stale/unauthorized/unconfirmed/used sessions and early URL scrubbing. `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:auth:browser` exercises rendered forgot/recovery/invitation/expired/used/PKCE flows, clean URL/storage, callback priority and ordinary legacy login with all provider calls intercepted. `npm run build` validates the artifact. No real email, live DB, new test service or broad growth audit.

9 December 2026 results: **5/5 auth tests PASS**, **1/1 rendered browser scenario PASS**, **website build PASS**, **Wrangler Pages Functions compilation PASS**, and **auth-only patch apply check against the pinned main PASS**. Provider failures include an unavailable Auth API and password-save success with failed logout, reported separately from revocation. The synthetic screenshot is `artifacts/crm-password-setup.png` in the Cloud workspace (ignored, no real account data).

Official Supabase Auth source was read at `adc88bda133ed3dbc4fc38b42a5e0901f12a98ed`: verify.go, auth.go, user.go and logout.go. It establishes the expected API/session behavior, not the version deployed on the existing project.
