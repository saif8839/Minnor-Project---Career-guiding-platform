# Phase 5F — CareerPath 2.0 controlled staging

## Deployment record — 2026-12-28

**Verdict: Phase 5F complete — controlled staging is ready at ₹0/month; production remains NO-GO.**
The staging frontend was later opened for public demonstration at the owner's direction on 2026-12-29; the
isolated backend gate, exact-origin checks, quotas and rate limits remain in force (see "Public demo access" below).
`pathfinder-v2` started at `ba9e4d4`; preparation commit `ae0e505`, staging gate `d38ded7`,
manual-only branch deployment `d0e5332`, routing fix `695f277`.
Vercel rejects branch-specific environment settings before the Git branch exists. The project-root
`client/vercel.json` disables automatic Git deployments for `pathfinder-v2` only.
The deployed runtime commit on both hosts is `695f277e24baa030ada86f278584ebc31a183994`. The initial
branch ref was published at `d0e53320ff43b37fd6d83eca0f6bcca23824d96c`: the HTTPS push timed out, so
the existing Git objects were transferred through GitHub's Git Data API with every original tree and
commit SHA verified before creating the ref; `git push -u origin pathfinder-v2` then confirmed an
exact match. Subsequent commits were pushed normally, with no merge or force-push.
Local regression after the routing fix: **128 server + 108 client = 236 passed**, zero failures or
skips, including the 231-test baseline and five gate tests. Client lint, production build
(`VITE_API_URL=/api`, `VITE_ENABLE_MENTORSHIP=false`) and `git diff --check` passed. A production
Vite build with an ephemeral canary credential contained neither the credential nor the server-only
gate identifiers. Local Node was v25.6.0; hosted runtime evidence below covers Render Node 22.x.

| Target | Existing settings (owner-confirmed) | Staging decision / verified result |
| --- | --- | --- |
| Vercel | Hobby, production `main`, `client`, Vite, `dist`, Node 24.x, existing `VITE_API_URL` | Same project, manual `pathfinder-v2` Preview. Four branch-scoped Preview settings (`VITE_API_URL=/api`, `VITE_ENABLE_MENTORSHIP=false`, sensitive `STAGING_PROXY_SECRET`, `STAGING_BACKEND_ORIGIN`). Production `main` and existing settings unchanged. Vercel Authentication was enabled during initial verification and disabled project-wide on 2026-12-29 at owner direction so the staging link opens publicly; see "Public demo access". |
| Render | Free, `main`, `server`, `npm install`, `npm start`, auto-deploy off | Separate Free service `careerpath-v2-staging`, Virginia, Node 22.x, root `server`, build `npm ci --omit=dev`, start `npm start`, health `/api/health`, branch `pathfinder-v2`, auto-deploy off. |
| Atlas | Separate `CareerPath-Staging` project and AWS M0 replica set, `US_EAST_1` | `careerpath_staging` initialized. Runtime user has `readWrite` on `careerpath_staging` only. Temporary operator/restore users and the single-address operator access-list entry expire. No change to the original Atlas project. |

**Provider and database evidence:**

- Official CLIs authenticated to all three providers. The Vercel project reports Hobby, `client`, Vite, Node 24.x, production `main`, Standard Authentication protection and no configured bypass entries returned. The deployment URL, stable branch alias and shortened `careerpath-v2.vercel.app` alias return `302` to `vercel.com/sso-api` anonymously for `/`, `/tree`, `/api/ready` and `/api/health`; Vercel sign-in is required.
- Render Billing showed 8.15/750 Free instance-hours, 24 MB/5 GB included bandwidth and 0/500 included pipeline minutes used, with no payment method. These figures are a point-in-time workspace check.
- The separate `careerpath-v2-staging` Render service is Free, Virginia, root `server`, branch `pathfinder-v2`, auto-deploy off. Origin: `https://careerpath-v2-staging.onrender.com`. Vercel confirms four staging branch Preview settings, including a sensitive proxy credential. Atlas has two Render egress entries, one expiring operator entry and no `0.0.0.0/0`. The first Render start failed closed while secrets were being configured. Sanitized staging logs show Node 22.x startup, `db_connected` and `server_started`; inspected logs contained no credential-pattern markers.
- The Atlas index dry run reported 11 missing indexes; apply created all 11. Repeat verification reported zero missing and transaction support. The bootstrap initially stopped partway; the idempotent retry reused one fixture and created the other 59. A database read confirmed **60 nodes, four roots, 56 children, zero dangling parent references**, and zero users, sessions, reports or mentors. No production records were copied. The operator used the Atlas-provided TLS replica-set seed list because local Node SRV resolution failed.
- Backup/restore **passed** using checksum-verified MongoDB Database Tools 100.20.1. An in-memory gzip archive was restored into the previously empty `careerpath_staging_restore_5f` database with separate expiring, database-scoped credentials. Source and restore matched on node IDs and parent links, all 16 index definitions (including collection `_id` indexes), and zero users, sessions, reports and mentors. A repeat bootstrap created no additional nodes.

**Working staging frontend (now public for demo):**
https://careerpath-v2.vercel.app
Branch alias: https://minnor-project-career-guiding-pla-git-a9aef6-saif8839s-projects.vercel.app
Deployment URL: https://minnor-project-career-guiding-platform-hdi3ff0fm.vercel.app
Use `https://careerpath-v2.vercel.app`; it is the configured app origin. Since 2026-12-29 these
preview hostnames open without a Vercel login, so the link can be shared for demonstration. The backend
origin is not a browser entry point. State-changing requests are still checked against the short alias
origin.

**Follow-up after demo feedback (2026-12-28):** the user-facing staging origin was shortened to the
protected `careerpath-v2.vercel.app` alias, which points to the same deployment
(`dpl_HY1LhyaXWUfvnXKcvt8L4zdEP2pc`, runtime code `695f277`). Render `CLIENT_URL` was updated to the
exact new origin and the staging AI quotas were raised from user 5 / guest 2 / global 20 to user
**25** / guest **15** / global **40** (24-hour window) after the screenshot "AI limit reached" was
traced to the exhausted guest counter (2/2) on the shared proxy IP. The stale ephemeral `aiusages`
counters in `careerpath_staging` were cleared (synthetic staging data only), the isolated Render
service was redeployed at pinned `82c943a` (documentation-only descendant of `695f277`), the
non-AI hosted smoke passed on the new origin, and one live guest node generation returned 200 with
4 generated children. Anonymous `/`, `/tree`, `/api/ready` and `/api/health` on the new alias return
`302` to `vercel.com/sso-api` at that time. Vercel Authentication was still enabled then; the Render
gate was unchanged.

**Public demo access (2026-12-29, owner direction):** opening the staging link on a phone showed
Vercel's login page. The owner directed that anybody be able to open the staging site publicly to
demonstrate it. Project `ssoProtection` was therefore set to `null` via the Vercel API (no bypass
token or other protection exception was created); the change applies project-wide on this Hobby
project. Verified signed-out results:

- `https://careerpath-v2.vercel.app/` and `/tree` return `200` (and `/api/health`, `/api/ready`,
  `/api/nodes`, `/api/explore?category=education` return `200` with `private, no-store` through the
  proxy). The branch alias and deployment URL open without sign-in as well.
- The direct Render origin still returns `403` for `/api/ready` without the proxy credential; only
  exact `GET /api/health` is public on that host. The browser reaches the API only through the
  same-origin proxy, which forwards using the server-only `STAGING_PROXY_SECRET`.
- Exact-origin CORS/CSRF checks remain restricted to `https://careerpath-v2.vercel.app`; use that
  short alias, not the longer preview hostnames, for sign-in and AI actions.
- Production domain `https://minnor-project-career-guiding-platf.vercel.app/` returns `200` as before
  and its `main` deployment was not redeployed. As a project-wide Vercel setting, the production
  deployment's auto-generated `*.vercel.app` URL is also no longer behind Vercel Authentication; it
  serves the same existing production app.
- Guest quota was raised from 15 to **40** (matching global **40**; user **25**, 24-hour window)
  because all public guests share the backend-observed proxy address, the stale staging `aiusages`
  counters were cleared, and Render was redeployed pinned at `6a94447` (same app code as `695f277`);
  the non-AI smoke passed on the new origin.

This staging environment holds synthetic fixture data only and is not a production launch. To
re-protect it after the demo, restore Vercel `ssoProtection` to
`{"deploymentType":"all_except_custom_domains"}`, optionally rotate `STAGING_PROXY_SECRET` on both
hosts, and keep the Render gate and quotas in place.

The supplied `minnor-project-career-guiding-platform.onrender.com` and
`minnor-project-career-guiding-platf.vercel.app` are existing deployments, **not staging test targets**.
Switching the existing backend would send the old frontend to a different API/database and its
origin would be rejected. That switch requires separate approval. The proxy also rejects the existing backend hostname.

**Approved access control, deployed and verified:** `client/vercel.json` routes `/api/*` to the
[Vercel Node function](../client/api/staging-proxy.mjs) ahead of the SPA fallback. Only the
`pathfinder-v2` Preview runtime may use it. It builds a fresh upstream header set, forwards
the app's refresh cookie (not Vercel cookies), preserves CSRF and capability headers and
does not follow redirects. The upstream deadline is 55 seconds inside a 60-second function.
The [Render gate](../server/middleware/stagingGate.js) returns 403 before routing for
unauthorized requests; only exact `GET /api/health` is public. `/api/ready` requires the gate.
Initially hosted checks confirmed gate denial on the direct backend and Vercel Authentication on both
preview hostnames; the preview frontend was made public on 2026-12-29 as recorded above. The browser
reaches the API only through the same-origin proxy, which remains the only path to the gated backend;
no protection bypass token was created.

**Secret provisioning (completed for the staging proxy):** generate 32 random bytes once with
`crypto.randomBytes(32).toString('hex')` **in memory** in the operator process that writes
the provider settings. Do not print it, write an env file, pass it as a command-line argument,
or pull preview secrets into the repository. Set `STAGING_PROXY_SECRET` only on the isolated
Render service and on the existing Vercel project's `pathfinder-v2` Preview branch. On that same
Preview branch set `STAGING_BACKEND_ORIGIN` to the exact HTTPS origin of the isolated Render
service (no path or trailing slash). Expose Vercel system env metadata for preview/branch
identification. An absent secret stops Render staging startup; incomplete proxy settings return
503 without contacting Render. Rotate by suspending staging, replacing both settings, and
redeploying the protected preview and staging backend before restoring demo access.

**Resume after official provider login:**

1. Verify project/workspace, zero-cost allowance, Preview protection and branch-scoped settings before the first push. Confirm the stable protected branch origin for `CLIENT_URL`.
2. Load explicitly selected staging credentials into the operator process from a secure source.
   Before even the index dry run, verify `NODE_ENV=production`, the selected Atlas host and the explicit DB name against the approved target. `db:init` lacks the bootstrap script's `--database-name` guard. Do not use the existing `server/.env` as the source of staging credentials. Supply `JWT_SECRET` and exact `CLIENT_URL` for runtime validation.
3. Run in order:
   ```sh
   npm run db:init --prefix server -- --dry-run
   npm run db:init --prefix server -- --apply
   npm run db:bootstrap --prefix server -- --dry-run --database-name careerpath_staging
   npm run db:bootstrap --prefix server -- --confirm --database-name careerpath_staging
   ```
   A fresh DB can report missing indexes on the first dry run. Stop on a target mismatch, transaction failure or duplicate conflicts. Verify final index readiness, 60 fixture nodes (4 roots, 56 children on a fresh DB), every parent reference, and no seeded users, reports or mentors.
4. Before serving traffic, configure Render with `NODE_ENV=production`, `HOST=0.0.0.0`, staged `MONGO_URI`, new `JWT_SECRET`, exact HTTPS `CLIENT_URL`, `AI_PROVIDER=groq`, server-only `GROQ_API_KEY`, `GROQ_MODEL=openai/gpt-oss-120b`, `ENABLE_MENTORSHIP=false`. Quotas: user **25**, guest **15**, global **40**, window **24 hours**; guest report TTL **7 days**. Keep Secure cookies and rate limiting; leave `TRUSTED_PROXY_IPS` unset. No keep-alive.
5. Verify anonymous access is denied at the preview branch alias and deployment URL (including `/api/*`). Manually deploy the tested commit to the isolated Render service only. Require public health 200, direct readiness 403 without a credential, and authorized readiness 200 before frontend smoke testing. Manually wake the API before the demo: the client timeout is 40 seconds.

**Hosted application results (deployed runtime `695f277`):**

- **Access and liveness:** anonymous `GET /api/health` 200; direct unauthorized `/api/ready` and `/api/explore` 403; gate-authorized `/api/ready` 200. All checked `/api/*` responses carried `Cache-Control` with `no-store`.
- **Stored discovery:** explorer roots, stored children, interest catalog, category and interest exploration, skill search and stored skill matching all passed with 200. Mentorship returned the expected disabled 404.
- **Synthetic authentication/session:** signup 201; missing CSRF header 403; wrong origin 403; refresh cookie carried `HttpOnly`, `Secure`, `SameSite=Lax` and `Path=/api/auth`; refresh 200; logout 204; old access token rejected 401; login 200; account deletion 204. No personal data was used.
- **Limited live Groq:** one live career discovery returned 200 with a scoped pending result; anonymous pending-node access 404 and scoped capability access 200. One live guest career report (2xx, non-fallback) succeeded; without its report capability it returned 404. One Hindi translation returned 200 with Devanagari content; report restoration 200 included the saved Hindi translation; a repeated Hindi request returned 200 from cache without a provider call. A third distinct guest generation returned 429 `AI_QUOTA_EXCEEDED` with positive `Retry-After` before calling Groq. Report deletion 204 and subsequent restoration 404 both passed. The key remained server-side and was never printed.
- **Real-browser diagnosis and fix:** Chrome console/network and Render logs showed 400 responses for `/api/nodes`, `/api/explore/interests`, `/api/explore?category=education...` and `/api/auth/refresh`; Express returned `VALIDATION_ERROR` `Unexpected query parameter.` The legacy Vercel `rewrites` destination did not preserve the proxy path mapping correctly through the deployed function. Commit `695f277` replaced it with explicit `routes` (filesystem first, regexp API capture to `/api/staging-proxy?__apiPath=$1`, then SPA fallback) and updated the regression test. A new protected Preview and pinned Render deployment were made from that SHA.
- **Real-browser passed after fix:** in signed-in Chrome on the protected alias, Graph view rendered the career graph, List view removed the graph and displayed stored `10th Class`, and switching back restored the graph controls. Browser-origin `/api/nodes` and `/api/explore?category=education` both returned 200 with `no-store`. A 390×844 mobile viewport check rendered stored fixtures, exposed the mobile navigation button, and had no horizontal overflow (382px layout width inside the 390px frame). A synthetic browser signup displayed the signed-in home, a hard reload restored the authenticated session, and the synthetic account was deleted with 204. Anonymous requests to the current deployment URL and stable alias were redirected to Vercel sign-in.
- **Free-tier operation:** auto-deploy stays off, no paid add-on or keep-alive was configured. Manually wake the staging API before a demo; Render Free cold starts can exceed the client's 40-second timeout.

**Rollback:** The protected staging release is live. If it fails or must be withdrawn, revoke preview access and suspend only the isolated staging backend, or redeploy the last known-good verified commit (`695f277`) with matching environment settings. Do not roll back to the earlier preview build with the routing defect. Keep auto-deploy off. Restore data only into a separate isolated verification database; do not promote the preview, change `main`, or alter the existing production sites.

---

## Historical Phase 5F.1 preparation

The following is the original preflight record. Statements below about pending deployments, tools or hosted checks predate the deployment record above and are historical only.

Date: 2026-03-13
Branch: `pathfinder-v2`
Baseline: `ba9e4d4`
Scope: preparation only (no commit, no push, no deploy, no dashboard changes, no production data changes)

## 1. Existing deployment audit (repository evidence)

### Git
- Remote: `origin https://github.com/saif8839/Minnor-Project---Career-guiding-platform.git`
- Local/remote branches observed: `main`, `pathfinder-v2` (current), `remotes/origin/main`
- No `render.yaml`, no `vercel.json` (root or client) before this phase; no GitHub Actions deploy workflows found.
- **Conclusion:** Render/Vercel are likely configured manually in dashboards (or with defaults). Dashboard settings must be manually verified.

### Runtime/build config found in repo
- Root `package.json`: `install-all`, `seed`, `dev` (concurrently). No production start/build command for hosting.
- Server `server/package.json`: `start` = `node index.js`, `dev` = nodemon, `build` not required. Engine: `node >=22.12.0`.
- Client `client/package.json`: `build` = `vite build`, `dev` = Vite, output default `dist/`.
- Vite dev proxy: `/api -> http://localhost:5000` (same-origin API pattern).
- Client API base: `import.meta.env?.VITE_API_URL || '/api'` with `withCredentials: true` (`client/src/api/axios.js`). Default already `/api`.
- Client env vars used: `VITE_API_URL` (optional), `VITE_ENABLE_MENTORSHIP` (feature flag only). No secrets.
- Server binds `0.0.0.0` in production by default and uses `process.env.PORT || 5000` (`server/index.js`).
- Server validates production runtime config at startup (fails closed): requires `MONGO_URI` (explicit DB name), `JWT_SECRET` (strong, non-example), `CLIENT_URL` (exact origin). Production also requires MongoDB transactions and disables auto index/create.
- No Express static frontend serving exists (API-only server).

### Existing production settings requiring manual verification (dashboard)
- Render service type, repo branch, root directory, build/start commands, health check path, env vars, auto-deploy setting, region/instance type.
- Vercel project root directory (repo root vs `client`), framework preset, build/output settings, env vars, production branch, auto-deploy setting.
- Actual current Render backend URL and Vercel frontend URL.
- Whether existing services are on Free plans and within free limits.
- Whether any paid add-ons/features are enabled (cron jobs, persistent disk, previews beyond free behavior, etc.).

## 2. Recommended final architecture (free, existing hosting)

**Recommended:** keep existing split hosting, but make it same-origin for the browser via Vercel rewrites.
- **Vercel (frontend, static Vite build)** serves the React app.
- **Vercel rewrite** proxies `/api/*` to the existing Render backend (same-origin from browser perspective).
- **Render (backend, Node/Express API)** remains API-only, bound to `0.0.0.0:$PORT`.
- **MongoDB Atlas Free (M0)**: separate, isolated staging database (not existing hosted DB).

Why this fits:
- Reuses existing Render+Vercel.
- No Express static-serving code change required.
- Preserves Vite static asset delivery on Vercel.
- Makes browser requests same-origin (`/api`) so existing cookie/CSRF/session flow works without weakening security.

**Not selected (fallback only):** serve built React frontend directly from Express on Render. This would require code/config changes (static serving + SPA fallback in Express) and gives up Vercel static hosting. Use only if Vercel rewrite proxy is not viable in practice.

## 3. Same-origin API compatibility assessment

### What the app requires
- Browser calls default to same-origin `/api` (`VITE_API_URL` default).
- Auth uses HttpOnly refresh cookie (path `/api/auth`), `withCredentials`, and JSON access token in memory.
- CSRF protection for cookie-auth endpoints requires allowed `Origin`/safe `Referer` (must match `CLIENT_URL`) and custom header `X-CSRF: 1`.
- Refresh/session restore: `POST /api/auth/refresh` with cookie + CSRF header.
- Custom headers used: `Authorization`, `X-CSRF`, `X-Report-Token`, `X-Node-Access` (request) and `X-Node-Access` response header.
- Report/Hindi translation requests can take up to server AI deadline (~30s) plus overhead.

### Vercel rewrite viability (evidence-based)
- Vercel `vercel.json` rewrites support external destinations and are applied after filesystem routes (official docs). A specific `/api/(.*)` rewrite placed before SPA fallback will proxy API requests and not return `index.html` for API errors.
- Vercel limits doc states **Proxied Request Timeout: 120 seconds** (Hobby/Pro/Enterprise). This is sufficient for the app's ~30s AI request deadline.
- Same-origin browser -> Vercel means cookies/Origin/Referer/CSRF behavior align with existing security model, provided `CLIENT_URL` is set to the Vercel frontend origin.
- SPA direct navigation/refresh: filesystem-first serving + catch-all rewrite to `/index.html` is compatible with Vite static output.

### Compatibility result
- **Compatible by design:** `/api` same-origin calls, Authorization header, `X-CSRF`, `X-Report-Token`, `X-Node-Access`, JSON bodies, Set-Cookie/HttpOnly refresh cookie (proxied response), session restore, SPA fallback.
- **Timeout:** Vercel proxied request timeout is 120s (official limits) which is above the server AI deadline (~30s). However, the **client axios timeout is 40s** (`client/src/api/axios.js`). A Render free cold start can take ~1 minute, so the **client-side request can still time out before Vercel/Render completes**. The Vercel 120s proxy timeout does **not** resolve the client-side 40s timeout. Mitigation for controlled demo: manually wake the backend via `GET /api/health` before demo (no automated keep-alive), or retry after warm-up; accept first-request delay. Do not claim cold starts are fully solved.
- **Forwarded client IP / rate limiting:** **limited on free hosting**. Render/Vercel proxy IPs are not stable/knowable; app correctly refuses to trust arbitrary proxies (`TRUSTED_PROXY_IPS` must be explicit IPs). Therefore IP-based rate limits may be less accurate (possible over-grouping) on hosted setup. Do **not** disable rate limits or weaken trust-proxy validation. Accept as free-tier limitation.
- **Cold start:** Render free spins down after ~15 min idle and can take ~1 minute to spin up (official Render free docs). Vercel proxy may tolerate long upstream waits (up to its 120s proxy limit), but the client still has a 40s timeout and users will see failures/slow UX on cold start.

### Required Vercel env/config for this architecture
- `VITE_API_URL=/api` (optional because default is already `/api`; set explicitly for clarity).
- `VITE_ENABLE_MENTORSHIP=false` (or unset; default false).

## 4. Render compatibility

### Confirmed from code
- Port binding: uses `process.env.PORT || 5000`; binds `0.0.0.0` in production by default. **Compatible with Render.**
- Health endpoint: `GET /api/health` (lightweight, no DB). **Suitable for health check.**
- Readiness endpoint: `GET /api/ready` (DB/index/tx checks) returns 503 when not ready. Use for manual/staging readiness checks, not aggressive keep-alive pings.
- Graceful shutdown: handles SIGTERM/SIGINT, drains requests, closes Mongo, bounded timeout. **Compatible.**
- No persistent local filesystem dependency. **Compatible with Render ephemeral FS.**
- Production safeguards intact: startup validation fail-closed, transactions required in production, autoIndex/autoCreate disabled in production.

### Render free constraints (official)
- Free web services spin down after 15 minutes idle; spin-up can take ~1 minute.
- 750 free instance hours/month per workspace; sleeps when exhausted.
- No persistent disk; filesystem is ephemeral.
- No shell/SSH on free; no scaling; may restart at any time.
- Do not configure artificial keep-alive traffic to circumvent free-tier restrictions.

### Manual Render dashboard settings (recommended)
- **Service type:** Web Service (existing)
- **Branch:** deploy only after staging verification (recommended: `main` only after merge, or `pathfinder-v2` temporarily for staging if explicitly chosen). Do not enable auto-deploy until approved.
- **Root Directory:** `server`
- **Runtime:** Node
- **Build Command:** `npm ci` (or `npm install` if lockfile policy requires; prefer `npm ci` when lockfile is present)
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Instance Type:** Free
- **Auto-Deploy:** Off during migration validation (manual deploy only)
- **Environment variables:** set only in dashboard (see section 7). Do not commit secrets.

## 5. Vercel compatibility / dashboard settings

### Manual Vercel dashboard settings (recommended)
- **Project:** existing Vercel frontend project
- **Root Directory:** `client` (verify current project setting)
- **Framework Preset:** Vite (or auto-detected)
- **Build Command:** `npm run build` (default)
- **Output Directory:** `dist` (default)
- **Install Command:** `npm ci` preferred
- **Production Branch:** keep unchanged until approved; do not trigger production deploy from `pathfinder-v2` without explicit approval
- **Node.js Version:** 22.x (must satisfy >=22.12.0)
- **Environment Variables (Production/Preview as appropriate):**
  - `VITE_API_URL=/api`
  - `VITE_ENABLE_MENTORSHIP=false`

### Vercel config file
- Added `client/vercel.json` with:
  - API rewrite: `/api/(.*) -> https://REPLACE_WITH_RENDER_BACKEND_ORIGIN.onrender.com/api/$1` (placeholder; replace with actual Render origin in config before deploy)
  - SPA fallback rewrite: `/(.*) -> /index.html`
- **Manual action required:** replace placeholder Render origin with the real Render backend origin. Do not commit real secrets; the origin URL itself is not a secret but should be correct.
- Keep the Render URL placeholder in repo until the actual deployment URL is confirmed.
- If Vercel project root is repo root (not `client`), move/adapt config in dashboard or repo accordingly (manual verification required).

## 6. Database migration preparation (MongoDB Atlas Free/M0, staging only)

### Target
- Use a **separate, isolated Atlas M0 staging database** (new database name/cluster namespace as appropriate). Do **not** point to existing hosted DB.

### Compatibility checks (must verify before migration)
- **Transactions required in production:** Atlas M0 supports replica-set transactions in modern deployments; verify staging cluster supports transactions (app startup/readiness will fail closed otherwise).
- **Required indexes:** use `npm run db:init --prefix server -- --dry-run` then `--apply` (idempotent, no drops). Do not rely on production autoIndex (disabled).
- **DB name explicit:** `MONGO_URI` must include explicit DB name; `db:bootstrap` requires `--database-name` guard match.
- **Size limits:** Atlas M0 has small storage limit (verify current Atlas limit in dashboard; keep staging data minimal).
- **Network access:** restrict Atlas network access to minimum required (Render outbound IPs are not fixed on free; may require managed/approved access approach). Manual verification required; do not expose credentials.

### Safe staging DB instructions (operator, no prod data)
1. Create isolated Atlas M0 staging DB/user with least privilege; record URI in secret manager/dashboard only.
2. Set Render staging env `MONGO_URI` to staging DB (explicit DB name).
3. Run index verification (from trusted machine with staging env, no prod data):
   - `npm run db:init --prefix server -- --dry-run`
   - `npm run db:init --prefix server -- --apply`
4. Bootstrap approved career data only (no users/mentors):
   - `npm run db:bootstrap --prefix server -- --dry-run --database-name <staging_db_name>`
   - `npm run db:bootstrap --prefix server -- --confirm --database-name <staging_db_name>`
5. Verify readiness: `GET /api/ready` returns 200.
6. Backup/restore drill (isolated staging only): use MongoDB tooling (`mongodump`/`mongorestore` or Atlas snapshot/export where available) to backup staging and restore to a separate isolated verification DB; verify counts/indexes/readiness. **Not executed in this environment.**
7. Guest report retention maintenance (manual on free): run periodically as needed:
   - `npm run purge-expired --prefix server -- --dry-run` then without `--dry-run`
   - `npm run reconcile-account-deletions --prefix server -- --dry-run` then without `--dry-run`

Do not migrate real users or private reports. Do not modify existing hosted DB.

## 7. Required environment variable names (placeholders only)

Verified against server code (`server/config/runtime.js`, `server/config/database.js`, `server/index.js`, `server/app.js`, `server/utils/session.js`, `server/utils/aiProvider.js`, `server/services/aiQuota.js`, `server/utils/featureFlags.js`).

| Variable | Required/optional | Actual code behavior |
|---|---|---|
| `NODE_ENV` | Required production=`production` | Must be development/test/production; production enables strict validation and tx/index safeguards |
| `HOST` | Optional | Default `0.0.0.0` in production, `127.0.0.1` otherwise |
| `PORT` | Platform-provided | Default 5000 |
| `MONGO_URI` | Required in production | Must include explicit DB name |
| `DEV_MONGO_URI` | Required in development | Must not point to same DB as `MONGO_URI` |
| `JWT_SECRET` | Required | Must be strong/non-example (>=32 chars, varied) |
| `CLIENT_URL` | Required in production | Exact origin, no path/query/hash/credentials |
| `AI_PROVIDER` | Optional | `gemini` default; `groq` supported |
| `GROQ_API_KEY` | Required when provider=groq | Server-side only |
| `GROQ_MODEL` | Optional | Default `openai/gpt-oss-120b` (tested) |
| `GEMINI_API_KEY` | Required when provider=gemini | Server-side only |
| `GEMINI_MODEL` | Optional | Default `gemini-flash-latest` |
| `ENABLE_MENTORSHIP` | Optional | `true` enables; default disabled |
| `TRUSTED_PROXY_IPS` | Optional | Explicit IP list only; unset on free hosting |
| `API_RATE_LIMIT` | Optional | Positive integer; default 180/min |
| `AUTH_RATE_LIMIT` | Optional | Positive integer; default 40/15min |
| `AI_RATE_LIMIT` | Optional | Positive integer; default 10/min |
| `AI_QUOTA_USER_LIMIT` | Optional | Positive integer; default 50 (test mode higher) |
| `AI_QUOTA_GUEST_LIMIT` | Optional | Positive integer; default 15 |
| `AI_QUOTA_GLOBAL_LIMIT` | Optional | Positive integer; default 500 |
| `AI_QUOTA_WINDOW_HOURS` | Optional | Positive integer; default 24 (**not** `AI_QUOTA_WINDOW_MINUTES`) |
| `ACCESS_TOKEN_TTL` | Optional | Default `15m` |
| `REFRESH_TOKEN_TTL_DAYS` | Optional | Default 30 |
| `SESSION_ABSOLUTE_TTL_DAYS` | Optional | Default 90 |
| `GUEST_REPORT_TTL_DAYS` | Optional | Default 30 |
| `COOKIE_SAME_SITE` | Optional | `lax`/`strict`/`none`; default lax |
| `COOKIE_SECURE` | Optional | `true`/`false`; production/none requires secure |
| `SHUTDOWN_TIMEOUT_MS` | Optional | Default 10000 |

### Render backend (secret store/dashboard)
- `NODE_ENV=production`
- `HOST=0.0.0.0` (optional; production default is 0.0.0.0)
- `PORT=<Render-provided>` (Render sets automatically)
- `MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/<staging_db_name>?...`
- `JWT_SECRET=<strong-random-secret-32+>`
- `CLIENT_URL=https://<your-vercel-domain>` (exact origin, no path)
- `AI_PROVIDER=groq` (recommended for free demo) or `gemini`
- `GROQ_API_KEY=<groq_key>` (if groq)
- `GROQ_MODEL=openai/gpt-oss-120b` (tested/default in code; preserve unless intentionally changed and re-verified)
- `GEMINI_API_KEY=<gemini_key>` (if gemini)
- `ENABLE_MENTORSHIP=false`
- `TRUSTED_PROXY_IPS=` (leave unset unless you have verified explicit proxy IPs)
- `API_RATE_LIMIT=60` (conservative demo value; tune as needed)
- `AUTH_RATE_LIMIT=20`
- `AI_RATE_LIMIT=3`
- `AI_QUOTA_USER_LIMIT=25`
- `AI_QUOTA_GUEST_LIMIT=40`
- `AI_QUOTA_GLOBAL_LIMIT=40`
- `AI_QUOTA_WINDOW_HOURS=24`
- `GUEST_REPORT_TTL_DAYS=7` (conservative staging/demo)
- `SHUTDOWN_TIMEOUT_MS=10000`

### Vercel frontend
- `VITE_API_URL=/api`
- `VITE_ENABLE_MENTORSHIP=false`

## 8. Free-tier cost control

- **Render Free:** allowed for web service; expect sleep/cold starts, 750 instance-hours/month, ephemeral FS, no shell/persistent disk. No artificial keep-alive traffic.
- **Vercel Hobby:** suitable only for personal/non-commercial/hobby use per Vercel plan terms; verify current eligibility for this college demo project. Keep within Hobby limits.
- **MongoDB Atlas M0:** free tier, small storage/RAM; suitable for isolated staging/demo only.
- **Groq Free:** use conservative quotas and low request rates; monitor provider limits/terms.

Conservative demo recommendations (already above): low AI limits/quotas, short guest TTL, no paid cron/backups/dedicated IPs/compute/automatic upgrades. Manual maintenance only.

## 9. Deployment and rollback sequence (manual, after approval)

### Pre-deploy (no production impact)
1. Confirm staging Atlas M0 created and isolated; do not touch existing DB.
2. Verify Render/Vercel dashboard settings match this doc.
3. Set Render env vars (staging) in dashboard; do not expose secrets.
4. Run `db:init` dry-run then apply against staging DB.
5. Run `db:bootstrap` dry-run then confirm with DB-name guard.
6. Deploy Render backend (manual). Verify `/api/health` 200 and `/api/ready` 200.
7. Set Vercel env vars and update `client/vercel.json` placeholder to real Render origin. Deploy Vercel (manual).
8. Smoke test: login/register, CSRF-protected refresh/session restore, explore, report generation, Hindi translation, report token access, node-access flows, logout.

### Rollback
- Vercel: redeploy previous frontend deployment; revert env/config changes in dashboard.
- Render: redeploy previous backend deployment; restore previous env vars.
- DB: no destructive migration performed; if bootstrap/init caused issue, restore from isolated backup/snapshot to isolated DB only. Never restore over existing hosted DB.
- Keep `main`/previous deployment intact until staging passes.

## 10. Free-tier limitations / remaining staging verification

- Render cold starts (sleep after 15 min) and 750 instance-hour cap.
- Client timeout is 40s; Render cold start can exceed this. Vercel 120s proxy timeout does not prevent client-side timeout/failure.
- Render free may restart anytime; no persistent disk; no SSH.
- IP-based rate limiting accuracy reduced behind unknown proxy IPs (kept fail-safe; not disabled).
- Vercel Hobby eligibility/terms must be confirmed for project use.
- Atlas M0 storage/connection/performance limits; network access may be operationally awkward on Render free.
- No scheduled jobs on free stack; retention/reconciliation must be run manually.
- Backup/restore drill not executed in this environment.
- Existing dashboard settings unknown (must be manually verified).
- No live deployment performed; no end-to-end hosted smoke test performed.
- Direct Render backend URL may be publicly reachable if known; frontend protection does not secure API.

## 11. Controlled demonstration access

- Use a staging-only deployment and staging-only DB.
- Do not migrate/import real users or private reports.
- Keep mentorship disabled.
- Do not present as unrestricted public launch while privacy/consent/age-assurance/legal review and provider-side retention/DPA requirements remain unresolved.
- Use demo accounts created only in staging; avoid collecting real personal data.
- **Direct Render backend access must be considered.** Frontend/Vercel protection alone does **not** secure the API: the Render `onrender.com` URL remains directly callable if discovered.
- Controls for controlled staging demo (no dashboard changes made here): keep `CLIENT_URL` restricted to the staging Vercel origin (CSRF/origin checks), keep strong `JWT_SECRET`/DB creds, keep mentorship disabled, keep conservative rate/quota limits, keep API responses `no-store`, do not publish Render URL, use only staging/demo accounts/data, and disable/undeploy staging after demo. If stronger access control is needed, it requires an explicit approved design (not added here) because free Render has limited network controls.


## 12. Final review corrections (this pass)

- Corrected quota env var name: `AI_QUOTA_WINDOW_HOURS` (actual code) ? not `AI_QUOTA_WINDOW_MINUTES`.
- Preserved tested Groq model default: `openai/gpt-oss-120b` (no model change).
- Added server-side no-store protection for private API responses: `server/app.js` sets `Cache-Control: no-store, private`, `Pragma: no-cache`, and `Vary: Authorization, Cookie, X-Report-Token, X-Node-Access, Origin` on `/api` routes. This covers Vercel rewrite proxy responses and direct Render access.
- Documented client timeout reality: axios client timeout is 40s; Render free cold start can exceed this; Vercel 120s proxy timeout does **not** fix client-side timeout.
- Controlled staging access now explicitly considers direct Render backend URL access; frontend protection alone is not sufficient.
- Environment variables verified against actual server implementation (table above).
- Kept Render URL placeholder in `client/vercel.json` until actual deployment URL is confirmed.

## 13. Actual verification results

- `npm test --prefix server`: **126 passed, 0 failed** (after no-store middleware change)
- `npm test --prefix client`: **105 passed, 0 failed**
- `npm run lint --prefix client`: pass
- `npm run build --prefix client`: pass
- `git diff --check`: pass

## 14. Unresolved hosted checks (not verifiable from repo)

- Actual Render/Vercel dashboard settings, root dirs, branch/auto-deploy, env vars, and live URLs.
- Vercel rewrite proxy behavior with real Render origin (headers/cookies/Origin forwarding) on deployed staging.
- Render cold-start impact on 40s client timeout (real staging measurement needed).
- Direct-backend access exposure/risk on actual Render URL; no frontend auth gate implemented.
- Atlas M0 transaction/index/size/network-access behavior for staging cluster.
- Backup/restore drill with real MongoDB tooling.
- Vercel Hobby eligibility/terms for this specific project.
