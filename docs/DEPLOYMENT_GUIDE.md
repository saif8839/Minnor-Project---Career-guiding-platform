# Deployment Guide

- **Project:** PathFinder 2.0 (CareerPath UI)
- **Baseline reviewed:** `pathfinder-v2` at `2efa016f912b7672e0fa69d8f795a07196af3e98`
- **Document date:** 2026-12-25 (Phase 5F staging addendum 2026-12-29)
- **Status:** reference runbook, **not yet approved for production execution**. See `docs/PHASE_5D_PRODUCTION_READINESS.md` and `docs/RELEASE_CHECKLIST.md`. The production release decision remains **NO-GO**; complete the blocking privacy, legal, functional and operations items first. Only the separate Phase 5F staging environment is ready for demonstration; its frontend was made publicly reachable on 2026-12-29 at owner direction.
- **Scope:** production documentation and verified hosting facts; Phase 5F staging was deployed and tested on 2026-12-28 without changing production. On 2026-12-29 the staging preview's Vercel Authentication was disabled for public demo access; the backend gate, origin checks and quotas remain.

## Controlled staging (Phase 5F, verified 2026-12-28; public demo access 2026-12-29)

Use the [Phase 5F deployment record](PHASE_5F_FREE_HOSTING_DEPLOYMENT.md) for the ₹0 staging runbook, secret provisioning, hosted evidence and rollback. Production remains on `main` and its deployments were not changed. The verified staging stack is:
- **Frontend:** https://careerpath-v2.vercel.app — open publicly for demonstration since 2026-12-29 (no Vercel login). This short alias is the configured app origin (`CLIENT_URL`); use it rather than the longer auto-generated branch alias. To re-protect it after the demo, see the Phase 5F record.
- **API:** isolated Render Free service behind the preview proxy, with `STAGING_PROXY_SECRET` only in the Vercel function and Render; public only `GET /api/health` on the direct backend origin, which returns 403 to unauthenticated requests.
- **Database:** separate Atlas M0 `careerpath_staging`, career fixtures only, transaction/index checks passed and restore drill passed into `careerpath_staging_restore_5f`.

Keep `auto-deploy` off and wake the API manually before a demo; Free instances sleep and cold starts can exceed the client's 40-second timeout. Do not add paid services, automated keep-alives, production data, real user data or merge this preview into `main`.

## 1. Recommended architecture

The Phase 5F Atlas staging and restore drill used a separate M0 project, database-scoped users and a temporary operator IP. The checked-in bootstrap is idempotent: if interrupted, re-run the guarded dry run and confirm command against `careerpath_staging`. The completed fixture set contains 60 nodes with four roots. Restore into a separate database and compare the parent links and index specifications; never restore over the source database.

### 1.1 Preferred low-cost option: same-origin reverse proxy on one host

Run one HTTPS reverse proxy (Caddy or nginx) that serves the built SPA and forwards `/api/*` to the Express API on loopback. MongoDB Atlas stores the database.

```text
Browser (https://career.example.com)
        |
        v
Caddy / nginx  (ports 80/443, automatic HTTPS)
   |-- /api/*  --> reverse proxy --> Express API 127.0.0.1:5000
   |                                  |
   |                                  +--> MongoDB Atlas (TLS, least-privilege DB user)
   |-- everything else --> /srv/careerpath/client/dist (SPA fallback to index.html)
```

Why this is preferred:

- One origin for SPA and API: `VITE_API_URL=/api`, exact-origin CORS, first-party `SameSite=Lax` refresh cookie, no third-party-cookie dependency.
- One place to configure SPA fallback, TLS and static security headers/CSP.
- Avoids the current app's lack of built-in static serving: Caddy/nginx serves `client/dist`; Express continues to handle `/api/*`.
- Works on a small VPS/container host. Operational cost: OS patching, Node service management, backups/monitoring.

**Important proxy detail:** forward `/api/*` without stripping the `/api` prefix. Express routes are mounted at `/api/auth`, `/api/nodes`, etc. In nginx, `proxy_pass http://127.0.0.1:5000;` (no trailing slash) preserves the path; a trailing slash would strip `/api` and break routes.

### 1.2 Managed alternative: static CDN + paid API service on same-site subdomains

If you prefer managed hosting and minimal server maintenance:

- Frontend: Cloudflare Pages (free static hosting, built-in SPA fallback) at `https://career.example.com`.
- Backend: a paid Render web service (not Free compute) at `https://api.career.example.com`.
- Build client with `VITE_API_URL=https://api.career.example.com/api`; set server `CLIENT_URL=https://career.example.com`.
- Cookies: keep `COOKIE_SAME_SITE=lax` (default), `COOKIE_SECURE` forced true in production. The refresh cookie is host-only on the API subdomain; requests from the SPA subdomain to the API subdomain are same-site, so Lax cookies are sent, provided the browser accepts same-site cross-origin cookies and CORS credentials are allowed. Verify in a staging browser.
- **Do not** try to proxy `/api/*` to the external API from Cloudflare Pages `_redirects`: Cloudflare's official Pages redirects documentation states proxying supports relative URLs only and cannot proxy external domains. Use direct same-site subdomains or add a separate Worker/proxy layer (not included here).

### 1.3 Free-tier warning (demo/staging only)

Official facts (fetched 2026-12-25):

- **Render Free web services:** Render's documentation explicitly says free instances must not be used for production applications. They spin down after 15 minutes without inbound traffic (about one minute to spin back up), have ephemeral local storage, 750 free instance hours/month per workspace, no shell access or scaling, and may be restarted/suspended. Free instances are suitable only for previews/demos.
- **MongoDB Atlas Free (M0):** 512 MB storage (data + indexes), shared RAM/vCPU, 100 operations/second, 500 connections, 10 GB in/10 GB out per rolling 7 days, limited regions, auto-pauses after 30 days of zero connections, limited metrics/alerts, and no standard backups (free-cluster backups are documented as a private preview feature). Treat Free as non-production.
- **Cloudflare Pages Free:** static CDN/build limits (500 builds/month, 20,000 files, 25 MiB/file, 100 custom domains) are fine for the built SPA, but Pages is only static hosting; it is not a replacement for the API or database.

## 2. Prerequisites

- Node.js `22.12+` with npm; use and pin a supported LTS line (22 or 24 LTS recommended). The local audit machine used Node 25 for testing, but production should not rely on an unpinned/non-LTS runtime.
- A Linux host (for Option 1) with a non-root service account, Caddy or nginx, and a process supervisor (systemd or host equivalent), or a managed host (Option 2).
- A MongoDB Atlas cluster or other managed MongoDB deployment. Atlas Free is acceptable only for demo/staging. For production, prefer a tier with backups or run encrypted independent backups.
- A domain name with DNS control and HTTPS/TLS capability. No domain or TLS purchase is included in this guide.
- The repository release artifact at the approved commit (not the current NO-GO baseline until fixes are approved and verified).
- Access to the hosting provider's secret/environment UI or an ignored `server/.env` on the server. Never commit `.env` files; `.gitignore` excludes `.env`/`.env.*` while keeping `.env.example`.

## 3. Production configuration checklist

Set these in the host's environment/secret store (recommended) or an ignored `server/.env` with restrictive file permissions. Use placeholders below only as a template; generate real secrets separately and never paste them into tickets, logs, docs or chat.

### 3.1 Server environment (production)

| Variable | Required? | Production guidance |
| --- | --- | --- |
| `NODE_ENV` | Yes | Must be explicitly `production` on the host. Without it the process uses development behavior and requires `DEV_MONGO_URI`; fail-closed startup validation applies. |
| `PORT` | Host-provided or `5000` | Use the port your host/reverse proxy expects. For Render, use the port the platform provides or configure `10000` if required by the host. |
| `HOST` | Recommended for Option 1 | Set `127.0.0.1` when Caddy/nginx on the same host is the only ingress. Default in production is `0.0.0.0`; firewall the API port from public access if using loopback behind the proxy. |
| `MONGO_URI` | Yes | Full `mongodb+srv://...` or `mongodb://...` URI **with an explicit database name**, e.g. `.../careerpath_prod?retryWrites=true&w=majority`. Never omit the database name. |
| `DEV_MONGO_URI` | Must be unset in production | Development-only; never point it at production. Startup rejects matching development/production targets. |
| `JWT_SECRET` | Yes | Unique random secret, at least 32 characters with at least 8 distinct characters; known examples are rejected. Generate with a password manager or `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"` and store only in the secret store. Rotating it invalidates existing access tokens/sessions. |
| `CLIENT_URL` | Yes | Exact public SPA origin, e.g. `https://career.example.com` — scheme + host (+ port if non-default), no path, query, hash or credentials. Must match the browser origin making API requests (for the subdomain option, the SPA origin, not the API origin). |
| `AI_PROVIDER` | Recommended explicit | `gemini` (default) or `groq`. No automatic fallback; changing requires restart. |
| `GEMINI_API_KEY` | If `AI_PROVIDER=gemini` | Server-side only. Gemini live generation was previously blocked by a 403 billing/free-tier restriction in the audit environment; validate your key/project before relying on it. |
| `GEMINI_MODEL` | Optional | Default `gemini-flash-latest`. |
| `GROQ_API_KEY` | If `AI_PROVIDER=groq` | Server-side only. Free-plan limits are subject to change; if the account requires billing/paid usage, stop rather than enabling a paid provider without approval. |
| `GROQ_MODEL` | Optional | Default `openai/gpt-oss-120b`. |
| `COOKIE_SAME_SITE` | Keep `lax` (default) | Same-site setup uses `lax` (or `strict` only after testing all navigation/refresh flows). `none` is an explicit cross-site opt-in, forces `Secure`, and may be rejected by third-party-cookie blocking. |
| `COOKIE_SECURE` | Omit/true | Always forced true in production and with `SameSite=none`; `false` is rejected in production. Requires HTTPS in browsers. |
| `ACCESS_TOKEN_TTL` | Optional | Default `15m`. |
| `REFRESH_TOKEN_TTL_DAYS` | Optional | Default `30` (sliding refresh expiry). |
| `SESSION_ABSOLUTE_TTL_DAYS` | Optional | Default `90` (absolute session cap). |
| `GUEST_REPORT_TTL_DAYS` | Optional | Default `30` (guest capability/report logical expiry; physical purge is manual/scheduled). |
| `TRUSTED_PROXY_IPS` | Configure when behind a proxy | Comma-separated explicit proxy IPs only; the app rejects non-IP values. For Caddy/nginx on the same host, `127.0.0.1` (and `::1` if used) is explicit; only do this while the API port is loopback/firewalled. For managed proxies, use the provider's documented egress/proxy IPs, never a wildcard. If unset behind a proxy, client IP-based limits/quotas will share the proxy address incorrectly. |
| `API_RATE_LIMIT` | Optional | Default `180` requests/minute per process. Per-process only; more than one instance needs a shared limiter (future hardening). |
| `AUTH_RATE_LIMIT` | Optional | Default `40` requests/15 minutes per process. |
| `AI_RATE_LIMIT` | Optional | Default `10` requests/minute per process; applies across generation endpoints. |
| `AI_QUOTA_USER_LIMIT` | Optional | Default `50` provider calls/24h per signed-in account (MongoDB-shared). |
| `AI_QUOTA_GUEST_LIMIT` | Optional | Default `15` provider calls/24h per hashed guest IP (MongoDB-shared). |
| `AI_QUOTA_GLOBAL_LIMIT` | Optional | Default `500` provider calls/24h globally (MongoDB-shared). Size to the provider plan. |
| `AI_QUOTA_WINDOW_HOURS` | Optional | Default `24`. |
| `ENABLE_MENTORSHIP` | Keep unset/false | Mentorship is disabled by default. Keep false for release; setting `true` alone without the client flag still leaves UI disabled, and enabling it requires an approved mentorship review. |

### 3.2 Client build-time environment (`client/.env.production` or CI build env)

| Variable | Production value | Notes |
| --- | --- | --- |
| `VITE_API_URL` | `/api` (Option 1 reverse proxy) or `https://api.career.example.com/api` (Option 2) | Vite embeds this at build time. Rebuild after changes. No trailing slash is expected by the axios baseURL usage. |
| `VITE_ENABLE_MENTORSHIP` | `false` | Keep hidden unless mentorship is explicitly approved and both server/client flags are enabled. |

**Never put secrets in `VITE_*` variables** — they are shipped to every browser.

## 4. Database provisioning and first-run initialization

### 4.1 Atlas setup checklist (operator action, not performed in this audit)

1. Create the cluster in a region near the API host. Use a paid/Flex or dedicated tier for production as budget allows; Atlas Free is demo/staging only.
2. Create a database-scoped application user with least privilege (read/write on the application database only; no `atlasAdmin`). Use a strong unique password stored in a secret manager.
3. Configure network access: allow only the API host's static egress IP or a tightly scoped VPC/private endpoint where available. Avoid `0.0.0.0/0` in production. If using dynamic egress, document the risk and minimize exposure.
4. Use TLS in the connection string (`mongodb+srv` defaults or `tls=true`), enable alerts, and configure backups (Atlas cloud backup on a supported tier and/or independent encrypted `mongodump`).
5. Use a database name that clearly denotes production (e.g. `careerpath_prod`), and an exact `MONGO_URI` with that database name. Application-level dev/prod separation is not a substitute for separate credentials/projects.

### 4.2 Required indexes (must be created and verified before traffic)

Production starts with `autoIndex: false` and `autoCreate: false`. Create the schema indexes explicitly once per database using `createIndexes()` (non-destructive), then verify them. **Do not use `syncIndexes()` in production** because it may drop existing indexes.

Required indexes (from current Mongoose schemas):

- `users`: `{ email: 1 }` unique.
- `sessions`: `{ userId: 1 }`; `{ tokenHash: 1 }` unique; `{ 'rotatedTokens.tokenHash': 1 }`; TTL `{ expiresAt: 1 }` with `expireAfterSeconds: 0`.
- `summaries`: `{ userId: 1 }`; `{ userId: 1, guestTokenExpiresAt: 1 }` (not TTL).
- `nodes`: text index `{ label: 'text', tags: 'text' }`; `{ parentId: 1, label: 1 }`; partial unique `unique_generated_sibling` on `{ parentId: 1, generatedKey: 1 }` with `partialFilterExpression: { generatedKey: { $type: 'string' } }`. If this unique partial index is missing, production node generation is disabled fail-closed.
- `aiusages`: TTL `{ expiresAt: 1 }` with `expireAfterSeconds: 0`.
- `experts`: no secondary index beyond `_id` in the current schema.

Operator bootstrap command (run with production environment already loaded from the host/secret context, from the server directory; no secrets are printed):

```bash
NODE_ENV=production node -e '
const mongoose = require("mongoose");
const { getDatabaseUri } = require("./config/database");
const names = ["User", "Session", "Summary", "Node", "AiUsage", "Expert"];
(async () => {
  await mongoose.connect(getDatabaseUri(), {
    autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000,
  });
  for (const name of names) {
    await require("./models/" + name).createIndexes();
  }
  const indexes = await mongoose.connection.db.collection("nodes").indexes();
  console.log(JSON.stringify(indexes.map(i => ({
    name: i.name, key: i.key, unique: !!i.unique,
    partialFilterExpression: i.partialFilterExpression,
    expireAfterSeconds: i.expireAfterSeconds,
  }))));
  await mongoose.disconnect();
})().catch(err => { console.error(err.message); process.exit(1); });
'
```

Verification must confirm: unique email, unique session token hash, both TTL indexes have `expireAfterSeconds: 0`, and `unique_generated_sibling` is unique with the partial filter. Also verify `GET /api/nodes` generation capability is enabled in staging after index creation (the server does not expose a readiness flag; absence of the startup warning and successful supplemental-generation testing is evidence). This command is an operator procedure, not an automated migration in the repo.

### 4.3 Safe seed / fixture initialization

- `npm run seed --prefix server` is intentionally **blocked in production** (`NODE_ENV=production` throws), refuses an already-connected Mongoose instance, only adds missing fixtures via `$setOnInsert`, never clears data, and has no destructive flags. Run one seed process at a time.
- **Current gap:** there is no approved production-safe bootstrap/import script. The explorer needs seeded stored root/starting-point nodes, but production seeding is disabled by design. Do not bypass the guard by running development mode against a production database.
- Recommended interim procedure once approved: seed and review fixtures in an isolated staging database, review/export only the approved seed records, take a production backup, and import via an approved operator procedure (no collection drops/overwrites; verify counts and indexes afterward). Adding a permanent, tested, idempotent production bootstrap path is a release-hardening task requiring approval.
- Never run destructive migrations, `dropDatabase`, `deleteMany({})` or index-dropping operations against production. Schema changes should be additive and reviewed with backup/rollback plans.

## 5. Build and start procedures

### 5.1 Server

From the repository root (or release artifact root) on the host:

```bash
npm ci --prefix server --omit=dev
# Set production env in the host secret store or ignored server/.env with chmod 600.
NODE_ENV=production npm start --prefix server
```

Startup performs runtime validation, connects to MongoDB with a 10s server-selection timeout, checks the generated-node unique partial index (warning + generation disabled if missing), then listens on `HOST:PORT`. On a configuration error it exits non-zero with a safe message. It has no graceful SIGTERM drain yet; systemd should be configured to restart on failure, and deploys should allow in-flight requests to finish where the host supports it.

Example systemd unit (`/etc/systemd/system/careerpath-api.service`; adjust paths/Node binary; use a non-root user; keep env file `0600`):

```ini
[Unit]
Description=CareerPath API
After=network.target

[Service]
User=careerpath
WorkingDirectory=/srv/careerpath/server
EnvironmentFile=/etc/careerpath/server.env
ExecStart=/usr/bin/node index.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

`/etc/careerpath/server.env` should contain `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=5000`, `TRUSTED_PROXY_IPS=127.0.0.1`, `MONGO_URI`, `CLIENT_URL`, `JWT_SECRET`, AI provider settings and quota values. Ensure the API port is not publicly reachable when binding loopback behind the proxy.

### 5.2 Client

```bash
npm ci --prefix client
# Set VITE_API_URL and VITE_ENABLE_MENTORSHIP in client/.env.production (ignored) or CI env.
npm run build --prefix client
# Deploy the generated client/dist directory to the static root / CDN.
```

`client/dist` is generated output and ignored by git. Deploy the artifact from the approved commit; do not serve source files. Changing `VITE_*` requires rebuild/redeploy.

## 6. Reverse proxy, SPA routing, HTTPS and headers

### 6.1 SPA fallback and API routing

- All client routes (`/tree`, `/summary/:id`, `/privacy`, `/login`, etc.) must return the SPA `index.html` on direct load/reload, except real static files and `/api/*`.
- API routes under `/api/*` must reach Express with the `/api` prefix intact.
- Do not cache API responses in the CDN/proxy. Static hashed assets can be cached normally; `index.html` should not be stale across deployments.

Caddy example for **Option 1** (validate in staging; adjust domain/paths):

```caddyfile
career.example.com {
    encode zstd gzip

    handle /api/* {
        reverse_proxy 127.0.0.1:5000
    }

    handle {
        root * /srv/careerpath/client/dist
        try_files {path} /index.html
        file_server

        header {
            Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src https://www.youtube.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
            Referrer-Policy "strict-origin-when-cross-origin"
            X-Content-Type-Options "nosniff"
            Strict-Transport-Security "max-age=31536000; includeSubDomains"
            -Server
        }
    }
}
```

Caddy obtains/renews TLS certificates automatically for a public domain with correct DNS. Only enable HSTS after HTTPS is verified on the domain (start with a short max-age if cautious). The CSP above is a baseline for the current same-origin app; if `VITE_API_URL` points to an API subdomain, add that API origin to `connect-src`. The browser smoke observed no external/analytics requests and fonts are bundled, but validate CSP in staging with DevTools before enforcing. Express Helmet CSP applies only to API responses, not SPA HTML.

nginx equivalent highlights:

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:5000;   # no trailing slash: keep /api prefix
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
location / {
    root /srv/careerpath/client/dist;
    try_files $uri /index.html;
}
```

For Cloudflare Pages, static routing already falls back to `index.html` for unmatched routes unless a top-level `404.html` disables it (official docs). For Render static sites, configure a rewrite from `/*` to `/index.html` with status 200 if not using a host preset; verify direct reloads on `/tree` and `/summary/<id>`.

### 6.2 HTTPS, domain and cookies

- Point DNS (`A`/`AAAA`/`CNAME`) at the host/static platform; use `https://career.example.com` consistently in `CLIENT_URL` and browser links.
- Terminate TLS at Caddy/nginx or the managed platform; ensure port 80 redirects to HTTPS.
- Cookies are `Secure` in production, so HTTPS is mandatory. Do not test production cookies over plain HTTP.
- If using a proxy, configure `TRUSTED_PROXY_IPS` with the exact proxy IP(s). With same-host Caddy/nginx, that is `127.0.0.1` (and `::1` only if the proxy connects over IPv6 loopback); confirm `req.ip`/rate-limit behavior in staging rather than trusting a wildcard.
- Keep `COOKIE_SAME_SITE=lax` in same-site deployments. Do not set `none` unless a deliberate cross-site architecture is approved and tested against browser third-party-cookie restrictions.

### 6.3 Health checks without a dedicated endpoint

Current code exposes only `GET /` (liveness-like JSON) and no `/health`/`/ready`. For monitoring:

- If the API has its own hostname, `GET https://api.career.example.com/` checks the Express process. It does **not** prove MongoDB is reachable.
- In the same-origin proxy setup where only `/api/*` is forwarded, use a read-only DB-backed endpoint such as `GET https://career.example.com/api/explore?category=education` and expect HTTP 200 as a basic API+DB check.
- Add external monitors for TLS expiry, host/process availability, Atlas metrics/alerts, backup/purge job success, and error/429 spikes. Dedicated `/health` and `/ready` endpoints remain a release-hardening task.

## 7. Deploy, verify and roll back

### 7.1 Pre-deploy gate

Do not deploy while the release decision is NO-GO. Before any approved deploy:

- [ ] Blocking defects/legal/privacy items in `RELEASE_CHECKLIST.md` closed and approved.
- [ ] Fresh server/client tests, client lint, client production build, root/client/server audits, production-only audits and `git diff --check` pass.
- [ ] Production env checklist reviewed; no secrets in git, build artifacts or `VITE_*`.
- [ ] Database backup completed and restore procedure known; required indexes bootstrap/verification plan approved.
- [ ] Staging deployment of the exact artifact passes SPA deep-link, TLS/cookie, CORS/Origin, AI provider, quota/rate-limit, purge dry-run and deletion checks.
- [ ] Rollback artifact/commit identified.

### 7.2 Deploy sequence (Option 1)

1. Announce a maintenance window if needed; note account/report deletion races and legal blockers must already be resolved.
2. Take/verify a database backup.
3. Build/release server dependencies (`npm ci --prefix server --omit=dev`) and client (`npm ci --prefix client`, `npm run build --prefix client` with production `VITE_*` values) from the approved commit/artifact.
4. Update server files/dependencies and environment (secrets changed only in host secret store), leaving the previous release artifact available for rollback.
5. Run the explicit index bootstrap/verification (`createIndexes`, check indexes). Do not run destructive migrations. Seed/bootstrap fixtures only through the approved production-safe procedure.
6. Restart the API service; confirm startup logs show configuration passed, MongoDB connected, and no missing generated-node index warning. Confirm the service binds only the intended interface/port.
7. Atomically switch the SPA static root/CDN to the new `dist` (keep previous deployment for rollback). Ensure Caddy/nginx serves SPA fallback and forwards `/api/*` with prefix.
8. Smoke test:
   - `https://career.example.com/` and `/tree` direct/reload render (not API JSON or 404).
   - `https://career.example.com/api/explore?category=education` returns 200 and expected data.
   - Signup/login/logout in a private browser; verify refresh cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/auth`, and reload restores session via `POST /api/auth/refresh` 200.
   - Guest explorer/report creation, report reload, cached Hindi translation, report deletion, account deletion in staging/test data only.
   - Privacy page and unknown route 404 screen, mentorship routes redirect when disabled, no unexpected console/page errors.
   - CSP/security headers on SPA HTML; API CORS accepts only `CLIENT_URL`; unexpected Origin gets 403.
   - Explicit AI call works or fails gracefully per selected provider; quota exhaustion returns sanitized 429 without exposing queries; stored browsing still works.
   - Check logs for sanitized errors only (no tokens, passwords, raw provider text, PII).
9. Monitor error rate, 429s, DB connections and AI usage after release.

### 7.3 Rollback

- **Application rollback:** switch the static root/CDN back to the previous `dist` deployment and redeploy/restart the previous server artifact/commit with the previous environment. Keep at least the last known-good release artifact and lockfile. Because client build-time `VITE_*` changes require a rebuild, keep the matching previous build.
- **Database rollback:** schema changes must be additive and compatible with the previous app version where possible. If data corruption or a bad migration occurs, restore from a verified backup into an isolated database first, validate, then follow the owner-approved recovery runbook; do not restore blindly over production. Restoring a backup can reintroduce data deleted after the backup (including PII/generated nodes) until retention cleanup; coordinate privacy obligations.
- **Index rollback:** do not drop indexes casually; verify the previous app version's index needs first. The unique partial generated-sibling index is required to keep AI node generation safe.
- **Secret rollback:** if `JWT_SECRET` is rotated, all existing sessions become invalid; communicate forced re-login.

## 8. Backup and restore procedure

- **What to back up:** the production MongoDB database (all collections: users, sessions, summaries, nodes, aiusages, experts), plus deployment configuration/secrets in the approved secret store. Do not commit backups or `.env` files. Static `dist` is reproducible from the commit; keep the release artifact/commit reference.
- **Frequency/retention:** define RPO/RTO before launch. A practical low-cost baseline is daily encrypted backups retained off-host for at least the agreed recovery window, plus provider snapshots if the Atlas tier supports them. Backups contain personal data and must be access-controlled, encrypted at rest/in transit, and expired on a documented schedule.
- **Atlas:** paid/dedicated tiers provide managed backups; Free has no standard backups. Flex backup availability must be verified with the provider/current docs for the selected tier. Do not assume free-tier snapshots exist.
- **Operator dump (if used):** use `mongodump` with TLS and a least-privilege backup user, write an encrypted archive to off-host storage, never pass credentials on shared command history, and restrict file permissions. Example shape (substitute your own secure secret handling):
  ```bash
  mongodump --uri="$MONGO_URI" --db=careerpath_prod --gzip --archive=/secure/backups/careerpath-$(date +%F).gz
  ```
- **Restore drill:** restore into a new/isolated database first, verify collections, indexes, user/report counts and a read-only smoke path; record results. Only then perform an owner-approved production restore with a maintenance window and post-restore verification.
- **Retention of backups vs deletion:** backups do not immediately reflect account/report deletions; document backup retention and restoration privacy handling. The privacy notice should accurately describe backup/provider retention.

## 9. Retention and purge operations

- **Guest reports:** access expires logically at `guestTokenExpiresAt` (default 30 days) and is denied server-side even before physical deletion. Physical purge is manual CLI only:
  ```bash
  # Run with production env loaded and the correct database target; review preflight counts first.
  npm run purge-expired --prefix server -- --dry-run
  npm run purge-expired --prefix server
  ```
  The script deletes only expired guest reports (embedded translations included), never owned reports or shared nodes, and is safe to preview with `--dry-run`. Review output and confirm target database before scheduling.
- **Schedule:** no app scheduler exists. Use host cron/systemd timer or a managed cron job. Example daily cron (verify paths, Node version and that the env file sets `NODE_ENV=production` and `MONGO_URI`; `--env-file` requires Node 20.6+):
  ```cron
  15 2 * * * cd /srv/careerpath/server && /usr/bin/node --env-file=/etc/careerpath/server.env scripts/purge-expired.js >> /var/log/careerpath-purge.log 2>&1
  ```
  Also run periodic `--dry-run` reviews and monitor job failures. Ensure log files are access-controlled and not shipped with sensitive data.
- **Owned reports:** retained until the owner deletes them or the account is deleted (subject to backup copies). Account deletion removes owned summaries with embedded translations, sessions, account-owned experts and AI quota counters; it does not remove shared nodes (see the PII blocker in Phase 5D; do not launch with PII-bearing AI nodes).
- **Sessions/AI usage TTL:** MongoDB TTL monitor removes expired documents asynchronously (~60-second cadence); server-side authorization checks session/guest expiry explicitly and does not rely on TTL.
- **AI-generated nodes:** currently no retention/purge exists. The Phase 5D fix must add/define retention or make generated nodes private/scoped; until then, do not allow personal data into generated nodes.

## 10. Monitoring and maintenance

- **Uptime/HTTP:** monitor SPA origins, API DB-backed read endpoint (`/api/explore?category=education`), TLS certificate expiry, and latency/5xx/429 rates. Remember `GET /` is only a liveness-like JSON response and is not proxied in the same-origin `/api/*` setup.
- **Database:** monitor Atlas connections, operations, slow queries, storage, CPU, network/transfer and alerts. Keep Atlas access list tight. Watch Atlas Free/Flex limits if used in staging; do not run production on Free.
- **Jobs/backups:** alert on backup failures, restore-drill schedule, purge-job failures and abnormal purge counts.
- **Application logs:** current app logs startup/DB connection messages and sanitized AI diagnostics (`[summary] generation failed` with structural diagnostics only). There is no full request logger. Do not add logs that print headers, cookies, tokens, passwords, raw AI prompts/provider responses or PII. Where the platform provides logs, restrict access and set retention. Structured request/error logging and alerting remain release-hardening gaps.
- **AI cost/abuse:** watch quota 429 rates and provider dashboard usage; keep app quotas within provider free-plan limits; do not enable paid billing without approval. Rate limits are per process; if scaling to multiple API processes, add a shared rate-limit store before relying on them.
- **Maintenance cadence:** apply Node LTS security patches, update dependencies via review/tests, rotate secrets on exposure (and plan session invalidation for JWT rotation), review Atlas backup/retention, test restore, review privacy/legal notices, and re-run the release checklist before changes.
- **Scaling:** the generation cache is in-memory per process, and API/auth/AI rate limits are in-memory per process; MongoDB-backed quotas are shared. Before multiple instances, implement shared rate limiting/session-safe deploy behavior and load-test Atlas tier limits.

## 11. Cost planning summary

Official prices below were fetched on 2026-12-25 from the linked vendor pages; confirm current pricing/taxes/region before purchase. No purchases were made.

| Item | Official fact / estimate | Notes |
| --- | --- | --- |
| Cloudflare Pages | Free static hosting (500 builds/month, 1 concurrent, 20,000 files, 25 MiB/file, 100 custom domains) | Good for SPA on Option 2; `_redirects` cannot external-proxy the API. |
| Render web service | Free $0 (not production); paid 0.5 CPU/512 MB `$7/mo`; Hobby workspace `$0/mo`; Pro workspace `$25/mo` + compute | Option 2 API; Free spins down after 15 min idle (~1 min cold start), ephemeral storage, 750 hrs/month. |
| VPS (Option 1) | Planning estimate `$5–10/mo` | Not a fetched quote; includes host only, not backup storage. |
| MongoDB Atlas | Free `$0` (512 MB, 100 ops/s, 500 connections, 10 GB/week transfer; no standard backups); Flex `$0.01/hr` up to `$30/mo`; Dedicated starts `$56.94/mo` | Production should not use Free. Flexible usage: 720h × $0.01 = ~$7.20/mo before storage/extra usage. Verify backup support and take independent backups. |
| Domain/TLS | Domain estimate `$10–15/yr`; TLS included with Caddy/Pages/Render | Estimate, not a quote; no domain was purchased. |
| AI provider | Current free plans subject to provider limits; paid usage not authorized | Groq/Gemini prices not evaluated here; stop and seek approval if provider requires billing. |

Planning ranges (USD/month excluding AI variable usage/taxes): Option 1 same-origin VPS ≈ **$13–41/mo** (VPS $5–10 + Atlas Flex ~$7.20–30 + domain ~$1); Option 2 Pages + Render ≈ **$14–63/mo** ($7 Render paid compute, + $25/mo if Pro workspace required, + Atlas Flex ~$7.20–30 + domain ~$1). Add at least $56.94/mo if choosing Atlas Dedicated; independent backup storage may add a small variable cost.

## 12. Known deployment limitations and pending fixes

- **NO-GO blockers:** PII in public AI-generated nodes; account deletion vs in-flight summary orphan; report deletion vs in-flight translation response; List single-node auto-load bug; unresolved parental consent/age assurance/legal review. See `PHASE_5D_PRODUCTION_READINESS.md` section 8 and `RELEASE_CHECKLIST.md`.
- No dedicated `/health`/`/ready`, graceful shutdown, structured request logging, production-safe seed bootstrap, index automation, purge scheduler, shared rate limiting or multi-process cache. Plans above use operator procedures until these are approved/implemented.
- No built-in Express static serving for SPA; use reverse proxy/CDN or add approved server changes. Do not expose the API root as the SPA.
- Gemini live generation previously failed with a 403 free-tier/billing restriction; Groq live was verified earlier but free limits can change. The Phase 5D E2E smoke stubbed AI. Validate the selected provider in staging before release.
- The privacy notice and legal/consent flows require owner/legal approval; deployment does not resolve them.
- This guide is not legal, security or compliance certification. Follow the release checklist and obtain explicit owner approval before production use.


## Phase 5E operational addendum (2026-12-25)

- Health/readiness: `GET /api/health` (liveness), `GET /api/ready` (DB/index/tx readiness; 503 when not ready). Use /health for liveness and /ready for readiness.
- Graceful shutdown: SIGTERM/SIGINT drain with bounded timeout (`SHUTDOWN_TIMEOUT_MS`, default 10000ms), Mongo disconnect.
- Logging: structured JSON request logs (requestId/method/sanitized path/status/duration) + sanitized 5xx/startup/shutdown events. No secrets/PII/prompts/report bodies.
- DB init (required before prod): `npm run db:init --prefix server -- --dry-run` then `--apply`.
- Prod-safe bootstrap (career nodes only, no users/mentors): `npm run db:bootstrap --prefix server -- --dry-run --database-name <name>` then `--confirm --database-name <name>`.
- Retention: `purge-expired` and `reconcile-account-deletions` support dry-run; schedule externally only after validation. No real schedules activated.
- Runtime: Node `>=22.12.0` (`.nvmrc 22`). Keep `NODE_ENV=production`, explicit `MONGO_URI` DB name, strong `JWT_SECRET`, exact `CLIENT_URL`, `HOST=127.0.0.1` behind local reverse proxy, verified `TRUSTED_PROXY_IPS`.
- Deployment templates: `deploy/Caddyfile.example`, `deploy/nginx.conf.example`, `deploy/careerpath-api.service.example`.
- Backup/restore: documented procedure required; no mongodump/mongorestore drill executed in this environment (tools unavailable).
- Remaining blockers: age assurance/parental consent/legal review, provider-side retention/DPAs, multi-instance shared limiter/cache, backup drill on real tooling.
