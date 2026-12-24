# Phase 5B.1 Final Security and Privacy Audit

- **Project:** PathFinder 2.0
- **Branch:** `pathfinder-v2`
- **Baseline commit:** `b5f120e252814143a0f432ac712bf97e8447ac98`
- **Phase 5B.2 baseline commit:** `f069fa3cdc1239eb2c7bd7454ca6ccac337efcae`
- **Status:** Phase 5B + Phase 5B.1 security refinements are committed at `f069fa3`. Phase 5B.2 (data privacy and AI abuse prevention) is implemented, tested and documented on branch `pathfinder-v2` but **not committed**; it awaits approval. No push, deployment or Phase 5C work has been performed.
- **Scope:** authentication/authorization, session and refresh-token lifecycle, logout/offline behavior, Origin/CSRF and cookie configuration, guest capability tokens, API security, AI abuse prevention, data privacy and remaining audit findings
- **Environment:** local development/test stack only (headless Chrome 159 against the Vite dev server on `localhost:5173` and the actual Express app on port 5000 with a temporary `MongoMemoryServer` and mocked AI). No production database or third-party system was accessed.

## Executive summary

The original Phase 5B audit reported 0 Critical, 2 High, 5 Medium and 5 Low findings. Phase 5B.1 resolves the long-lived bearer-token finding and several lower-severity items, and adds focused regression coverage for session rotation, logout and guest-token privacy.

| Severity | Original | Resolved/mitigated | Remaining |
| --- | --- | --- | --- |
| Critical | 0 | 0 | 0 |
| High | 2 | 1 | 1 |
| Medium | 5 | 2 | 3 |
| Low | 5 | 3 | 2 |

Deployment status: **not blocked by a Critical issue**. H1 (no retention, deletion or account-close process) still blocks a public deployment involving minors until it is mitigated or explicitly accepted. H2 is mitigated by session-bound short-lived access tokens, rotating HttpOnly refresh sessions and server-side revocation. Remaining Medium/Low items are unchanged product or operational follow-ups.

**Phase 5B.2 update:** in-app report/account deletion and explicit guest-report retention are now implemented (H1 resolved in-app). The remaining blocker for a public deployment involving minors is age assurance/parental consent plus legal review of the privacy notice and consent wording; see the Phase 5B.2 section below.

## Resolved or mitigated in Phase 5B / 5B.1

### H2 (High, resolved) Long-lived bearer JWT in localStorage with no revocation

**Implementation**

- Access tokens are now 15-minute HS256 JWTs (`ACCESS_TOKEN_TTL`) with `sub`, `typ: "access"`, unique `jti` and session id `sid`, held only in memory on the client (`client/src/api/axios.js`). Nothing is written to `localStorage` as `pf_token`.
- `server/middleware/authMiddleware.js` accepts only session-bound access tokens: it requires `typ === "access"`, valid ObjectId `sub` and `sid`, and an active `Session` matching the user with no `revokedAt` and unexpired sliding and absolute expiry. The stateless fallback was removed. Legacy tokens signed with only `{ id }` (the previous 7-day format), tokens without `typ`/`sid`, wrong-type tokens and orphaned sessions return `401 TOKEN_INVALID` or `SESSION_REVOKED` without a user/session DB fallback. **Existing signed-in users must sign in again; account data is unchanged.**
- Refresh tokens are 256-bit random values delivered only in an HttpOnly `pf_refresh` cookie scoped to `/api/auth`, stored in MongoDB only as SHA-256 hashes (`server/models/Session.js`, `server/utils/session.js`). Plaintext refresh tokens never appear in JSON responses.
- Refresh rotation is atomic (`findOneAndUpdate` guarded by the current hash, revocation and expiry), slides the 30-day refresh expiry up to a 90-day absolute cap, and records consumed hashes in a bounded `rotatedTokens` history (last 10 hashes with rotation timestamps). A concurrent or out-of-order tab presenting a token rotated within the 30-second grace window receives an access token without replacing the winning cookie; replay outside the grace window revokes the whole session family with `SESSION_REUSED`. Logout matches both the current hash and rotated history.
- `POST /api/auth/logout` revokes the server session and clears the refresh cookie. `GET /api/auth/me` and all protected routes reject the previously issued access token immediately after logout.

**Evidence**

- `server/tests/auth.test.js`: legacy `{ id }`, missing `typ`, missing `sid`, wrong `typ`, expired, unknown-session and deleted-user tokens return the expected 401 codes. Existing short legacy passwords still sign in.
- `server/tests/sessionSecurity.test.js`: `Session` collection defines the `{ expiresAt: 1 }` TTL index with `expireAfterSeconds: 0`, plus the unique `tokenHash` and `rotatedTokens.tokenHash` indexes; 5-way concurrent refresh issues one replacement cookie and keeps one session; grace-window retry returns an access token with no cookie; expired grace window revokes the session; multiple sequential rotations keep out-of-order history; logout revokes access tokens and rotated cookies; refresh tokens never appear in response bodies; tampered/expired tokens fail.
- `server/tests/security.test.js`: malformed/legacy/wrong-algorithm claims are rejected before querying MongoDB.

### M1 (Medium, mitigated) Guest report capability

- Guest summaries now receive a random 32-byte capability token returned once at creation. Only its SHA-256 hash and an expiry (`GUEST_REPORT_TTL_DAYS`, default 30 days) are stored; retrieval and translation require the `X-Report-Token` header. A summary ObjectId alone is not a guest secret, and legacy guest reports without a token hash are no longer accessible by ID.
- The browser keeps the guest token in the URL fragment (`#report=...`) for reload recovery and in `sessionStorage` (`pf_report_token:<id>`), never in the query string, `localStorage` or server logs. `client/index.html` and Helmet set `strict-origin-when-cross-origin` as the referrer policy. The client sends no analytics or external telemetry, and logout clears cached guest tokens.
- The client waits for startup auth restoration before fetching a report by ID, so refreshing an owned-report URL sends the restored Bearer token instead of an anonymous guest request (verified in a real browser).
- No explicit per-report revocation route was added; expiry, hashing and owner checks are implemented.

**Evidence**

- `server/tests/summaryTranslation.test.js`: guest capability is hashed at rest with an expiring timestamp, not echoed in responses or captured warning logs, requires the header, expiry rejects both retrieval and translation with 404 without calling the AI, legacy guest records without a token hash remain inaccessible, and responses return the strict referrer policy.
- Real-browser run: guest token stayed in the fragment and `sessionStorage`, appeared only in `X-Report-Token`, was absent from request URLs/other headers/localStorage, and no external or analytics requests occurred.

### M4 (Medium, resolved) Password hash excluded by default

- `User.password` now uses `select: false` (`server/models/User.js`). Login and password checks explicitly request `+password`; all other queries exclude it. Registration/login responses and auth tests confirm no hash is returned.

### L1, L4, L5 (Low, resolved)

- **L1:** development server binds to `127.0.0.1` by default; production binds to `0.0.0.0`, with an explicit `HOST` override (`server/index.js`).
- **L4:** `approve-expert --audit` prints only counts; approval/rejection messages no longer print account emails; missing-account errors are generic (`server/scripts/approve-expert.js`).
- **L5 (login timing):** unknown emails perform a real bcrypt comparison against a fixed dummy hash before returning the generic `INVALID_CREDENTIALS` response (`server/routes/auth.js`). Registration still returns `EMAIL_TAKEN` by product design, which remains a low account-existence signal.

## Phase 5B.1 Origin, cookie and logout refinements

### Origin, CSRF and cookie configuration

- `server/middleware/csrf.js` requires both an allowed `Origin` (or `Origin` derived from a valid `Referer`) and `X-CSRF: 1` on refresh and logout. The Express origin gate and CORS allow list use `CLIENT_URL` plus `http://localhost:5173` in non-production; disallowed origins get 403 and cookie endpoints fail closed with `CSRF_ORIGIN_DENIED` or `CSRF_HEADER_REQUIRED`.
- `server/utils/session.js` defaults to `SameSite=Lax` in every environment, including production. Same-site deployment (frontend and `/api` on the same site, or Vite proxy in development) is the preferred architecture and keeps the refresh cookie first-party when browsers block third-party cookies.
- Cross-site deployment requires the explicit opt-in `COOKIE_SAME_SITE=none`, which forces `Secure` and rejects `COOKIE_SECURE=false`. `COOKIE_SECURE=false` is also rejected in production generally. `server/config/runtime.js` validates `COOKIE_SAME_SITE`, `COOKIE_SECURE` and positive session/guest TTL values at startup without echoing secret values.
- The refresh cookie is `HttpOnly`, path `/api/auth`, and gets `Secure` in production or with `SameSite=None`. In development over HTTP it is `Lax` and not `Secure` so local login works.
- If the refresh cookie is blocked or missing, `POST /api/auth/refresh` returns `401 REFRESH_MISSING` without issuing an access token; the client shows the signed-out state and does not expose private reports.

**Evidence**

- `server/tests/sessionSecurity.test.js`: Origin/Referer/X-CSRF enforcement, cookie attributes in development/production/`strict`/`none`, startup rejection of `COOKIE_SECURE=false` with production or `none`, invalid `SameSite`, and blocked-cookie `REFRESH_MISSING` behavior.
- `server/tests/configHardening.test.js`: runtime configuration and origin validation.
- Real-browser run: the complete same-site auth flow passed in Chrome started with `--test-third-party-cookie-phaseout`; after clearing browser cookies, reload produced `401 REFRESH_MISSING`, showed the signed-out UI and did not display the private report.

### Logout semantics

- `logoutUser` in `client/src/store/slices/authSlice.js` clears the in-memory access token, Redux auth state, all user-specific slices (tree, summary, search, experts, skills, explore), the last report ID, cached guest report tokens from `sessionStorage` and any `pf_token`, synchronously before awaiting server logout.
- An explicit logout writes a persistent `pf_logout_pending` marker before the network request. If revocation fails (for example offline), the marker remains, `restoreSession` refuses to recreate the session from the still-present HttpOnly refresh cookie (`LOGOUT_PENDING`), and the UI remains signed out without an error prompt. The auth state distinguishes `logoutState: "local"` + `logoutPending: true` from `logoutState: "confirmed"` + `logoutPending: false` after a successful `204`.
- Revocation retries on the browser `online` event and on `AuthBootstrap` startup, with a single in-flight request guard to avoid races between tabs/retries. The marker is cleared only after a confirmed server `204` or a new successful login/registration.
- `client/src/api/axios.js` tracks an auth epoch so an in-flight refresh completing after explicit logout or a newer login is ignored (`SESSION_SUPERSEDED`) and cannot restore the old session.

**Evidence**

- `client/tests/sessionInterceptor.test.mjs`: immediate local cleanup, offline logout failure/retry, restore blocked while pending, reconnect-triggered retry, confirmed vs local state, in-flight refresh/logout race, out-of-order refresh/newer login race, and login clearing a pending marker.
- `client/tests/authSlice.test.mjs`: local vs confirmed reducer states, pending-logout restore block, login reset, stale restore protections.
- Real-browser run: sign out cleared the pending marker, report ID, session storage and refresh cookie; `POST /auth/logout` returned 204; the old access token returned `401 SESSION_REVOKED`; reload stayed signed out.

## Phase 5B.2 Data Privacy and AI Abuse Prevention

- **Baseline:** `f069fa3cdc1239eb2c7bd7454ca6ccac337efcae`
- **Status:** implemented, tested and documented on `pathfinder-v2`; uncommitted, awaiting approval. No push, deployment or Phase 5C work.
- **Environment:** local test suite with `MongoMemoryServer` per test file and the AI provider boundary stubbed; no production database or provider account was used.

### Findings addressed

| Finding | Status after Phase 5B.2 |
| --- | --- |
| H1 (High) no retention, deletion or account-close process | **Resolved in-app.** Owners and valid guest capabilities can delete reports; account deletion requires password re-authentication and explicit confirmation, revokes sessions and erases personal records; expired guest reports are physically purgeable by an explicit command. Backup/provider-log retention and consent remain operational follow-ups. |
| M2 (Medium) prompt injection through stored AI text | **Mitigated.** System instructions and untrusted content are separated for both providers; untrusted fields are bounded JSON user data. Residual: model prose can never be proven injection-free. |
| M3 (Medium) unbounded DB growth and per-process AI limits | **Partially mitigated.** Database-backed per-identity and global provider-call quotas are shared across processes; guest retention purges expired reports. Generated shared career `Node` records still have no retention policy. |
| M5 (Medium) minors and AI-provider data handling lack user-facing privacy controls | **Partially addressed.** `/privacy`, notices near AI input/registration, deletion controls and AI-provider disclosure exist. Age assurance/parental consent and formal legal review remain open. |

### Report and account deletion

- `DELETE /api/summary/:id` uses `optionalAuth`. A signed-in owner may delete an owned report; a guest must present a valid, unexpired `X-Report-Token`. Missing, expired, already-deleted or unauthorized reports return the same `404 SUMMARY_NOT_FOUND` (no ownership oracle). Invalid IDs return `400 INVALID_OBJECT_ID`, unexpected DELETE body fields return `400`, and success returns `204`. CORS allows `DELETE`. Translations are embedded in the summary document and are deleted with it. Shared career-map nodes are never touched.
- `DELETE /api/auth/account` requires a session and `{ "password": "...", "confirm": "DELETE" }`. Wrong passwords return `403 INVALID_CREDENTIALS` (not 401, so the client refresh interceptor does not treat re-authentication failure as an expired token); a missing/wrong confirmation returns `400 CONFIRMATION_REQUIRED`; unexpected fields return `400`. On success the server deletes all `Session` records, owned `Summary` reports (with embedded translations), owned `Expert` mentor profiles, that account's `AiUsage` counters (`_id` matching `:user:<id>$`), and the `User`, clears the refresh cookie and returns `204`. Legacy `Expert` records with `userId: null` and all `Node` records are preserved because they contain no personal account data.
- Client: `deleteSummary` in `client/src/store/slices/summarySlice.js` sends the guest capability header only when a guest token is known, then clears summary state, `pf_last_summary_id` and `pf_report_token:<id>`. The report page shows the delete action only for an authenticated owner or a guest with a capability, asks for confirmation in a dialog and navigates away on success. `deleteAccount` in `authSlice.js` sends the password/confirmation and, on success, runs the existing local logout cleanup (all user-specific Redux slices, in-memory token, `pf_token`, last report ID and cached guest report tokens). Failed re-authentication or confirmation keeps the session and cache intact.

### Guest report retention

- `GUEST_REPORT_TTL_DAYS` (default 30) sets `guestTokenExpiresAt`; expired capabilities are rejected before any AI call. Authenticated reports are retained until the owner deletes the report or account.
- `server/services/retention.js` exposes `purgeExpiredGuestReports({ now, dryRun })`. It matches only `userId: null` reports whose `guestTokenExpiresAt` has passed, or legacy guest reports without an expiry timestamp older than `GUEST_REPORT_TTL_DAYS` based on `createdAt`. The explicit command is:
  - `npm run purge-expired --prefix server -- --dry-run`
  - `npm run purge-expired --prefix server`
- Physical deletion removes the report and its embedded translations in one `deleteMany`. Nothing runs automatically at startup. No destructive migration or TTL index was applied to existing report data; the new `{ userId: 1, guestTokenExpiresAt: 1 }` index is non-TTL and only supports the purge.
- `AiUsage` counters are bounded by a TTL index on `expiresAt` (about one extra window). Session expiry keeps the existing TTL policy, and the AI generation cache keeps its existing bounded 5-minute/128-entry policy.

### Privacy notice

- `/privacy` (`client/src/pages/Privacy.jsx`, content in `client/src/utils/privacyContent.js`) is reachable from the navbar, footer, home page, registration, report actions and AI notices. It covers: data collected and purpose (account, reports/translations, guest capability hash/expiry, search and AI inputs, mentor profiles, sanitized logs); AI-provider processing (Groq/Gemini, server-only credentials, cache); storage and retention; essential cookies/browser storage (`pf_refresh`, in-memory access token, last report ID, guest token in `sessionStorage`); report/account deletion; younger-user precautions; and the status of the notice.
- It discourages addresses, phone numbers, passwords, school/government IDs, financial or health details and other sensitive data, and states that AI output is unverified. It does not claim legal compliance or guaranteed accuracy, and it documents that consent wording, age-assurance decisions and legal review for wider public use remain open.
- Concise `AiPrivacyNote` notices appear near AI inputs (search dropdown, skill discovery, starting-point discovery, path panel, node details, report page), and a registration notice links to the privacy page. No advertising, tracking or analytics was added.

### Prompt injection resistance

- `generateStructured` now accepts separate `system` and `user` content. The system message holds only task rules and injection-resistance instructions; stored labels, descriptions, tags and user search text are serialized as bounded JSON in the user message and explicitly treated as data, never instructions. Groq sends separate `system`/`user` messages; Gemini uses `config.systemInstruction` with the user content in `contents`.
- Input lengths stay bounded, request validation rejects unexpected fields, and strict JSON schemas plus the existing output validators are unchanged. Tests feed malicious stored text and search terms into summary, translation and skill-discovery prompts and assert the text never appears in the system instruction while normal output validation still applies. Provider credentials and private report data are never included in prompts or errors.

### AI usage quotas and database growth

- `server/models/AiUsage.js` stores one fixed-window counter per scope and window: `ai:<windowStartMs>:user:<id>`, `ai:<windowStartMs>:guest:<sha256(ip)>` and `ai:<windowStartMs>:global`. No raw IP is persisted.
- `server/services/aiQuota.js` atomically increments with `findOneAndUpdate` (`returnDocument: 'after'`, upsert, duplicate-key retry) and rolls back over-limit reservations. An identity and the global counter are both reserved before provider work, so concurrent requests cannot all pass a shared limit.
- Defaults in production/development: `AI_QUOTA_USER_LIMIT=50`, `AI_QUOTA_GUEST_LIMIT=15`, `AI_QUOTA_GLOBAL_LIMIT=500`, `AI_QUOTA_WINDOW_HOURS=24`. `NODE_ENV=test` uses deliberately huge defaults only when no explicit value is passed, so unrelated suites sharing one loopback IP stay deterministic; quota tests pass explicit values. Invalid values fail startup via `server/config/runtime.js`.
- The existing short-window `AI_RATE_LIMIT` (10/minute per IP, per process) remains. Cache hits and shared in-flight requests run `beforeWork` only after a cache miss, so they do not consume provider-call quota. Exhaustion returns a sanitized `429 AI_QUOTA_EXCEEDED` with no prompt, credential or report data; the client maps it to distinct "AI usage limit reached" copy.
- Existing generation bounds remain: at most 5 validated suggestions per expansion, 6-node path cap, 1-32 node summary path, 1-8 skill IDs, and bounded search/input lengths.

### Configuration

| Variable | Default (dev/prod) | Purpose |
| --- | --- | --- |
| `AI_QUOTA_USER_LIMIT` | 50 | Provider calls per authenticated account per window |
| `AI_QUOTA_GUEST_LIMIT` | 15 | Provider calls per guest IP hash per window |
| `AI_QUOTA_GLOBAL_LIMIT` | 500 | Provider calls across the whole service per window |
| `AI_QUOTA_WINDOW_HOURS` | 24 | Fixed quota window length |
| `GUEST_REPORT_TTL_DAYS` | 30 | Guest report capability and retention period |
| `AI_RATE_LIMIT` | 10/minute | Existing short-window per-IP limit (per process) |

Keep development values low enough to notice exhaustion and size production values to the provider plan (the Groq free tier is 100 requests/day for the referenced model). The shared database quota is the cross-replica limit; the minute-level limits are still per process.

### Indexes and migration requirements

Production must create, in a maintenance window, the existing indexes plus:

```javascript
db.summaries.createIndex({ userId: 1, guestTokenExpiresAt: 1 })
db.aiusages.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
```

The summaries index is intentionally not TTL so expired guest reports stay available for the explicit purge rather than automatic deletion. The `aiusages` TTL removes expired counters. No migration was run, no existing data was rewritten and no production data was modified. Development/test databases create schema indexes automatically.

### Unresolved privacy considerations and remaining risks

- Age assurance, parental consent and the consent flow for minors are not implemented; the privacy page states the current precautions and open review.
- The privacy notice and consent wording need legal review before wider public use. The app makes no compliance claim.
- Database backups, provider-side logs/retention and hosting logs are outside the in-app deletion path and follow their own schedules; operators must document and bound them.
- Guest reports rely on possession of the capability link: anyone with the link can read or delete the report until it expires.
- Shared AI-generated career `Node` records are not personal account data, so deletion leaves them; they also still lack a retention policy (M3 residual).
- The short-window IP rate limits are per process; only the longer-window quotas are shared through MongoDB. Multiple replicas can still multiply minute-level bursts up to the DB quota.
- There is no data-export route, and no email verification or password reset (L3); registration still reveals `EMAIL_TAKEN` (L5 residual).
- Prompt-injection resistance reduces risk but cannot guarantee that all model output is safe or accurate; output remains validated and unverified.
- No scheduled purge job is deployed; an operator must schedule `npm run purge-expired`.

### Phase 5B.2 verification

| Check | Result |
| --- | --- |
| Server tests (`npm test --prefix server`) | **102/102 passed** |
| Client tests (`npm test --prefix client`) | **99/99 passed** |
| Client lint (`npm run lint --prefix client`) | Passed |
| Production build (`npm run build --prefix client`) | Passed |
| `npm audit` | root 0, client 0, server 2 moderate dev-only (nodemon/minimatch); `--omit=dev` 0 |
| `git diff --check` | Clean (exit 0; only line-ending notices) |

New server coverage (`phase5b2DataPrivacy.test.js`, `phase5b2Quota.test.js`): owner/guest/unauthorized/expired report deletion and CORS DELETE; account deletion re-authentication, confirmation, session revocation and preservation of mentor/node records; isolated guest purge dry-run and physical deletion; prompt-injection separation and bounded untrusted text; atomic concurrent per-identity/global reservations; sanitized 429 across all generators without data growth; cache hits/shared in-flight requests consuming no quota; per-user limits and guest separation. Two existing prompt/provider tests were deliberately updated for the system/user split.

New client coverage (`phase5b2Privacy.test.mjs`): privacy notice content, quota error copy, guest and owner report deletion, failed deletion state preservation, account deletion cleanup and failed re-authentication. The client suite grew from 92 to 99 tests.

No production data was accessed or changed. Nothing was committed, pushed or deployed, and Phase 5C was not started.

## Remaining findings

### H1 (High) No retention, deletion or account-close process

> **Phase 5B.2 status:** resolved in-app by report/account deletion and the explicit guest retention purge (see the Phase 5B.2 section above). Backup/provider-log retention and consent remain follow-ups.

**Affected assets:** `users`, `summaries`, `nodes`, `experts`; `server/models/User.js`, `server/models/Summary.js`, `server/models/Node.js`, `server/routes/auth.js`, `server/routes/summary.js`.

**Reproduction:** create an account and reports; search the API for delete routes. No user, report, translation or generated-node deletion route and no scheduled retention purge exists. Records remain until manual database intervention.

**Impact:** registered users and guests can leave personal data (email, career path, reports) stored indefinitely. This is a privacy/compliance risk, especially for minors.

**Recommended remediation:** add user-initiated report/account deletion, a scheduled retention purge, and a documented deletion/backup policy. This blocks public deployment involving minors until mitigated or formally accepted.

### M2 (Medium) Prompt injection through stored AI-generated node text

> **Phase 5B.2 status:** mitigated by system/user separation, bounded untrusted JSON data and retained strict validation; residual model-injection risk remains.

**Affected files:** `server/utils/ai.js`, `server/utils/aiOutput.js`, `server/routes/search.js`, `nodes.js`, `summary.js`, `skills.js`.

Stored AI-generated labels/descriptions are interpolated into later AI prompts without a clear instruction hierarchy. Structured-output validation bounds shape, categories and lengths but not misleading prose. No code execution or secret access results. Delimit untrusted fields, state that they are data and never instructions, keep strict output validation, and consider marking generated text as untrusted in later prompts.

### M3 (Medium) Unbounded database growth and per-process AI limits

> **Phase 5B.2 status:** partially mitigated by MongoDB-backed per-identity/global quotas and guest report purge; shared generated `Node` records still lack retention.

**Affected files:** `server/routes/search.js`, `nodes.js`, `summary.js`, `server/middleware/rateLimits.js`, `server/utils/generationCache.js`.

Repeated explicit AI generation and summary creation can grow the database; rate limits are per IP and per process with a 5-minute generation cache. Guest-report expiry helps guest records but there is no retention purge for generated nodes or owned summaries. Add longer-window/per-account quotas, retention for unreviewed generated nodes and a shared rate-limit store for multiple replicas.

### M5 (Medium) Minors and AI-provider data handling lack user-facing privacy controls

> **Phase 5B.2 status:** partially addressed by the privacy page/notices, deletion controls and provider disclosure; age assurance/parental consent and legal review remain open.

**Affected files:** `server/routes/auth.js`, `server/routes/search.js`, `summary.js`, `skills.js`, `client/src/pages/Signup.jsx`, `client/src/pages/Summary.jsx`.

Registration collects only name, email and password (good minimization), but there is no age/parental-consent gate, privacy notice or AI-provider disclosure. Add a concise privacy notice, age/consent path if targeting minors, a warning not to enter sensitive personal details, and align with the H1 retention/deletion policy.

### L2 (Low, open) Development-only npm advisories

`npm audit` reports 2 moderate advisories in `server` dev dependencies (`nodemon@3.1.14` via `minimatch`); `npm audit --omit=dev` reports 0. Do not run `npm audit fix --force`; wait for a compatible nodemon update.

### L3 (Low, open) No email verification or password reset

Accounts can be registered with an unverified email and forgotten passwords cannot be recovered. Add email verification and a single-use, expiring password-reset flow.

### L5 residual (Low) Registration account-existence signal

Login timing is equalized with a dummy bcrypt comparison; registration still returns `409 EMAIL_TAKEN`. Consider a generic registration response if account enumeration becomes a concern.

## Client test count explanation

At `HEAD` (`b5f120e`) the client suite reported **84** tests. During the Phase 5B rewrite the interim count was **82**: the old `localStorage`/`pf_token` tests were replaced by cookie/in-memory session tests, and several restore/refresh cases were consolidated or renamed (for example, separate stale-restore and stale-tokenless-restore tests became combined current-session protections; the old restore-network/401 tests were merged into the cookie-based restoration test). No behavior was dropped: every removed case has equivalent or stronger assertions, and Phase 5B.1 added focused logout, pending-retry, refresh-race and session-rotation coverage. The final client suite is **92/92 passing** (`authSlice.test.mjs` 11, `sessionInterceptor.test.mjs` 16, plus the other 18 test files).

## Areas reviewed with no findings

### Authentication and authorization

- HS256 is pinned when signing and verifying; `typ`, `sub`, `sid` and session state are validated on every protected request.
- Passwords use bcrypt cost 12, a 72-byte maximum, minimum length and letter/number checks; `password` is not selected by default.
- Role changes are read from the current database user, so tokens cannot grant stale elevated roles.
- Owned reports require their owner for retrieval and translation; guest reports require an unexpired, hashed capability token matching `X-Report-Token`. Cache hits are only served after the access check.
- Mentor uploads require approved expert status, and public mentor responses omit account ID/email.
- Logout clears report, skill, discovery, search, tree, guest capability and local session state and revokes the server session; pending logout blocks automatic restoration until server revocation is confirmed or the user signs in again.

### API security

- ObjectIds, query parameters, pagination, language, category and interest values are validated and bounded.
- Search terms are regex-escaped; no user object reaches a Mongo query.
- No `dangerouslySetInnerHTML` or raw HTML rendering exists; React escapes stored text and AI output is plain-text normalized.
- CORS is origin-restricted, Helmet headers (including `Referrer-Policy: strict-origin-when-cross-origin`) are present, JSON bodies are limited to 16 kB and error responses are sanitized.
- Controlled prior probes returned: allowed CORS 204; disallowed origin 403; invalid ID 400; malformed JSON 400; oversized body 413; NoSQL-shaped query 400; tampered token 401; unexpected field 400. Phase 5B.1 tests additionally cover Origin/Referer/X-CSRF failures and cookie configuration validation.

### AI security

- Structured output is validated before storage; translation is rebuilt server-side from the original structure.
- AI attribution uses explicit `origin` values.
- Generation cache keys include query/path/skill content and concurrent work is deduplicated.
- Provider credentials stay server-side and `.env` is ignored.
- Long-form calls have operation-specific timeouts inside the 30-second request deadline.
- AI logs contain only metadata, never prompts, responses, guest tokens, credentials or raw provider bodies. The only server runtime logs found are sanitized AI failure metadata, startup/shape warnings and generic operator messages.

### Guest-token privacy checklist

| Surface | Result |
| --- | --- |
| Database | Only SHA-256 `guestTokenHash`; plaintext never stored |
| API response | Token returned once at guest creation; never echoed on retrieval/translation |
| Response/request logs | No token in `console.warn` output or sanitized AI logs |
| URL | Token in `#report=` fragment only; query string has no token |
| Browser storage | `sessionStorage` for reload recovery; not `localStorage` |
| Request placement | `X-Report-Token` header only; never request URL or Referer |
| Referrer policy | `strict-origin-when-cross-origin` on the frontend document and API responses |
| Analytics/external requests | None in source; real-browser run recorded zero external requests |
| Logout | Cached `pf_report_token:*` entries removed from `sessionStorage` |

### Dependencies and secrets

| Workspace | `npm audit` | `npm audit --omit=dev` |
| --- | --- | --- |
| root | 0 | 0 |
| client | 0 | 0 |
| server | 2 moderate (dev-only nodemon/minimatch) | 0 |

Secret scan rules covered credential-bearing Mongo URIs, AWS access keys, Google/Groq/OpenAI keys, private keys, provider environment assignments and long bearer tokens. Tracked files and commit history produced no real secret matches. `server/.env` is ignored by `server/.gitignore`; no `.env` file is tracked and `.env.example` contains placeholders only.

### Data privacy

- Users store only name, email, password hash, role and mentor status.
- Mentor API responses expose public profile fields only.
- Report responses exclude owner IDs and raw node-path internals; path labels/categories are included only for authorized or capability access.
- The only browser-stored credentials/capabilities are the HttpOnly refresh cookie (not readable by JavaScript), in-memory access token, and the guest capability in `sessionStorage`/URL fragment until logout or tab close.
- No accidental private-report content was found in logs or error responses.

## Real-browser verification

Method: headless Google Chrome 159 (`--test-third-party-cookie-phaseout`) driven over CDP against the real Vite dev server and the actual Express app using a temporary `MongoMemoryServer`; only AI generation was replaced with deterministic mocked output so no provider credentials were used.

Result: **23/23 assertions passed.**

1. Registered `First User` through the real `/signup` form; observed `201`, no password/hash in the response, no `pf_token` in storage, no readable refresh cookie, and a working `/api/auth/me`.
2. Created an owned report with the browser session; MongoDB confirmed ownership by the first user.
3. Full page navigation/refresh to `/summary/:id` restored the session through `POST /api/auth/refresh` (`200`) and retrieved the owned report (`GET /api/summary/:id` `200`, Bearer token present, no guest token).
4. Clicked Hindi: translation request generated and displayed Hindi text; refreshed the page and clicked Hindi again: cached translation displayed with no additional `/translate` request.
5. Signed out: local state, pending marker, last report ID, session storage and refresh cookie cleared; logout returned `204`; old access token returned `401 SESSION_REVOKED`; reload stayed signed out.
6. Registered and signed in as `Second User`; visiting `/summary/:id` returned `404` and did not render report content; direct GET and translate calls with the second token returned `404`.
7. Cleared all browser cookies (simulating a blocked/missing refresh cookie) and reloaded: refresh returned `401 REFRESH_MISSING`, UI showed signed out and no private report.
8. Created a guest report: token stayed in the URL fragment and `sessionStorage`, traveled only in `X-Report-Token`, never appeared in request URLs/other headers/localStorage, referrer policy was `strict-origin-when-cross-origin`, and no external/analytics requests were recorded.
9. The full same-site auth flow passed while Chrome's third-party-cookie phaseout flag was enabled, confirming the preferred same-site deployment does not depend on third-party cookies.

A bug found during this browser run was fixed: `Summary.jsx` previously fetched a report by ID before startup auth restoration finished, causing a refreshed owned-report URL to be requested as an anonymous guest and return 404. It now waits for `auth.initialized` and shows the loading state during restoration.

## Verification results

| Check | Result |
| --- | --- |
| Server tests (`npm test --prefix server`) | **92/92 passed** |
| Client tests (`npm test --prefix client`) | **92/92 passed** |
| Client lint (`npm run lint --prefix client`) | Passed |
| Production build (`npm run build --prefix client`) | Passed |
| `git diff --check` | Clean (exit 0; only LF/CRLF notices) |
| Real-browser authenticated flow | **23/23 assertions passed** (Chrome 159 headless, third-party-cookie phaseout enabled) |

No production data was accessed or changed. No push, deployment or Phase 5B.2 work was performed.

## Deployment recommendation

- H1 still needs a retention/deletion/account-close policy and implementation (or explicit risk acceptance) before a public deployment involving minors.
- Preferred deployment: serve the frontend and `/api` on the same site so the default `SameSite=Lax` HttpOnly refresh cookie remains first-party. Do not set `COOKIE_SAME_SITE=none` unless cross-site deployment is required, and then use HTTPS because `Secure` is forced. Never set `COOKIE_SECURE=false` in production or with `none`.
- Before deployment, apply the production indexes from the README, including the `sessions` collection indexes and `{ expiresAt: 1 }` TTL index (`expireAfterSeconds: 0`). Expiry is still enforced by server queries even if TTL cleanup is delayed.
- Existing users must sign in again after deployment because legacy stateless JWTs are rejected; their accounts and saved reports remain intact. Legacy guest reports without a stored capability hash are no longer accessible and must be migrated or regenerated.
- M2, M3, M5 and L2/L3 remain recommended follow-ups before or shortly after launch.
