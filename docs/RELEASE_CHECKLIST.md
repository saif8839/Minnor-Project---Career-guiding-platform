# Production Release Checklist

- **Project:** PathFinder 2.0 (CareerPath UI)
- **Branch / baseline:** `pathfinder-v2` @ `2efa016f912b7672e0fa69d8f795a07196af3e98`
- **Checklist date:** 2026-12-25
- **Phase 5D.1 remediation:** 2026-12-25 (working tree, uncommitted; HEAD unchanged)
- **Current release decision:** **NO-GO** (B1-B5 remediated in working tree; legal/privacy/consent and production-ops gates remain open)
- **How to use:** every unchecked item below is an open gate until an owner completes it with evidence. Checked items are verified for the working-tree remediation only; re-verify after merge/release artifact build. Do not deploy, announce, or start Phase 6 from this baseline without explicit approval.

## Phase 5F controlled staging gate (2026-12-27)

- [x] Local baseline `ba9e4d4`, `pathfinder-v2`; GitHub push permission verified. Server 126/126, client 105/105, client lint/build and diff check passed.
- [x] Staging gate approved and implemented locally. Tests exercise anonymous rejection, the liveness exception, credential replacement, cookie/capability forwarding, fail-closed configuration, CSRF and rate limiting. Vite build checked for gate material.
- [x] Verified Hobby Preview protection, four branch-scoped Preview variables, isolated Render Free service (auto-deploy off) and server-side staging proxy credential.
- [x] Atlas M0 `careerpath_staging`: checked transaction support, 11 required secondary indexes, 60 fixtures and all parent links. Restored to `careerpath_staging_restore_5f`; the fixture graph and all 16 index definitions matched.
- [x] Pushed `pathfinder-v2`; deployed runtime `695f277e24baa030ada86f278584ebc31a183994` to both hosts. Protected frontend: `https://careerpath-v2.vercel.app` (shortened alias; Render `CLIENT_URL` updated to match) with `https://minnor-project-career-guiding-pla-git-a9aef6-saif8839s-projects.vercel.app` as the branch alias. Public health 200, authorized readiness 200, anonymous preview requests redirect to Vercel sign-in, direct unauthorized API requests 403.
- [x] Completed hosted browser/HTTP checks (including real Chrome Graph/List, mobile 390×844, session reload restore, scoped discovery, live Groq report/Hindi/cache/quota, deletion and `no-store`) and recorded evidence in the [Phase 5F deployment record](PHASE_5F_FREE_HOSTING_DEPLOYMENT.md). After demo feedback the staging AI quotas were raised to user 25 / guest 15 / global 40 (24h), stale synthetic staging counters cleared, and live guest node generation re-verified 200.
- [x] **2026-12-29 owner direction:** staging frontend opened publicly for demonstration. Vercel project `ssoProtection` set to `null`; `https://careerpath-v2.vercel.app/` and `/tree` return 200 signed-out. Direct Render backend still returns 403 without the proxy credential; exact-origin checks remain bound to the short alias; guest quota raised to 40 (global 40, user 25), staging counters cleared, Render redeployed pinned at `6a94447`. **Staging ready for public demo; production release decision remains NO-GO.**

## 1. Release decision and sign-off

- [ ] **GO decision recorded** by the accountable product/engineering/legal owner (name, date, release commit).
- [x] Baseline branch/commit verified: `pathfinder-v2`, `2efa016f912b7672e0fa69d8f795a07196af3e98`.
- [x] Audit/remediation constraint honored: no commit/push/deploy, no stash apply/pop, no production data access, no credentials exposed.
- [x] Confirmed code blockers B1-B5 remediated in working tree with deterministic tests and rerun probes/browser smoke.
- [ ] All remaining blockers in sections 2-4 closed and evidenced.
- [ ] Staging deployment of the exact release artifact passes section 7 on HTTPS with the production build.
- [ ] Production env/secrets, database, indexes, backups, monitoring and rollback ready (sections 5-10).
- [ ] Final fresh regression commands pass on the release commit/artifact.

**Sign-off:** Release manager: ____________________  Date: __________

Security/privacy owner: ____________________  Date: __________

Legal/consent owner: ____________________  Date: __________

## 2. Blocking defects

- [x] **B1 (High, privacy) PII in public AI-generated nodes fixed in working tree.** Search input and AI-generated node content are sanitized before persistence; search/expansion content is treated as untrusted; public read/search/explore/children/skills/summary paths use sanitized fail-closed public-node policy; unreviewed/quarantined generated nodes are hidden; legacy unmarked nodes preserved. Non-destructive `audit-generated-nodes` script added (read-only default, explicit confirm to quarantine metadata only). Evidence: new `server/tests/phase5d1Privacy.test.js`; rerun `phase5d-probe.js`/`phase5d-probe2.js`; browser smoke 58/58. **Remaining:** run audit script in approved isolated/staging environment against real stored generated nodes before release; legal/privacy review still open.
- [x] **B2 (Medium, integrity/privacy) Account deletion vs in-flight report fixed in working tree.** Durable `AccountTombstone` marker written before cleanup; summary checks account liveness before AI work and before/after create; no DB transaction held during AI call; compensating delete removes own orphan if deletion wins. Evidence: new deterministic tests in `phase5b2DataPrivacy.test.js`; rerun `phase5d-probe.js`.
- [x] **B3 (Low/Medium, hardening) Report deletion vs in-flight translation fixed in working tree.** Translation persists only with conditional update matching existing authorized report + same `contentVersion`; no upsert/resurrection; stale/missing/deleted/version-mismatch returns sanitized 404. Evidence: new tests in `summaryTranslation.test.js`; rerun `phase5d-probe.js`.
- [x] **B4 (Medium, functional) List view single-node starting point fixed in working tree.** List view auto-loads stored children for active branch (including single-node starting paths/restored paths) via existing cached/deduped `fetchChildren`; no AI generation. Evidence: `client/tests/treeAutoLoad.test.mjs`; browser smoke List view assertion passed.
- [x] **B5 (Low, UX) Quota 429 recovery hint fixed in working tree.** `Retry-After` integer seconds included for `AI_QUOTA_EXCEEDED`; sanitized body unchanged; DB-backed quota/rate limits unchanged. Evidence: `phase5b2Quota.test.js` assertions; rerun `phase5d-probe3.js`.
- [ ] Full account/report deletion e2e re-run on staging/release artifact after merge, including generated-node/PII behavior and backup implications.

## 3. Legal, privacy and consent gates (unresolved - blocking)

- [ ] Parental/guardian consent flow for minors defined, reviewed and implemented (or age-restricted access lawfully decided).
- [ ] Age assurance / age gate decided and implemented or explicitly legally cleared; current app has none.
- [ ] Consent wording, purpose limitation, AI processing disclosure and provider data-use terms reviewed and approved.
- [ ] Wider legal/privacy review closed (privacy notice currently states legal review is open); children's privacy, retention, deletion and international transfer/provider-log handling addressed.
- [ ] Data retention policy approved for accounts, owned reports, guest reports, sessions, AI usage counters, generated nodes, provider logs and backups.
- [ ] Privacy notice updated to match final behavior (including mentorship disabled state, AI processing, cookies, retention/deletion, age/consent, backups).
- [ ] Data subject/account deletion runbook including backups, provider logs and shared nodes approved.
- [ ] AI guidance disclaimer/unverified guidance wording reviewed.

## 4. Security release checks (re-verify on final release artifact)

- [x] Account deletion racing in-flight AI report persistence - deterministic probe/test: no orphan report, no personal data retained. (Working-tree evidence; reverify on release artifact.)
- [x] Report deletion racing Hindi translation persistence - no resurrection and no misleading success. (Working-tree evidence.)
- [x] PII-to-public-node path closed across confirmed search, single node, children, category/interest explore, matches, discover, and summary-input public paths; fail-closed policy for unreviewed generated records; non-destructive audit/quarantine script available. (Working-tree evidence; staging data audit still required.)
- [x] Account deletion end to end for covered flows: user, sessions, owned summaries/translations, account-owned experts, quota counters/cookie cleared; client state cleared. (Working-tree/browser evidence.)
- [x] Report deletion end to end: guest (capability token) and owned (session) delete 204, DB records removed; unauthorized/wrong/expired tokens 404.
- [x] Guest report capability: raw token never stored in DB, hash + expiry stored, fragment/sessionStorage-only client handling, expiry enforced for GET/translate/DELETE, expired translate makes no provider call.
- [x] AI quota exhaustion: 429 `AI_QUOTA_EXCEEDED` sanitized (no query/provider text), `Retry-After` included, provider calls not consumed on cache/shared hits; stored search/explore remain available; client recovery copy/state verified.
- [x] Mentorship disabled by default: `GET /api/experts`, `POST /api/experts/upload`, `POST /api/auth/request-expert` return 404 `MENTORSHIP_DISABLED`; UI hides mentorship nav/signup role; `/experts` and `/upload` redirect; no network access.
- [ ] Auth/session: access token memory-only, refresh cookie `HttpOnly` + `Secure` (production) + `SameSite=Lax` + `Path=/api/auth`, rotation/grace/replay revocation, logout clears state and old access token rejected, refresh restore works, CSRF header/Origin checks active. (Existing tests/browser smoke pass; reverify on staging HTTPS.)
- [ ] CORS/Origin allowlist exact (`CLIENT_URL`, no wildcard); unexpected Origin 403 `ORIGIN_DENIED`; only allowed methods/headers.
- [ ] Errors/logs sanitized: no raw provider text, prompts, query PII, passwords, tokens, cookies or secrets in API errors or logs.
- [ ] Rate limits/quotas configured for provider plan; note API/auth/AI rate limits are per-process, quotas shared via MongoDB.
- [ ] Dependency audits reviewed: no production vulnerabilities; dev-only advisories accepted or resolved.

## 5. Environment and secrets checklist

### 5.1 Server

- [ ] `NODE_ENV=production` explicitly set by host.
- [ ] `PORT` set/confirmed; `HOST=127.0.0.1` if behind same-host proxy.
- [ ] `MONGO_URI` set with explicit database name; least-privilege DB user; network access restricted. `DEV_MONGO_URI` unset in production.
- [ ] `JWT_SECRET` unique random >= 32 chars, >= 8 distinct chars, not an example; stored only in secret store.
- [ ] `CLIENT_URL` exact HTTPS SPA origin.
- [ ] `AI_PROVIDER` explicitly chosen; matching server-side API key configured and tested; no fallback assumed.
- [ ] `COOKIE_SAME_SITE=lax` (default) for same-site architecture; `COOKIE_SECURE` not false; HTTPS enforced.
- [ ] TTL/quota/rate-limit values confirmed.
- [ ] `TRUSTED_PROXY_IPS` explicit proxy IPs only if behind proxy.
- [ ] `ENABLE_MENTORSHIP` unset/false.

### 5.2 Client build

- [ ] `VITE_API_URL=/api` (same-origin proxy) or `https://api.<domain>/api`; no trailing-slash surprise.
- [ ] `VITE_ENABLE_MENTORSHIP=false`.
- [ ] No API keys, JWT secrets, DB credentials or sensitive values in any `VITE_*` variable.

### 5.3 Secrets hygiene

- [ ] `.env` files ignored and not in git/build/logs/screenshots/tickets/docs.
- [ ] Secret-store access least-privilege; rotation procedure documented.

## 6. Required database indexes

- [ ] Verify/create all existing required indexes (users, sessions, summaries, nodes text + parent/label + unique partial `generatedKey`, aiusages TTL).
- [ ] Verify `accounttombstones` `_id` index exists (default) after first deployment/use.
- [ ] Index verification output archived; startup logs show no missing-index warning.
- [ ] No destructive migrations.

## 7. Deployment gates

- [ ] Architecture chosen and documented (same-origin preferred). No free compute for production.
- [ ] HTTPS/domain/DNS configured; HTTP redirects to HTTPS.
- [ ] SPA fallback and static-host CSP/security headers configured and validated.
- [ ] `/api/*` proxy preserves prefix.
- [ ] Production-safe seed/bootstrap path exists and is approved.
- [ ] Index bootstrap run and verified.
- [ ] Dedicated health/readiness gap addressed or explicit exception approved.
- [ ] Graceful shutdown/SIGTERM handling addressed or accepted.
- [ ] Staging smoke on exact artifact passes.

## 8. Monitoring and maintenance gate

- [ ] Uptime checks configured.
- [ ] Alerts configured for 5xx/429 spikes, DB/connectivity, backup/purge failures, abnormal AI usage.
- [ ] Logging reviewed for sanitization.
- [ ] AI provider usage/quota monitored; no paid billing enabled without approval.
- [ ] Cost alerts/budget approved.

## 9. Retention and deletion gate

- [ ] Guest report purge scheduled and monitored.
- [ ] Account/report deletion runbook approved and tested on staging.
- [ ] Generated-node audit/quarantine runbook approved; audit run before release.
- [ ] Provider logs/retention and backup copies included in privacy/retention policy.

## 10. Backup and rollback gate

- [ ] Backups scheduled and restore drill completed into isolated DB.
- [ ] Rollback plan rehearsed.
- [ ] Backup-restored deleted data/privacy handling documented.

## 11. Final regression evidence (fresh at release commit)

- [x] `npm test --prefix server` - Phase 5D.1 working tree: 114 passed, 0 failed.
- [x] `npm test --prefix client` - Phase 5D.1 working tree: 105 passed, 0 failed.
- [x] `npm run lint --prefix client` - exit 0.
- [x] `npm run build --prefix client` - exit 0.
- [x] `git diff --check` - no trailing-whitespace/conflict-marker errors reported.
- [x] Phase 5D probes rerun: `phase5d-probe.js`, `phase5d-probe2.js`, `phase5d-probe3.js` pass.
- [x] Browser smoke rerun (isolated harness): 58/58 pass.
- [ ] `npm audit --omit=dev --json` for root/client/server re-verified at release commit.
- [ ] Staging smoke evidence recorded.

## 12. Known limitations

- AI guidance is unverified; provider availability/limits vary.
- PII detection is heuristic defense-in-depth; run audit/quarantine before release and monitor.
- Explore interest total/count may drift conservatively if a read-time-sanitized node is omitted (safety over exposure).
- No dedicated `/health`/`/ready`, graceful shutdown, structured request logging/monitoring, production-safe seed bootstrap, index automation, or built-in purge scheduler.
- Rate limits and AI generation cache are per process; quotas shared via MongoDB.
- Legal/consent/age-assurance gates remain unresolved (blocking).
- Shared career nodes survive account deletion by design.
- Backup/provider logs outside app deletion; backup retention must be governed.

## 13. GO/NO-GO

- [ ] **All remaining sections 3 and operational gates approved and complete.**
- [x] **Current decision: NO-GO.** B1-B5 remediated in working tree with passing tests/probes/browser smoke, but legal/privacy/consent and production-operations gates remain open.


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
