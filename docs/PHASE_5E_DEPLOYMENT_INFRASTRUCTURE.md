# Phase 5E - Deployment Infrastructure and Operational Readiness

Date: 2026-12-25  
Branch: `pathfinder-v2`  
Baseline commit: `4aec99c`  
Scope: operational readiness only (no product features, no UI redesign, no auth architecture changes, no infrastructure provisioning)

## 1. Summary

Phase 5E adds the minimum operational controls needed for a controlled staging/single-server deployment candidate:

- `GET /api/health` (liveness, no DB)
- `GET /api/ready` (DB connectivity + required indexes + transaction readiness; 503 when not ready)
- Graceful shutdown on `SIGTERM`/`SIGINT` (stop accepting requests, bounded drain, close MongoDB)
- Minimal structured JSON request/error/startup/shutdown logs (sanitized)
- Explicit idempotent DB init/verify command (`db:init`)
- Explicit production-safe career-data bootstrap command (`db:bootstrap`, no users/mentors, dry-run/confirm/db-name guard)
- Retention/maintenance operator commands and scheduler examples (not activated)
- Deployment templates for single-server same-origin VPS (Caddy/nginx + systemd)
- Backup/restore procedure documented; tool-based drill not executed (tools unavailable)

**Staging readiness verdict:** **Ready for controlled staging on a transaction-capable MongoDB replica set / managed MongoDB with transactions**, after operator completes env/index/bootstrap/backup setup.  
**Production public-launch verdict:** **NO-GO** (unchanged governance/privacy blockers remain).

## 2. Implementation decisions

### Health / readiness
- `/api/health`: returns `200 {ok:true,status:"ok"}` only; no DB query, no secrets.
- `/api/ready`: checks MongoDB ping/connectivity, required model indexes, and transaction support when `NODE_ENV=production`; returns `503 {ok:false,status:"not_ready"}` on failure. No AI provider calls.
- Readiness checks are bounded by timeouts (DB ping 2s cap; tx/index checks bounded by 3s readiness timeout) so probes fail fast instead of hanging.
- Both mounted before API rate limiter so probes are not rate-limited as normal API traffic.

### Graceful shutdown
- `server/index.js` handles `SIGTERM`/`SIGINT` once.
- Stops accepting new connections (`server.close()`), closes idle keep-alive connections, waits for in-flight requests, disconnects MongoDB, exits.
- Forced exit after `SHUTDOWN_TIMEOUT_MS` (default 10000ms) to prevent hangs; force path closes all connections.
- Startup failures disconnect MongoDB best-effort and exit with code 1.

### Logging (sanitized)
- Per-request JSON log: `requestId`, `method`, sanitized route path (no query string), `status`, `durationMs`.
- Dynamic path segments are redacted in logs (ObjectId/UUID/numeric/long token segments -> placeholders) to avoid leaking identifiers.
- Request ID accepted from `X-Request-Id` or generated server-side; returned as `X-Request-Id`.
- Sanitized internal 5xx error log: requestId/method/route/status/code only.
- Startup/shutdown structured events.
- Never logs passwords, Authorization headers, cookies, guest/node-access capabilities, provider credentials, raw AI prompts, private report content, or search query PII.

### Database initialization
- `npm run db:init -- --dry-run` / `--apply`
- Connects with `autoIndex:false`, `autoCreate:false`.
- Verifies transaction support (required in production).
- Compares declared Mongoose indexes against actual indexes; creates missing indexes only on `--apply`.
- Checks for duplicate conflicts before creating unique indexes.
- Never drops collections/indexes; never edits records.
- Fails non-zero on missing indexes/conflicts/unsupported production transactions.

### Production-safe career-data bootstrap
- `npm run db:bootstrap -- --dry-run --database-name <name>` / `--confirm --database-name <name>`
- Seeds only approved non-personal career nodes (same curated node set as dev seed, no experts/users).
- Requires explicit database-name match guard.
- Refuses when required production indexes are missing or transactions unsupported in production.
- Idempotent upserts by `label + parentId`; never overwrites existing records; never drops.
- Existing `npm run seed` remains dev-only and unchanged (still refuses production).

### Retention / maintenance
- Existing commands retained:
  - `npm run purge-expired -- --dry-run` / apply (expired guest reports only; no owned reports; no shared nodes)
  - `npm run reconcile-account-deletions -- --dry-run` / apply (orphaned owned summaries for deleted accounts only)
- Added aliases: `db:purge-expired`, `db:reconcile-deletions`.
- Scheduler examples provided in docs/deploy templates; **no real schedules activated**.

### Runtime / config
- Node engine pinned: `>=22.12.0` (server). `.nvmrc` set to `22`.
- Production startup still requires explicit runtime config + tx-capable MongoDB and disables auto index/create.
- Dev/prod DB separation preserved; production DB name explicit.
- Secure cookies, exact-origin CORS/CSRF, transaction requirements, mentorship disabled by default preserved.
- No secrets in `VITE_*` vars.

### Deployment templates (not provisioned)
- `deploy/Caddyfile.example` (HTTPS auto, same-origin, /api proxy to localhost:5000, SPA fallback, 90s API timeout)
- `deploy/nginx.conf.example` (HTTPS reverse proxy, SPA fallback, 90s API timeout, security headers)
- `deploy/careerpath-api.service.example` (systemd, restart policy, localhost bind)

## 3. Verification results

| Check | Result |
|---|---|
| `npm test --prefix server` | **126 passed, 0 failed** |
| `npm test --prefix client` | **105 passed, 0 failed** |
| `npm run lint --prefix client` | pass |
| `npm run build --prefix client` | pass |
| `npm audit` (root) | 0 vulnerabilities |
| `npm audit --prefix client` | 0 vulnerabilities |
| `npm audit --omit=dev --prefix server` | **0 vulnerabilities** |
| `npm audit --prefix server` (including dev) | **2 moderate dev-only vulnerabilities** (`nodemon >=3.1.12 -> minimatch`; fix requires breaking `npm audit fix --force` / nodemon downgrade path). No runtime production dependency vulnerability reported. |
| `git diff --check` | pass (CRLF warnings only on Windows working copies) |

New operational tests: `server/tests/phase5eOps.test.js` (health/ready behavior, missing-index 503, disconnected DB 503, production tx-readiness check, request-log path/ID redaction).

Pre-commit isolated safety checks (actual): `db:init` dry-run made no DB changes; repeated index apply idempotent; duplicate conflict blocked unsafe unique index creation; bootstrap refused wrong DB name; bootstrap dry-run created 0 records; apply created 60 nodes; rerun created 0/existing 60 with identical snapshot; no orphan parent refs; no users/mentor accounts created. Graceful drain pattern verified with an in-flight request completing during `server.close()` + idle-connection close; SIGTERM/SIGINT handler wiring verified by code inspection on Windows (POSIX signal delivery is OS/Node runtime behavior on Linux/systemd target). Backup/restore drill **not executed** (`mongodump`/`mongorestore`/docker unavailable).

## 4. Backup / restore

### Actual drill result
- **Not executed with MongoDB backup tools.** `mongodump`/`mongorestore` not installed and Docker not available in this environment.
- An isolated data-shape smoke was possible only through normal test DB operations (not a backup/restore drill).

### Required documented procedure (operator)
- Backup frequency: at least daily logical backup for low-change staging; before every deployment/migration; retain multiple restore points.
- Use MongoDB-native backup appropriate to deployment (Atlas snapshots / `mongodump --gzip` for self-managed). Store encrypted backups in restricted storage; separate from app host.
- Restore drill on isolated staging DB before production use: restore snapshot, run `npm run db:init -- --dry-run` / readiness check, verify record counts/indexes, verify representative user/session/summary/node relationships, and verify app `/api/ready`.
- Never restore over a live production DB without a confirmed rollback point.

## 5. Operator commands

```bash
# Verify config (starts server only with valid env)
npm start --prefix server

# DB index/transaction verification (dry-run)
npm run db:init --prefix server -- --dry-run
# Apply missing indexes (explicit)
npm run db:init --prefix server -- --apply

# Production-safe career-node bootstrap (explicit DB-name guard)
npm run db:bootstrap --prefix server -- --dry-run --database-name <db_name>
npm run db:bootstrap --prefix server -- --confirm --database-name <db_name>

# Retention / reconciliation (dry-run first)
npm run purge-expired --prefix server -- --dry-run
npm run purge-expired --prefix server
npm run reconcile-account-deletions --prefix server -- --dry-run
npm run reconcile-account-deletions --prefix server
```

## 6. Remaining risks / limitations

- No real infrastructure provisioned; no live DNS/TLS/domain configured.
- No MongoDB backup/restore tool drill executed here.
- In-memory API/AI rate limits and generation cache are single-process only; multi-instance deployment needs shared limiter/cache strategy.
- `/api/ready` performs DB checks (including tx probe) and should be used as readiness probe, not high-frequency liveness probe.
- Session/AI usage TTL rely on MongoDB TTL indexes (eventual cleanup timing).
- Server dev-dependency audit reports 2 moderate nodemon/minimatch issues (non-runtime).
- Public-launch governance blockers remain unresolved: age assurance/parental consent/legal review, provider-side retention/DPAs, and privacy-review signoff.
