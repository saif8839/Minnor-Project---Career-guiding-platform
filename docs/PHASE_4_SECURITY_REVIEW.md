# Phase 4 Security and Dependency Remediation

Branch `pathfinder-v2`, baseline `a526324`. This phase applied only the
security, configuration, dependency and cleanup work from the Phase 4A review.
There was no UI redesign, schema migration, production database change,
deployment, commit or push.

## Findings addressed

### Configuration hardening

- **Production database target:** `server/config/database.js` now validates
  `MONGO_URI` with `databaseTarget()` in production. A URI without an explicit
  database name is rejected before connecting. Development still refuses to use
  the same host/database as `MONGO_URI`, and tests still accept only a temporary
  loopback URI.
- **JWT secret:** `server/config/runtime.js` validates `JWT_SECRET` before the
  server listens. Missing, blank, shorter-than-32-character, low-variety and
  known example secrets are rejected.
- **CLIENT_URL:** production requires an exact http(s) origin without
  credentials, path, query or hash. Non-production remains optional.
- **Startup diagnostics:** `server/index.js` prints configuration messages only
  for `ConfigurationError`; other failures keep the generic database/startup
  message. Secret values are never included.
- **Environment documentation:** `server/.env.example` and `README.md` describe
  the required database name, strong JWT secret and production client origin.

### Authorization hardening

- **HS256 pinned:** `server/routes/auth.js` signs with `algorithm: 'HS256'`;
  `server/middleware/authMiddleware.js` verifies with
  `algorithms: ['HS256']`. Existing tokens are HS256-compatible.
- **Mentor projection:** `server/routes/experts.js` returns only public mentor
  fields. The mentor account `userId` is removed and replaced with the boolean
  `isMentorUpload` so the directory can keep its
  "Approved mentor upload" label. Upload responses use the same public shape.
- Mentor approval and upload authorization are unchanged: uploads still
  require `role: expert` and `expertStatus: approved`.
- Guest access to exploration, summaries and mentor browsing is unchanged.
- The client uses the server-provided boolean in
  `client/src/utils/expertProfile.js`; no client consumer requires the account
  identifier.

### Dependency remediation

`npm audit fix` was run separately at the root, in `client` and in `server`.
No `--force` was used, no overrides were added, and no major versions were
introduced. Direct dependency ranges were unchanged except moving
`mongodb-memory-server` to `devDependencies`.

Selected before/after versions:

| Workspace | Package | Before | After |
| --- | --- | --- | --- |
| root | `shell-quote` | 1.8.3 | 1.12.0 |
| client | `axios` | 1.16.0 | 1.22.0 |
| client | `react-router` / `react-router-dom` | 7.14.2 | 7.18.8 |
| client | `vite` | 8.0.10 | 8.4.5 |
| client | `postcss` | 8.5.14 | 8.5.35 |
| client | `nanoid` | 3.3.12 | 3.3.20 |
| client | `source-map-js` | 1.2.1 | 1.3.0 |
| client | `@babel/core` | 7.29.0 | 7.29.21 |
| client | `cross-spawn` | 7.0.6 | 7.1.2 |
| client | `browserslist` | 4.28.2 | 4.30.0 |
| client | `baseline-browser-mapping` | 2.10.27 | 2.11.46 |
| client | `brace-expansion` | 5.0.5 | 5.1.6 |
| client | `minimatch` | 10.2.5 | 11.0.20 |
| client | `semver` | 6.3.1 | 6.3.2 |
| client | `zod` | 4.4.3 | 4.6.7 |
| client | `eslint` | 10.3.0 | 10.17.0 |
| client | `@eslint/config-array` | 0.23.5 | 0.23.7 |
| client | `follow-redirects` | 1.16.0 | 1.16.3 |
| client | `form-data` | 4.0.5 | 4.0.7 |
| server | `mongoose` | 9.6.1 | 9.13.6 |
| server | `mongodb` | 7.2.0 | 7.9.1 |
| server | `body-parser` | 2.2.2 | 2.4.0 |
| server | `proxy-addr` | 2.0.7 | 2.0.8 |
| server | `qs` | 6.15.1 | 6.17.2 |
| server | `protobufjs` | 7.6.0 | 7.6.6 |
| server | `ws` | 8.20.1 | 8.23.4 |
| server | `semver` | 7.7.4 / 6.3.1 | 7.8.6 / 6.3.2 |
| server | `follow-redirects` | 1.16.0 | 1.16.3 |
| server | `minimatch` | 10.2.5 | 10.2.6 (still advisory-covered) |
| server | `brace-expansion` | 5.0.5 | 5.1.6 (still advisory-covered) |

`express` remained at 5.2.1 and `@google/genai` at 2.4.0; their affected
transitive packages were patched within the existing semver ranges. React Flow
was not upgraded.

### Repository cleanup

- `mongodb-memory-server@^11.1.0` moved from `dependencies` to
  `devDependencies`. Every lockfile entry for it is marked dev, and
  `npm ls --omit=dev mongodb-memory-server` is empty.
- Confirmed-unused scratch files were removed:
  `server/test_models.js`, `server/list_models.js`, `server/test_summary.js`,
  `server/scratch_mongoose.js` and the root `req.json` fixture. Development
  utilities `server/seed.js` and `server/scripts/approve-expert.js` remain.

### Gemini scope

The Gemini integration, model selection, sanitized error mapping and summary
fallback were preserved. Mocked AI tests pass. No live Gemini request was made,
and no API key was read, printed, rotated or changed. Live HTTP 401 diagnosis
remains deferred to Phase 4C.

## Vulnerability counts

| Workspace | Audit | Before | After |
| --- | --- | --- | --- |
| root | `npm audit` | 1 critical | **0** |
| root | `npm audit --omit=dev` | 0 | **0** |
| client | `npm audit` | 19 (1 low, 5 moderate, 11 high, 2 critical) | **0** |
| client | `npm audit --omit=dev` | 9 (8 high, 1 critical) | **0** |
| server | `npm audit` | 12 (4 moderate, 5 high, 3 critical) | **2 moderate** |
| server | `npm audit --omit=dev` | 9 (2 moderate, 4 high, 3 critical) | **0** |

## Remaining advisories

Only the server's development tooling remains:

- `minimatch@10.2.6` via `nodemon@3.1.14`
- `GHSA-g3hv-75wg-m249` and `GHSA-c859-jr93-m5j4`, moderate
- Practical relevance: developer file-watching globs only. It is not present
  in a production install (`npm audit --omit=dev` reports zero), and no
  untrusted glob input is passed to it.
- `npm audit fix --force` would install `nodemon@3.1.11`, a downgrade/breaking
  change, so it was not run. No override was added. Revisit when nodemon ships
  a fixed dependency.

## Regression results

| Check | Result |
| --- | --- |
| Client tests | **57/57 passed** |
| Server tests | **47/47 passed** |
| Client lint | Passed |
| Production build | Passed |
| `git diff --check` | Clean (only Git LF/CRLF notices) |

Production build: lazy `CareerGraph` chunk **192.14 kB raw / 62.18 kB gzip**;
main entry **434.45 kB / 137.46 kB gzip**.

Browser smoke against a restarted development stack verified:

- Guest exploration, branch expansion and backtracking.
- Shared-path restoration by direct URL and after refresh.
- Graph/List switching with the same selected path.
- Summary generation and "Continue exploring" restoring the exact path.
- No AI POST during restore, refresh, backtracking or view switching; the only
  POST observed was the explicit summary request.
- Public mentor browsing shows `isMentorUpload` and no `userId`.

Configuration tests cover valid and invalid production URIs, missing/weak/example
JWT secrets, invalid client origins, and production `CLIENT_URL` requirements.
Existing registration, login, JWT, mentor approval, upload, graph, path-sharing
and summary suites all pass.

## Configuration changes required from the developer

- Keep a unique `JWT_SECRET` of at least 32 varied characters in the ignored
  `server/.env`. The local secret present during this run passed startup
  validation; it was not read or printed.
- Ensure production `MONGO_URI` includes an explicit database name.
- Set `CLIENT_URL` to the exact production frontend origin.
- After pulling these dependency changes, run `npm ci` in the root, `client`
  and `server` to match the updated lockfiles.

## Deferred deployment concerns

- The `nodemon`/`minimatch` development-only advisory remains until an upstream
  non-breaking fix exists.
- Live Gemini HTTP 401 diagnosis and credential verification belong to Phase 4C.
- Rate limits remain per server process; multi-replica deployments need edge or
  shared-store limits.
- Bearer tokens remain in `localStorage`; a restrictive frontend CSP is still a
  host-level deployment responsibility.
- Graceful shutdown, readiness checks, an `engines` declaration and SPA fallback
  configuration remain deployment follow-ups.
- Production index creation and the full deployment manifest were not part of
  this phase.
