# CareerPath – Career Counselling Application

CareerPath is a modern, full-stack career guidance application. It features an interactive career tree that maps out educational pathways from 10th Class to specific job roles and skills, and personalized career roadmap generation. Mentorship features are available only when explicitly enabled by configuration.

## Tech Stack
* **Frontend**: React, Vite, Redux Toolkit, React Router, Tailwind CSS v4.
* **Backend**: Node.js, Express.js, Mongoose.
* **Database**: MongoDB (explicit development database; isolated temporary instances for tests).

---

## Prerequisites to Run on Any PC

For local development, install:

1. **Node.js**: Node 22.12+ (22 or 24 LTS recommended), including npm.
2. **Git** (Optional): To clone the repository, or you can simply transfer the project folder via a ZIP file or USB drive.

3. **Development MongoDB**: install MongoDB Community locally and start its service,
or use a separate database named `pathfinder_dev` in your existing Atlas cluster
(a separate cluster is also supported). Keep the production database name and
`MONGO_URI` unchanged. There is no automatic database fallback at startup.

---

## Setup Instructions

Once you have copied the `Minor-project` folder to a new PC, follow these steps:

### 1. Open the Project in a Terminal
Open your terminal (Command Prompt, PowerShell, or VS Code terminal) and navigate to the root folder of the project (where this `package.json` and `README.md` are located).

### 2. Install Dependencies
Run the following command in the root folder to install all required packages for both the client and the server:
```bash
npm ci
npm ci --prefix server
npm ci --prefix client
```
*(Wait for this process to finish. It will download the packages into `node_modules` folders).*

### 3. Configure the Development Database

Use `server/.env.example` as a reference. If `server/.env` already exists, **do not
overwrite it or its credentials**. Add `DEV_MONGO_URI` and set local
`NODE_ENV=development`. For local MongoDB:

```env
NODE_ENV=development
DEV_MONGO_URI=mongodb://127.0.0.1:27017/pathfinder_dev
```

For a fresh checkout, create `server/.env` using the example, replace placeholders
with development values, and leave `MONGO_URI` unset. For an existing Atlas
configuration, derive `DEV_MONGO_URI` privately from the same connection settings,
changing only the database path to `/pathfinder_dev` and preserving query options.
Do not paste connection credentials into issues or chat.
Configure the AI provider explicitly with `AI_PROVIDER=gemini` (the default
when unset) or `AI_PROVIDER=groq`, and keep the matching key only in the
ignored `server/.env`. Only the configured provider is called; there is no
automatic fallback to another provider. With no key or a key rejected by the
provider, stored search matches and static/fallback summaries keep working;
explicit AI generation reports a sanitized unavailable error. The existing key
is never replaced or rotated automatically. If the configured key returns
HTTP 401/403 or the account requires billing, create or fix a private
development key yourself and update only your local ignored `server/.env`;
never paste credentials into issues or chat. `GROQ_MODEL` defaults to
`openai/gpt-oss-120b`; `GEMINI_MODEL` defaults to `gemini-flash-latest`.
Restart the server after changing the provider or keys.
Set `JWT_SECRET` to a unique value of at least 32 varied characters. Startup
rejects missing, weak or documented example secrets, and it refuses a production
`MONGO_URI` without an explicit database name. `CLIENT_URL` is required in production.

`client/.env` is optional: `/api` uses the Vite proxy to port 5000.
See `client/.env.example`.

Optionally add development fixtures (additive, never destructive):

```sh
npm run seed
```

### 4. Start the Application
Once the installation is complete, you can start the entire application (frontend + backend) with a single command:
```bash
npm run dev
```

### What happens when you run `npm run dev`?
1. The backend server starts on `http://localhost:5000`.
2. The Vite frontend development server starts on `http://localhost:5173`.
3. `npm run dev` forces development mode even if the shell specifies production.
The server connects only to `DEV_MONGO_URI` in development mode. Missing
configuration prevents startup; `MONGO_URI` is never a development fallback.
Startup never seeds the database. If you change the API port, update the Vite proxy.

### 5. Open the App
Open your web browser and go to:
**http://localhost:5173**

---

## Operational endpoints / commands

- `GET /api/health` - process liveness (no DB).
- `GET /api/ready` - readiness (DB connectivity, required indexes, transaction readiness in production); returns 503 when not ready.
- `npm run db:init --prefix server -- --dry-run|--apply` - explicit index/transaction verification/creation (idempotent, no drops).
- `npm run db:bootstrap --prefix server -- --dry-run|--confirm --database-name <name>` - production-safe career-node bootstrap (no users/mentor accounts).
- `npm run purge-expired --prefix server -- --dry-run` - expired guest report cleanup.
- `npm run reconcile-account-deletions --prefix server -- --dry-run` - orphaned-account-summary reconciliation.

## Folder Structure
* `/client` - The Vite + React frontend code.
* `/server` - The Express.js backend API and database schemas.
* `/server/seed.js` - Development-only additive seed (refuses production).
* `/deploy` - Example Caddy/nginx/systemd deployment templates (no live infra).

## Environment Variables (.env)
Server variables are documented in `server/.env.example`:

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | development (default), test, or production |
| `DEV_MONGO_URI` | Required development database; explicit database name |
| `MONGO_URI` | Existing production URI; used only in production mode |
| `PORT` | API port; default 5000 |
| `JWT_SECRET` | Authentication signing secret; required, unique, at least 32 varied characters |
| `AI_PROVIDER` | `gemini` (default when unset) or `groq`; only the configured provider is called |
| `GEMINI_API_KEY` | Server-only Gemini key; required when `AI_PROVIDER=gemini`; never a Vite variable |
| `GEMINI_MODEL` | Optional Gemini model name; default `gemini-flash-latest` |
| `GROQ_API_KEY` | Server-only Groq key; required when `AI_PROVIDER=groq`; never a Vite variable |
| `GROQ_MODEL` | Optional Groq model name; default `openai/gpt-oss-120b` |
| `CLIENT_URL` | Allowed frontend origin (without a path); required in production |
| `COOKIE_SAME_SITE` | `lax` (default in every environment; preferred same-site deployment), `strict`, or `none` (explicit cross-site opt-in, requires Secure) |
| `COOKIE_SECURE` | Optional `true`/`false`; production and `COOKIE_SAME_SITE=none` always force `true`, and `false` is rejected with them |
| `REFRESH_TOKEN_TTL_DAYS` | Sliding refresh-session lifetime; default 30 |
| `SESSION_ABSOLUTE_TTL_DAYS` | Absolute session lifetime cap; default 90 |
| `GUEST_REPORT_TTL_DAYS` | Guest report capability expiry; default 30 |
| `AI_QUOTA_USER_LIMIT` | Provider-call quota per signed-in account per window; default 50 |
| `AI_QUOTA_GUEST_LIMIT` | Provider-call quota per guest IP hash per window; default 15 |
| `AI_QUOTA_GLOBAL_LIMIT` | Provider-call quota across all users and guests per window; default 500 |
| `AI_QUOTA_WINDOW_HOURS` | Fixed quota window length in hours; default 24 |
| `ENABLE_MENTORSHIP` | Server mentorship feature flag (`true` to enable); default `false` |

`NODE_ENV=test` uses much higher quota defaults only so unrelated test suites
sharing one loopback IP stay deterministic; quota tests pass explicit values.
Production and development always use the defaults above unless overridden.

Client `VITE_API_URL` must include `/api` and is baked into the build;
default `/api`, separate-host example `https://<api-host>/api`. Client
`VITE_ENABLE_MENTORSHIP` defaults to `false`; set `true` to show mentorship UI.
Both client and server mentorship flags must be explicitly enabled to restore
mentorship.

### AI provider configuration

- `AI_PROVIDER` selects exactly one provider (`gemini` or `groq`). Unset or
  empty defaults to `gemini` for backward compatibility. An unsupported value
  returns the sanitized `AI_UNAVAILABLE` error; a missing key for the selected
  provider returns `AI_AUTH_FAILED`. There is no automatic cross-provider
  fallback, and credentials remain server-side only (never `VITE_*`).
- Gemini continues to use the existing `@google/genai` integration with JSON
  response schemas. Groq uses native `fetch` (no added dependency) against
  `https://api.groq.com/openai/v1/chat/completions` with
  `Authorization: Bearer <GROQ_API_KEY>` and strict Structured Outputs
  (`response_format: { type: "json_schema", json_schema: { name, strict: true, schema } }`).
  Strict schemas require every property in `required` and
  `additionalProperties: false` on every object; node lists are wrapped in
  `{ "nodes": [...] }` for Groq and unwrapped by the adapter.
- Prompts, shared output validation, label normalization/deduplication,
  generation caching, AI rate limits and the 10-second per-attempt /
  30-second overall timeout with bounded `429`/`503` retries are reused for
  both providers. Provider responses are never returned or logged raw.
- **Free-tier limitations:** Official Groq documentation lists free-plan limits
  for `openai/gpt-oss-120b` of 10 requests/minute, 100 requests/day,
  8K tokens/minute and 200K tokens/day (limits and paid Developer-tier pricing
  can change; check the Groq console). The app's `AI_RATE_LIMIT` (10/minute per
  IP by default) is additional to provider-side limits. Live verification on
  the configured development account/model succeeded without a billing
  restriction; the exact account plan was not inspected. If the account
  requires billing or paid usage, stop and do not add a paid provider.
- **Live verification (2026-12-22, development database only):** Groq model
  listing returned HTTP 200 in ~525 ms and listed `openai/gpt-oss-120b`.
  Stored-only search returned 2 matches in 154 ms with zero AI calls. Explicit
  `POST /api/search/generate` for "Bachelor of Design in Sustainable Fashion"
  returned 5 validated, deduplicated, persisted nodes in 2049 ms. Explicit
  branch generation for "Sustainable Fashion Design" returned 4 persisted
  children in 1632 ms. `POST /api/summary` returned AI-generated guidance
  (no fallback) in 2172 ms for an uncached path; a repeat request for the same
  path returned from the 5-minute cache in 126 ms. Live generated nodes were
  marked `origin: "search"` / `"expansion"`, linked to their parent, restored
  via a shared path, shown in the graph and summary, and attributed as
  AI-suggested/AI-generated guidance. Full details and screenshots are in
  `docs/PHASE_4D_AI_VERIFICATION.md` and `docs/screenshots/phase-4d/`.
- **Remaining issues:** Live Gemini generation remains blocked by the
  configured project's HTTP 403 free-tier/billing restriction; Gemini stays
  configurable but was verified only with mocks. Groq free-tier quotas are
  shared with any other use of the same API key, and app rate limits are per
  server process. Summary guidance is normalized to plain text before caching
  and storage (common Markdown markers and HTML tags are stripped; raw HTML is
  never rendered), and legacy cached summaries are re-normalized on cache hits.
  Deployment follow-ups (production indexes, shared rate limiting, graceful
  shutdown/readiness, SPA fallback/CSP) remain unchanged.

### Database safety and future deployment

- Existing production credentials and hosting settings are unchanged.
- Before any future deployment, confirm the host explicitly sets
  `NODE_ENV=production`. Otherwise the new fail-closed configuration requires
  `DEV_MONGO_URI`. Hosting settings have not been verified locally.
- Production requires `MONGO_URI` to contain an explicit database name; a URI
  without one is rejected at startup. Development rejects the same configured
  host/database as `MONGO_URI`, ignoring credentials and query options. DNS
  aliases cannot be exhaustively detected; database-scoped development
  credentials can provide stronger isolation.
  When sharing Atlas credentials, database selection is an application safeguard,
  not a database-level permission boundary.
- Tests accept only a temporary loopback URI supplied directly by the test harness,
  never `MONGO_URI` or `DEV_MONGO_URI`.
- Seeding is disabled in production, refuses already-connected Mongoose instances,
  and supports no destructive flags. Reruns add missing fixtures without changing
  existing records or IDs. Run one seed process at a time; concurrent seeding is
  not guaranteed duplicate-free.
- The frontend host needs SPA fallback routing for URLs such as `/tree`.

## Authentication and expert approval

- Access tokens are short-lived session-bound HS256 JWTs (15 minutes by default,
  `typ: "access"`, `sub`, unique `jti` and `sid`) held only in memory. Legacy
  stateless JWTs without `typ: "access"` and a valid `sid` are rejected with
  `TOKEN_INVALID`; there is no stateless fallback, so existing signed-in users
  must sign in again. Refresh tokens are random, rotated, hashed in MongoDB and
  delivered only in an HttpOnly `pf_refresh` cookie scoped to `/api/auth`.
- **Same-site deployment is preferred.** The refresh cookie uses `SameSite=Lax`
  by default in every environment, including production, and only needs the
  first-party cookie on the same site (for example the Vite proxy in development
  or frontend and `/api` behind one production origin/reverse proxy). A
  cross-site deployment is an explicit opt-in with `COOKIE_SAME_SITE=none`,
  which forces `Secure`; browsers with third-party cookies blocked may reject
  that refresh cookie, and the API fails closed (`REFRESH_MISSING`) without
  issuing an access token. `COOKIE_SECURE=false` is rejected in production and
  with `SameSite=None`.
- `POST /api/auth/refresh` and `POST /api/auth/logout` require an allowed
  `Origin` (or `Referer`) and `X-CSRF: 1`. Refresh rotates the token atomically;
  a concurrent or out-of-order request with the previous token inside the
  30-second grace window receives an access token without replacing the winning
  cookie, and a bounded SHA-256 history (10 hashes) allows delayed tabs without
  storing plaintext tokens. Reuse of a consumed token outside the grace window
  revokes the whole session family with `SESSION_REUSED`. Refresh tokens are
  never returned in JSON bodies.
- On startup the client calls `POST /api/auth/refresh` while showing a restoring
  state; `ProtectedRoute` does not redirect during that window. Logout clears
  the in-memory access token, Redux state, the last report ID and cached guest
  capability tokens synchronously, before awaiting server revocation. If the
  logout request fails (for example offline), a persistent pending-logout marker
  prevents automatic session restoration on reload, the state records a local
  logout distinct from a server-confirmed revocation, and revocation is retried
  when the browser comes back online. A confirmed `204` clears the marker and
  is reflected as `logoutState: "confirmed"`. Failed login/registration
  responses never clear a session, and 401s from outdated requests cannot
  invalidate a newer token. In-flight refresh responses are ignored after an
  explicit logout or a newer sign-in.
- Registration accepts `name`, `email`, `password` and optional
  `requestExpert: true`. Client-supplied `role` or `expertStatus` values are
  ignored. Emails are trimmed and lowercased. New passwords need at least 8
  characters, at most 72 bytes, and at least one letter and one number. Login
  does not apply composition rules, so existing accounts keep working.
- `User.expertStatus` is one of `none`, `pending`, `approved`, `rejected`.
  `role` becomes `expert` only after approval. When mentorship is enabled
  (`ENABLE_MENTORSHIP=true`), students can request mentor access with
  `POST /api/auth/request-expert` and only approved experts can call
  `POST /api/experts/upload`. When disabled (default), mentor endpoints return
  `404 MENTORSHIP_DISABLED`.
- Auth endpoints return `{ error, code }` for failures and never include password
  hashes. Distinct codes: `TOKEN_MISSING`, `TOKEN_EXPIRED`, `TOKEN_INVALID`,
  `SESSION_REVOKED`, `REFRESH_MISSING`, `REFRESH_INVALID`, `SESSION_REUSED`,
  `EMAIL_TAKEN`, `INVALID_CREDENTIALS`, `EXPERT_APPROVAL_REQUIRED`,
  `EXPERT_REQUEST_PENDING`, `EXPERT_ALREADY_APPROVED`.

### Expert approval in development

Mentorship is disabled by default. To use mentor flows in development, set
`ENABLE_MENTORSHIP=true` (server) and `VITE_ENABLE_MENTORSHIP=true` (client),
then restart both processes.

```sh
npm run approve-expert --prefix server -- --audit
npm run approve-expert --prefix server -- someone@example.com
npm run approve-expert --prefix server -- --reject someone@example.com
```

The tool refuses to run when `NODE_ENV=production` or when
`ENABLE_MENTORSHIP` is not `true`. There is no admin dashboard yet; that is
reserved for a later phase.

### Existing expert accounts (migration policy)

Accounts created before expert approval existed have `role: "expert"` and either
no `expertStatus` or `expertStatus: "none"`. They are **not** implicitly
approved: uploads require `expertStatus: "approved"`, while their existing
mentor records and public content remain visible and are never rewritten
automatically. They can request verification through the normal mentor request
flow (`POST /api/auth/request-expert`). `--audit` lists them as `legacy:`.
Approving, rejecting or backfilling those records is an explicit operator action
using the development tool above and is never performed automatically in
production.

### API validation and security

- `POST /api/summary` accepts `{ "nodeIds": [...] }`: 1–32 distinct, existing
  24-hex node IDs in parent-to-child order. Search can start a path at any node.
  Malformed or disconnected paths return 400; missing nodes return 404. The
  success response contains `pathLabel`, `essentialSkills`, `roadmap`,
  `careerSummary`, `estimatedTimeline`, `summaryId` and `contentVersion`. When
  AI is unavailable or its output is invalid, the response keeps this shape and
  adds a safe `fallback` error code while saving deterministic guidance.
- `POST /api/summary/:id/translate` with `{ "language": "hi" }` returns a Hindi
  version of the stored report. English remains the default. Translations are
  cached by report ID, content version and language; changing a report's content
  bumps its version and clears old translations. Guest reports remain
  capability-accessible, owned reports require their owner, and cache hits do
  not consume the AI quota.
- `GET /api/search?q=...` searches stored nodes only and never calls AI.
  `POST /api/search/generate` with `{ "q": "..." }` is the explicit generation
  action (two or more characters); it uses stored matches first, generates only
  when fewer than three stored matches exist, and validates/deduplicates output
  before saving. Search-generated roots are marked and excluded from
  `GET /api/nodes`, but remain available in search and selectable in the career
  tree.
- `GET /api/nodes/:id` returns stored children only. When there are none,
  `X-Can-Generate` reports whether AI expansion is allowed, and
  `POST /api/nodes/:id/generate` explicitly requests suggestions. Generation is
  terminal for `skill` nodes, follows the class → stream → subject → branch →
  job → skill progression, caps paths at 6 nodes, and stores at most 5 validated
  suggestions per expansion. Stored children are returned without calling AI.
- `POST /api/skills/matches` accepts 1–8 `skillIds` and returns careers linked by
  stored `parentId` relationships, separating direct stored links from
  label-based relevance and listing additional stored skills to explore.
  `POST /api/skills/discover` is the explicit AI action: it ranks stored jobs and
  may propose new unverified career titles, but never persists them or creates
  graph edges. Identical skill combinations share cached results, and guests can
  use both routes.
- Generated labels are normalized (Unicode NFKC, whitespace collapsed,
  case-insensitive key) and categories are trimmed/lowercased. A partial unique
  index on `{ parentId, generatedKey }` prevents duplicate siblings even under
  concurrent requests. Existing legacy siblings are reused unchanged; records
  are never backfilled, merged, rewritten or deleted automatically.
- A verified bearer token assigns a summary to its account. Omitting
  `Authorization` creates an anonymous summary with a one-time guest capability
  token: only its SHA-256 hash is stored, it expires after
  `GUEST_REPORT_TTL_DAYS`, and retrieval or translation requires
  `X-Report-Token`. A summary ObjectId alone is not a guest secret. Owned
  reports require their owner. Older guest reports without a token hash are no
  longer accessible by ID alone; operators must migrate or retire them.
  Older clients may still send `userId`, but it has no effect. On the client the
  guest capability is kept in the URL fragment (`#report=...`) and
  `sessionStorage` for reload recovery, never in the query string or server
  logs; the app sets `strict-origin-when-cross-origin` as its referrer policy,
  sends no analytics or third-party telemetry, and clears cached guest tokens
  on logout. Server logs contain only hashed tokens or sanitized metadata.
- Mentor uploads accept an 11-character YouTube video ID, a `youtu.be` link,
  or a YouTube watch, shorts or embed URL. The API constructs an HTTPS
  `www.youtube.com/embed/…` URL and discards other URL parameters. The directory
  normalizes old links on read. An unsupported link appears as “Video
  unavailable”; the card remains public and the stored record is unchanged.
- API writes accept JSON objects up to 16 KiB. Errors include `error` and
  `code`; parser and internal errors never include raw input or stack traces.
- `DELETE /api/summary/:id` deletes one saved report and its embedded
  translations. A signed-in owner may delete an owned report; a guest must send
  a valid, unexpired `X-Report-Token`. Missing, expired, already-deleted or
  unauthorized reports return `404 SUMMARY_NOT_FOUND`, invalid IDs return
  `400 INVALID_OBJECT_ID`, and unexpected body fields return `400`. Success is
  `204`; shared career-map nodes are never deleted.
- `DELETE /api/auth/account` with `{ "password": "...", "confirm": "DELETE" }`
  deletes a signed-in account after password re-authentication. It revokes all
  sessions, removes owned reports/translations, linked mentor profiles and that
  account's quota counters, clears the refresh cookie and returns `204`.
  Wrong passwords return `403 INVALID_CREDENTIALS` and missing confirmation
  returns `400 CONFIRMATION_REQUIRED`; shared nodes and legacy mentor profiles
  without a `userId` are preserved. The client clears all user-specific state
  and cached guest report capabilities after success.
- `/privacy` explains what is collected, AI-provider processing, storage,
  retention, essential cookies, deletion, younger-user precautions and open
  legal/consent review. Concise notices link to it near AI inputs, registration
  and saved reports.

| Per-client quota | Default | Scope |
| --- | --- | --- |
| `API_RATE_LIMIT` | 180/minute | All `/api` routes |
| `AUTH_RATE_LIMIT` | 40/15 minutes | Additional shared quota for `/api/auth` |
| `AI_RATE_LIMIT` | 10/minute | Additional shared quota for explicit AI generation (`POST /api/search/generate` when fewer than three stored matches, `POST /api/nodes/:id/generate` when expansion is allowed, `POST /api/summary`, and uncached `POST /api/summary/:id/translate`) |
| `AI_QUOTA_USER_LIMIT` | 50/24 hours | Authenticated account, across devices and server processes |
| `AI_QUOTA_GUEST_LIMIT` | 15/24 hours | Guest clients grouped by a one-way hash of the peer IP (no raw IP stored) |
| `AI_QUOTA_GLOBAL_LIMIT` | 500/24 hours | Every AI provider call on the service, all accounts and guests |

The short-window per-process limits above remain as a first line of defense.
The longer-window quotas are stored in the `aiusage` collection as one counter
per fixed window and scope (`ai:<windowStartMs>:user:<id>`,
`ai:<windowStartMs>:guest:<ipHash>`, `ai:<windowStartMs>:global`). A provider
call atomically reserves both its identity counter and the global counter before
work begins; over-limit reservations are rolled back and return sanitized
`429 AI_QUOTA_EXCEEDED`. Cache hits, shared in-flight work and requests rejected
before provider work do not consume quota. Counter documents expire about one
window after their window ends through a TTL index. Override quotas with
positive integers in the server environment; invalid values fail startup.
Clients receive `429` with `Retry-After` and JSON `retryAfter` seconds where
available. Reading stored children, `GET /api/search`, stored search results
with enough matches and cached summaries/translations use no provider quota.
The per-IP `API_RATE_LIMIT`/`AI_RATE_LIMIT` counters are per server process and
reset on restart; the database quotas are shared between replicas.

### Report retention and deletion

- Guest reports expire logically at `guestTokenExpiresAt` (default 30 days from
  `GUEST_REPORT_TTL_DAYS`) and are rejected before any AI call once expired.
  Signed-in reports are retained until the owner deletes the report or account.
- Expired guest reports and their embedded translations are physically removed
  by an explicit command, not by an automatic migration or summary TTL index:

```sh
npm run purge-expired --prefix server -- --dry-run
npm run purge-expired --prefix server
```

  The dry run reports how many reports match. The second deletes only guest
  reports (`userId: null`) whose capability expired, or legacy guest reports
  without an expiry timestamp older than `GUEST_REPORT_TTL_DAYS`. Owned reports
  and shared career nodes are never touched. Run it from cron or a scheduler
  after reviewing the dry run; it never runs at server startup.
- Deleting an account or report is a hard delete from MongoDB. Any separately
  managed database backups or provider-side logs follow their own retention
  schedules and are outside the app command; document and configure those
  before a public deployment.

Successful AI generations are cached per server process for 5 minutes with a
maximum of 128 entries; concurrent identical requests share one in-flight
provider call. Failures (including auth errors, billing restrictions, timeouts,
rate limits, provider errors and invalid output) are never cached. Provider
credentials and raw provider errors are never returned to clients. Provider
`401`/`403` failures are not retried; billing restrictions are classified as
`AI_BILLING_REQUIRED` (HTTP 402 or clear billing/free-tier indicators on
400/403) while other 401/403 failures remain `AI_AUTH_FAILED`. `429`/`503`
responses use at most three bounded attempts within the 30-second deadline.
AI failures emit a sanitized diagnostic log line containing only provider,
operation, error code, provider HTTP status, attempt count and duration — never
prompts, credentials or raw provider bodies.

### Database indexes and future production migration

New development/test databases create the schema indexes automatically. The
index set now includes a `{ parentId: 1, label: 1 }` compound index (covering
`Node.parentId` lookups and child sorting), the unique partial
`unique_generated_sibling` index on `{ parentId: 1, generatedKey: 1 }`, the
`Summary.userId` index, and the session indexes below. The partial unique index
only includes records with a string `generatedKey`, so existing records without
that field cannot conflict and are not modified. Server-side authorization
checks session and guest-report expiry explicitly; MongoDB TTL deletion is
asynchronous cleanup and is not relied on for access control.
- System instructions and untrusted content are separated for every AI
  provider. Stored labels, descriptions, tags and search text are sent as
  bounded JSON data in the user message with injection-resistance instructions
  in the system message, and strict output schemas/validators are retained.
  This reduces prompt-injection risk but does not make AI output verified.

In production the server disables automatic index creation and startup checks
for the partial unique index. If the index is missing, generation is disabled
with a warning while stored browsing, stored search and summaries continue to
work. No production migration has been run. Before a future deployment enables
generation, an operator must explicitly create these indexes in a maintenance
window, for example with `mongosh`:

```javascript
db.nodes.createIndex({ parentId: 1, label: 1 })
db.nodes.createIndex(
  { parentId: 1, generatedKey: 1 },
  {
    name: 'unique_generated_sibling',
    unique: true,
    partialFilterExpression: { generatedKey: { $type: 'string' } },
  },
)
db.summaries.createIndex({ userId: 1 })
db.summaries.createIndex({ userId: 1, guestTokenExpiresAt: 1 })
db.sessions.createIndex({ userId: 1 })
db.sessions.createIndex({ tokenHash: 1 }, { unique: true })
db.sessions.createIndex({ 'rotatedTokens.tokenHash': 1 })
db.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
db.aiusages.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
```

The `aiusages` TTL index removes expired quota counters. The
`{ userId: 1, guestTokenExpiresAt: 1 }` summaries index supports the explicit
retention purge and is intentionally **not** a TTL index, so expired guest
reports stay available for operator-reviewed deletion rather than disappearing
through an automatic migration. The server and purge script do not create
production indexes automatically.

The session and AI-usage TTL indexes (`expireAfterSeconds: 0` on `expiresAt`)
only remove expired session records and expired quota counters; revoked sessions
stay until their `expiresAt` so refresh-token reuse can still be detected.
MongoDB TTL cleanup is asynchronous and is not relied on for access control or
as the primary deletion path for reports. Production must have this collection
and its indexes before enabling the new cookie-based auth flow. Existing
signed-in users must sign in again after deployment because legacy stateless
JWTs are rejected; accounts and saved owned reports are unchanged. Legacy guest
reports created before guest capability hashing have no `guestTokenHash` and
are no longer accessible by ID alone; operators must migrate them to owned
reports or let users regenerate them before/after deployment.

Deploy the backend and frontend together: the frontend uses the explicit
generation routes, preserves stored search matches when AI is unavailable, and
ignores stale responses from superseded searches or tree selections.

Express uses the socket peer by default. Behind a reverse proxy, clients may
share that proxy's quota. Set `TRUSTED_PROXY_IPS` only to a comma-separated
list of verified proxy IP addresses. Ensure only the intended ingress can reach
the backend, and the edge overwrites incoming forwarded headers. Do not enable
blanket proxy trust or assume a hop count. If the host cannot provide stable
proxy addresses, leave this unset and configure per-client limits at the edge.

Set `CLIENT_URL` to the exact browser origin (scheme, host, and port) for the
deployed frontend. Local development also permits `http://localhost:5173`.
Requests without an `Origin` header are supported by CORS; cookie-authenticated
CSRF checks for refresh/logout accept a matching `Origin` or `Referer` plus
`X-CSRF: 1`. Prefer serving the frontend and API on the same site so the
HttpOnly `SameSite=Lax` refresh cookie remains first-party and continues to work
when browsers block third-party cookies. Helmet headers apply to
Express responses; if a separate static host sets a CSP on the **frontend
document**, its `frame-src` must allow `https://www.youtube.com` and its
`connect-src` must allow the API origin.

### Checks

```sh
npm test --prefix server
npm test --prefix client
npm run lint --prefix client
npm run build --prefix client
```

Tests start temporary MongoDB on a random loopback port and remove it afterward.
They do not load `server/.env`, connect to Atlas, or call Gemini or Groq. The
first run may download a MongoDB binary; subsequent runs use its cache. No
credentials are needed.

AI requests have a 10-second per-attempt timeout and 30-second overall deadline,
including up to three attempts on provider 429/503 responses. SDK retries are
disabled to avoid multiplied attempts. Auth failures (`AI_AUTH_FAILED`),
billing restrictions (`AI_BILLING_REQUIRED`), rate limits
(`AI_RATE_LIMITED`), provider failures (`AI_UNAVAILABLE`) and timeouts
(`AI_TIMEOUT`) use sanitized 503/504 responses; invalid output uses
`AI_INVALID_RESPONSE` (502). Invalid credentials, billing restrictions and
invalid output are not retried. Explicit search and node generation return
these safe errors (the frontend keeps stored results and offers retry, with a
short readable label in graph nodes and a fuller explanation in the details
panel); summaries keep their existing successful shape and add a `fallback`
code when static guidance is used. The search UI labels the explicit action
"Explore with AI" and never calls AI while typing; generated content is marked
"AI-suggested" in search, graph, list and details, and summaries are marked
"AI-generated guidance" only when no fallback occurred. Axios requests time out
after 40 seconds.
