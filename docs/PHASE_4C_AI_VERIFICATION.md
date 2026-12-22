# Phase 4C — Gemini Integration Verification

Branch `pathfinder-v2`, baseline `22c6904`. This phase verified Gemini
configuration and failure handling and ran the final regression checks. No UI
redesign, new feature, dependency upgrade, production database access, commit,
push or deployment was performed. No credential was read, printed, rotated or
modified; all key diagnostics reported classification only.

## 1. Confirmed cause of the authentication failure

The configured credential is rejected by the Gemini API itself. This is not an
SDK, endpoint or header mismatch.

Checks performed:

- **Environment loading:** `server/index.js` calls `dotenv.config()` before
  starting the server, and the local server scripts run with `server` as the
  working directory. `server/.env` is ignored by `server/.gitignore`. The
  variable is loaded from that ignored file at process start; environment or
  `.env` changes take effect only after a server restart.
- **Credential presence and format:** `GEMINI_API_KEY` is present in
  `server/.env`, non-empty, unquoted, has no leading/trailing or internal
  whitespace, is not a known placeholder/example value, and is 53 characters
  long with a format consistent with Google AI Studio's newer authorization-key
  format. It was not printed or exposed.
- **Model:** `GEMINI_MODEL` is not set in `server/.env`, so the integration uses
  the documented default alias `gemini-flash-latest`. That alias remains listed
  in the current official model documentation.
- **SDK and endpoint:** Installed `@google/genai` is `2.4.0`. The integration
  uses `new GoogleGenAI({ apiKey })` and `ai.models.generateContent`, which the
  current official documentation explicitly says remains fully supported (new
  code is encouraged to use Interactions, but migration is not required). The
  default Gemini Developer API endpoint is
  `generativelanguage.googleapis.com`, and both the installed SDK and the latest
  published SDK (`3.12.0`, inspected only in a temporary directory, not
  installed) send the key through the documented `x-goog-api-key` header. No SDK
  or dependency upgrade was made.
- **Live authentication probe:** Read-only `models.list` requests (no content
  generation, no billable inference) were sent using the documented header
  against both `v1beta` and `v1`. Both returned HTTP `401 UNAUTHENTICATED` with
  reason `ACCESS_TOKEN_TYPE_UNSUPPORTED` and message "API key not valid. Please
  pass a valid API key." No provider response contained the credential. Sending
  the same value as a bearer token instead returned `API_KEY_SERVICE_BLOCKED`,
  confirming the value is not accepted as a Gemini API key either way.
- **Interpretation:** The key is invalid, revoked, deleted, blocked, restricted
  incorrectly, or otherwise not an active Gemini API credential accepted for the
  Generative Language API. The exact account-side state (key type, project
  binding, restrictions, or leak/blocked status) can only be checked in Google
  AI Studio / Google Cloud console and was not guessed.

Because the credential is rejected, live verification was stopped as required.
No inference request was attempted and no billable test was run.

### What the developer must configure privately

In Google AI Studio (`https://aistudio.google.com/apikey`):

1. Check the existing key's status and type; if it is invalid, blocked, deleted
   or bound to an unavailable project, create a private development Gemini API
   key (or repair the project/key binding).
2. Ensure the associated Google Cloud project has the Generative Language API
   enabled and is allowed to use the Gemini API tier being used.
3. If using an authorization key, confirm it is active. Newly created
   authorization keys can take up to about one minute to activate before
   returning `401`.
4. Update only the ignored `server/.env` with the new private development key.
   Do not paste it into issues, chat, source control or any `VITE_*` variable.
5. Restart the server so `dotenv.config()` and the cached SDK client pick up the
   new value.

## 2. Configuration and implementation changes

- **Production code/configuration:** None. No change was required to the Gemini
  wrapper, model default, endpoint, authentication header, rate limits or
  fallback logic based on the available evidence. Credentials were not changed.
- **Tests:** Added `server/tests/phase4cFailureHandling.test.js`, a controlled
  mock route-level matrix covering every provider failure category, sanitized
  errors, no caching or persistence of failures, standard summary fallback, and
  stored exploration remaining available without AI. It does not load `.env`,
  connect to Atlas, or call Gemini.
- **Dependencies:** None added, removed or upgraded.

## 3. Live AI verification results

**Blocked — not performed.** The configured key fails authentication before any
model request can be made. No live success was fabricated and no fallback
content was labelled as AI-generated.

| Live check | Result |
| --- | --- |
| Explicit AI career search | Blocked by HTTP 401 credential rejection |
| Explicit AI branch suggestions | Blocked by HTTP 401 credential rejection |
| AI-generated career roadmap summaries | Blocked by HTTP 401 credential rejection |
| Response validation against live output | Not run |
| Stored parent–child relationships for live generated nodes | Not run |
| Deduplication of live generated results | Not run (covered with controlled mocks in regression tests) |
| AI-generated content attribution with live output | Not run (covered with controlled mocks and client tests) |

The development database was not modified by live AI calls; no production
database was accessed.

## 4. Mocked failure-handling results

All failure testing used controlled mocks or the existing fake SDK test double.
No provider call was made by these tests.

| Failure case | Verified behavior | Evidence |
| --- | --- | --- |
| Invalid API key (`401`/`403`) | Mapped to sanitized `AI_AUTH_FAILED` (HTTP 503) on explicit search/expansion; no retry; raw provider text never returned. Summary returns HTTP 200 with deterministic standard guidance and `fallback: "AI_AUTH_FAILED"`. | `aiReliability.test.js`, `phase1c.test.js`, `phase4cFailureHandling.test.js` |
| Missing API key | Rejected before any SDK call with `AI_AUTH_FAILED`; explicit endpoints return 503; summary falls back safely. | `aiReliability.test.js`, `phase4cFailureHandling.test.js` |
| Rate limit / quota exhaustion (`429`) | Retried at most 3 times with backoff, then sanitized `AI_RATE_LIMITED` (HTTP 503); failures are not cached or partially persisted; summary uses fallback `AI_RATE_LIMITED`. | `aiReliability.test.js`, `phase1c.test.js`, `phase4cFailureHandling.test.js` |
| Provider timeout (`408`, abort, deadline) | Aborts request and returns sanitized `AI_TIMEOUT` (HTTP 504); summary uses fallback `AI_TIMEOUT`. | `aiReliability.test.js`, `safety.test.js`, `phase4cFailureHandling.test.js` |
| Malformed AI response (invalid JSON or invalid schema) | Returns sanitized `AI_INVALID_RESPONSE` (HTTP 502); no partial nodes saved; summary falls back and never stores raw provider text. | `aiReliability.test.js`, `phase1c.test.js`, `phase4cFailureHandling.test.js` |
| Provider unavailability (`400`/`503`/network) | Retries `503` up to 3 times then returns sanitized `AI_UNAVAILABLE` (HTTP 503); summary uses fallback `AI_UNAVAILABLE`. | `aiReliability.test.js`, `safety.test.js`, `phase4cFailureHandling.test.js` |
| Standard summary fallback | Deterministic outcomes, advice and timeline are returned with a `fallback` code and no error field, and are saved. A later success omits `fallback` and replaces guidance. | `phase1c.test.js`, `safety.test.js`, `phase4cFailureHandling.test.js`, `phase1cSlices.test.mjs` |
| AI content attribution | Server marks generated nodes with `origin: "search"` or `"expansion"` and only omits `fallback` on a genuine AI summary success. Client `isAiSuggested` accepts only those origins; Summary shows "Standard guidance" whenever `fallback` is present and "AI-generated guidance" only otherwise; search shows "AI suggestions" only for successful explicit generation and retains stored matches on failure without that label. | `nodeDetail.test.mjs`, `phase1cSlices.test.mjs`, `phase1c.test.js`, `phase4cFailureHandling.test.js` |

Additional verified behavior in the new matrix: explicit failures are not
cached (the next identical request calls the provider again), no generated nodes
or partial summaries are persisted on failure, responses contain only
`error`/`code`, and stored browsing/search continues to work with zero AI calls
when AI is unavailable.

## 5. Final regression results

| Check | Result |
| --- | --- |
| Client tests | **57/57 passed** |
| Server tests | **49/49 passed** (47 existing + 2 new Phase 4C tests) |
| Client lint | Passed |
| Production build | Passed |
| `git diff --check` | Clean |
| Production dependency audit — root | **0 vulnerabilities** |
| Production dependency audit — client | **0 vulnerabilities** |
| Production dependency audit — server | **0 vulnerabilities** |

Production build sizes are unchanged from Phase 4: lazy `CareerGraph` chunk
`192.14 kB` raw / `62.18 kB` gzip; main entry `434.45 kB` raw / `137.46 kB` gzip.

Regression confirmations:

- **Stored exploration without Gemini:** GET `/api/nodes`, `/api/nodes/:id` and
  `/api/search` serve stored data only and make zero AI calls; verified with AI
  failures and an exhausted AI quota. The summary endpoint is explicit and falls
  back without AI.
- **No automatic AI requests while browsing:** AI calls occur only on explicit
  `POST /api/search/generate`, `POST /api/nodes/:id/generate` and
  `POST /api/summary`. Generation is explicit and never triggered by stored
  browsing or graph restoration.
- **Guest access unchanged:** Guests can browse stored nodes, search, restore
  shared paths and request summaries; summary ownership is recorded as `null`
  when unauthenticated. Optional/required auth behavior is unchanged.
- **Graph expansion and path restoration:** Client graph branch, expansion,
  collapse, cached child reuse, invalid-path rejection and shared-path
  restoration tests pass; server parent–child/depth/transition rules pass.
- **Authentication and mentor features:** Registration, login, JWT validation,
  mentor request/approval, upload validation, YouTube normalization and public
  mentor projection tests pass.
- **No production database access:** All server tests used temporary
  in-memory MongoDB instances; no Atlas or production database was contacted.

## 6. Remaining deployment requirements

- **Live Gemini verification is still pending.** After the developer privately
  replaces/repairs the rejected key and restarts the server, rerun a minimal
  number of live requests (with approval before any potentially billable test)
  for explicit AI search, branch suggestions, roadmap summaries, validation,
  parent–child storage, deduplication and attribution.
- Ensure the production Gemini credential is stored only in server-side secret
  configuration, restricted appropriately, and never exposed through client
  variables or logs.
- Ensure required MongoDB indexes exist before enabling production generation;
  production node generation remains gated on the unique partial generated-node
  index.
- Rate limits remain per server process; a multi-replica deployment needs edge
  or shared-store rate limiting.
- Prior deployment follow-ups remain unchanged: graceful shutdown/readiness
  checks, an `engines` declaration, SPA fallback configuration, restrictive
  frontend CSP at the host, and the known development-only `nodemon`/`minimatch`
  advisory (`npm audit --omit=dev` is clean).
- No commit, push or deployment was performed; await approval before proceeding.
