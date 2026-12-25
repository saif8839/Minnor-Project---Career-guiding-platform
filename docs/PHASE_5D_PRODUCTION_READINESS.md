# Phase 5D Production Readiness Audit

- **Project:** PathFinder 2.0 (CareerPath UI)
- **Branch:** `pathfinder-v2`
- **Baseline commit:** `2efa016f912b7672e0fa69d8f795a07196af3e98`
- **Audit date:** 2026-12-25
- **Phase 5D.1 remediation date:** 2026-12-25 (working tree, uncommitted; HEAD unchanged)
- **Scope:** production configuration, deployment architecture, database readiness, outstanding security release checks, end-to-end browser smoke, fresh regression/audit evidence, and release documentation
- **Mode:** audit/remediation evidence only. No commit/push/deploy was performed, no stash was applied or popped, no production data or credentials were accessed, and no Phase 6 work was started.
- **Final decision:** **NO-GO for production release.** Confirmed code blockers B1-B5 are remediated in the working tree with deterministic tests and rerun probes/browser smoke, but legal/privacy/consent and production-operations gates remain open.

## 1. Executive summary

The baseline automated regression suite is healthy and ordinary browser flows work end to end. Core controls remain in place: hashed/rotating refresh tokens in an HttpOnly cookie, server-side session and guest-capability expiry checks, sanitized error responses, MongoDB-backed AI quotas, explicit production configuration validation, disabled-by-default mentorship, and a real privacy notice.

Phase 5D.1 remediated the five confirmed release blockers in the working tree:

1. **B1 (High, fixed in code; tightened):** AI search/expansion input is sanitized and generated content is screened before persistence. New generated nodes are stored as **pending/unreviewed** (`reviewStatus: pending`, screened `safetyStatus`) and are **not public by exact ObjectId, search, category browse, or skill matching**. Broad public exposure requires explicit operator approval (`audit-generated-nodes --approve`) after review; quarantine remains non-destructive (`--quarantine`). Generation responses return a scoped, signed, short-lived node-access capability (`X-Node-Access`) only for the specific returned pending node IDs so the active workflow can continue; it is not a user auth token and does not make nodes broadly public. Unreviewed legacy generated records remain fail-closed. No existing generated node is auto-approved.
2. **B2 (Medium, fixed in code; hardened):** Production account deletion and owned AI summary persistence use MongoDB transactions and contend on the same `AccountTombstone` lifecycle document (guarded write). AI runs outside the transaction; deletion atomically removes account-owned records and revokes sessions. Production startup fails closed if transactions are unsupported (no silent fallback). Standalone Mongo is explicit dev-only fallback with idempotent reconciliation (`npm run reconcile-account-deletions`).
3. **B3 (Low/Medium, fixed in code):** translation persistence uses a conditional update requiring the same existing authorized report and matching `contentVersion`; deleted/changed/unauthorized reports return sanitized 404 with no stale content and no resurrection.
4. **B4 (Medium, fixed in code):** List view auto-loads stored children for the active branch (including single-node starting paths and restored paths) through the existing cached/deduped `fetchChildren` action, without AI generation.
5. **B5 (Low, fixed in code):** AI quota exhaustion responses now include an accurate integer-second `Retry-After` header while keeping the existing sanitized 429 body.

Remaining NO-GO reasons are release-governance/operations blockers (not fixed by 5D.1): parental consent, age assurance, consent wording and wider legal review remain unresolved; production still lacks dedicated health/readiness endpoints, graceful shutdown, request logging/monitoring, a production-safe seed/bootstrap path, automated index bootstrap/verification, a purge scheduler, and shared multi-process rate limiting. Free hosting tiers remain non-production.

## 2. Baseline and fresh regression evidence

Baseline verified:

- Branch `pathfinder-v2`, HEAD `2efa016f912b7672e0fa69d8f795a07196af3e98` (unchanged).
- `stash@{0}` left untouched.
- Local tooling: Windows/PowerShell, Node `v25.6.0`, npm `11.8.0`. Production target should use Node 22/24 LTS.

Fresh Phase 5D.1 verification (after code/test/doc edits):

| Check | Command | Result |
| --- | --- | --- |
| Server tests | `npm test --prefix server` | **114 passed, 0 failed**, exit 0 |
| Client tests | `npm test --prefix client` | **105 passed, 0 failed**, exit 0 |
| Client lint | `npm run lint --prefix client` | exit 0 |
| Production build | `npm run build --prefix client` | exit 0 |
| Whitespace/conflict check | `git diff --check` | no trailing-whitespace/conflict-marker errors reported |

Phase 5D probes rerun against the working tree (isolated temp MongoMemoryServer, stubbed AI, no real user/prod data):

| Probe | Result |
| --- | --- |
| `phase5d-probe.js` B1-B4 | PASS: account-delete vs in-flight summary returned 401 with no `summaryId` and 0 orphan summaries; report-delete vs translation returned 404 with no content/resurrection; PII query did not expose PII in search/single/children/explore/interest; guest capability expiry/delete behaved as expected |
| `phase5d-probe2.js` B1 skills | PASS: `/skills/matches` 200, `/skills/discover` 200, neither exposed PII job |
| `phase5d-probe3.js` B5 + controls | PASS: first generate 200, second 429 `AI_QUOTA_EXCEEDED` with sanitized body and `Retry-After` header, provider calls unchanged (1), stored search/explore still 200, missing node 404, mentorship 404 disabled |

Browser smoke rerun: `node C:\Users\LAPTOP WORLD\AppData\Local\Temp\opencode\phase5d-browser-smoke.mjs` (isolated MongoMemoryServer + mocked AI, real headless Chrome, no live provider calls) => **58/58 assertions passed**, including List view displaying children after graph-path selection/list switch, guest/owned report flows, translation cache/restore, deletion, auth, privacy, 404, mentorship disabled, mobile layout, and bounded mocked AI calls.

Dependency audit evidence from Phase 5D remains unchanged by 5D.1 code edits (no dependency changes): root/client production 0; server `--omit=dev` 0, server dev chain has 2 moderate advisories in nodemon/minimatch.

## 3. Production configuration review

No production configuration model was changed by 5D.1 except adding the non-destructive audit command (`npm run audit-generated-nodes --prefix server`, read-only by default). Existing Phase 5D configuration findings remain valid:

- Server runtime requires explicit production config (`NODE_ENV`, strong `JWT_SECRET`, exact `CLIENT_URL`, explicit DB name in `MONGO_URI`, safe cookie/proxy settings).
- `autoIndex`/`autoCreate` remain disabled in production; startup warns/disables generation when the generated-sibling unique index is missing.
- No `/health` or `/ready` endpoint, no graceful shutdown, no structured request logging/monitoring.
- In-memory rate limits and in-memory AI cache are per-process; MongoDB-backed AI quota is shared.
- Mentorship remains disabled by default.

## 4. Deployment architecture recommendation and cost estimate

Unchanged from Phase 5D. Preferred low-cost same-origin VPS + Caddy/nginx reverse proxy serving SPA and `/api`; managed alternative Cloudflare Pages + paid Render API on same-site subdomains. Do not use free compute for production. Atlas Free is not production-grade. Rough planning totals remain ~$13-$41/mo (same-origin VPS + Atlas Flex + domain) or ~$14-$63/mo (Pages + paid Render + Atlas Flex + domain), excluding AI usage/taxes/extra bandwidth; verify before purchase.

## 5. Database readiness findings

Phase 5D.1 adds one additive collection/model:

| Collection | Index / purpose |
| --- | --- |
| `accounttombstones` | `_id` = deleted user id (default Mongo unique `_id` index). Durable deletion marker used to prevent in-flight report persistence from recreating personal data after account deletion. Additive metadata only; no PII stored. |

Existing required indexes remain required (users unique email, sessions indexes/TTL, summaries indexes, nodes text + parent/label + unique partial `generatedKey`, aiusages TTL). Production still needs explicit index creation/verification and an approved production-safe seed/bootstrap path.

Generated-node PII audit/quarantine procedure (non-destructive, no prod data touched by this audit):
- Dry-run audit: `npm run audit-generated-nodes --prefix server`
- Quarantine dry-run: `npm run audit-generated-nodes --prefix server -- --quarantine <id>[,<id>...]`
- Quarantine apply (additive metadata only): `npm run audit-generated-nodes --prefix server -- --quarantine <id>[,<id>...] --confirm`
- The script never deletes/edits node content, never prints node text/PII, and only sets quarantine metadata for matching generated nodes.

## 6. Outstanding security release checks

| # | Release check | Result | Evidence / notes |
| --- | --- | --- | --- |
| 1 | Account deletion racing in-flight AI report persistence | **PASS in working tree (hardened)** | Mongo transactions used in production for deletion and owned-summary persistence; both contend on same `AccountTombstone` guard doc. AI stays outside transaction. New replica-set tests (6/6) cover tx-capable support, no silent fallback in production mode, delete-vs-in-flight summary, both orderings, interrupted-cleanup reconciliation. Phase 5B2 lifecycle regression passes (9/9). Probe1 rerun: delete 204, user gone, summary 401, no `summaryId`, 0 orphan summaries. |
| 2 | Report deletion racing Hindi translation persistence | **PASS in working tree** | Translation persistence now requires existing authorized report + matching `contentVersion`; lost race returns 404. New tests cover delete during in-flight translation, version change during translation, guest-capability expiry during translation, and concurrent translation dedupe. Probe2 rerun: delete 204, count 0, translate 404/no content, no resurrection. |
| 3 | Personal information entering public AI-generated career nodes | **PASS (tightened) in working tree; operational review still required** | PII sanitizer blocks obvious identifiers/names; generated search/expansion writes sanitized and stores new nodes as pending/unreviewed (no auto-approval). Pending generated nodes are not public by exact ObjectId/search/category/skill matching; scoped signed `X-Node-Access` capability allows only specific generation-workflow IDs. Audit CLI supports explicit `--approve`/`--quarantine` (non-destructive, ID-only metadata). Probe3 rerun shows no PII exposure; probe2 updated for scoped pending-node policy and passes (PII assertions retained). New tests cover pending-not-public, capability-gated reads, approval/quarantine audit ops, and metadata redaction. Residual risk: heuristic detection only; human review required before approval. |
| 4 | Account/report deletion end to end | **PASS for covered flows; broader staging recheck still required** | Browser smoke passed guest/owned delete and account deletion flows; probe confirms no orphan report on race. Shared nodes remain intentionally preserved. |
| 5 | Guest report capability auth and expiry | **PASS** | Probe4 still passes; browser smoke passed guest token/hash/expiry/delete flow. Translation expiry during in-flight request now returns 404 with no persisted leak. |
| 6 | AI quota exhaustion and client recovery | **PASS** | Probe3 rerun shows 429 `AI_QUOTA_EXCEEDED`, sanitized body, `Retry-After` present, provider calls unchanged, stored search/explore still work. Server tests assert Retry-After header integer seconds and unchanged body across generators. |
| 7 | Mentorship endpoints inaccessible when disabled | **PASS** | Probe3 and browser smoke confirm 404 `MENTORSHIP_DISABLED` and no mentorship UI/routes. |
| 8 | Privacy notice, parental consent, age assurance, legal review | **FAIL - unresolved blocker** | Unchanged. No age gate/assurance; parental consent, consent wording, children's-data handling, provider-log/backup/privacy review remain unresolved. |
| 9 | List view auto-load for single-node starting-point path | **PASS in working tree** | `shouldAutoLoadBranch` helper + Tree effect loads stored children in List view for active branch after restore/self-written URL settles; uses existing cached/deduped `fetchChildren` only (no AI). Client unit tests added; browser smoke passed List view display after graph-path/list switch. |

### Remaining risks / follow-up

- PII detection is heuristic and fail-closed for reviewed generated records only; run the audit script against real stored generated nodes in an approved isolated/staging environment before any production exposure.
- Explore interest total/count is computed before read-time sanitization; a node that becomes unsafe at read time can be omitted from items while total remains unchanged. This is conservative for safety but can produce minor pagination/count drift; consider count-after-sanitization follow-up if needed.
- Legal/consent/age-assurance and production-ops gates remain open (section 7-10 of checklist).
- No dependency upgrades were performed in 5D.1.
