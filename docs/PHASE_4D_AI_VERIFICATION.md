# Phase 4D — Configurable Groq Provider and Dynamic Career Search Verification

Branch `pathfinder-v2`, baseline `22c6904`. This phase added an explicit,
configurable Groq provider while preserving Gemini, improved dynamic career
search and AI failure presentation, and verified the live Groq path against the
development database only. No dependency was added, no database schema
migration was run, no production database was accessed, no credential was
printed or exposed, and no commit, push or deployment was performed.

## 1. Provider implementation

- `server/utils/aiProvider.js` resolves `AI_PROVIDER` to exactly one provider:
  `gemini` (default when unset/empty) or `groq`. An unsupported value throws a
  sanitized `AI_UNAVAILABLE`; a missing key for the selected provider throws
  `AI_AUTH_FAILED`. No cross-provider fallback exists.
- Gemini keeps the existing `@google/genai` integration, JSON response schema,
  `GEMINI_MODEL` default (`gemini-flash-latest`) and 10-second per-attempt SDK
  timeout with SDK retries disabled.
- Groq uses native `fetch` (no SDK dependency) against
  `https://api.groq.com/openai/v1/chat/completions` with
  `Authorization: Bearer <GROQ_API_KEY>` and
  `GROQ_MODEL` defaulting to `openai/gpt-oss-120b`. It requests strict
  Structured Outputs through
  `response_format: { type: "json_schema", json_schema: { name, strict: true, schema } }`.
  Every schema object sets `additionalProperties: false` and every property is
  listed in `required`; node lists are wrapped in `{ "nodes": [...] }` and
  unwrapped by the adapter.
- `server/utils/ai.js` routes all three operations (search, branch expansion,
  roadmap summary) through the adapter while reusing the existing prompts,
  shared output validation, label normalization/deduplication, generation
  cache, AI rate limits and timeout/retry deadline. Credentials stay server-side.
- `server/utils/aiRequest.js` distinguishes billing restrictions
  (`AI_BILLING_REQUIRED`, HTTP 402 or clear billing/free-tier indicators on
  400/403) from invalid credentials (`AI_AUTH_FAILED`) while preserving the
  existing timeout, rate-limit, unavailable and invalid-response behavior.
  Failures log only sanitized diagnostics: event, provider, operation, error
  code, provider HTTP status, attempt count and duration — never prompts,
  credentials or raw provider bodies.
- Client changes: `client/src/utils/aiErrors.js` maps every AI error code to a
  short graph-node label and a fuller details-panel explanation. Search uses
  "Explore with AI" only as an explicit action; stored GET search remains
  debounced and never calls AI while typing. Generated nodes are marked
  "AI-suggested" in search results, graph nodes, list cards and details.
  Summaries are marked "AI-generated guidance" only when no fallback occurred
  and show the error title/detail when standard guidance is used.
- Summary guidance is normalized to plain text in `server/utils/aiOutput.js`
  before caching and storage: common Markdown formatting markers and HTML tags
  are stripped, while paragraphs and numbered steps are preserved. The summary
  route re-validates cached reports on every hit so entries cached before this
  normalization remain safe. The client renders guidance as escaped React text
  and never uses raw HTML rendering.

### Official Groq documentation checks

- Chat Completions endpoint and bearer authentication:
  `https://api.groq.com/openai/v1/chat/completions`, `Authorization: Bearer <key>`.
- Structured Outputs: `openai/gpt-oss-120b` supports strict JSON Schema output
  via `response_format` with `type: "json_schema"`; strict mode requires all
  properties in `required` and `additionalProperties: false` on every object.
- Free-plan limits documented for `openai/gpt-oss-120b`: 10 requests/minute,
  100 requests/day, 8K tokens/minute and 200K tokens/day. Official pricing lists
  a paid Developer tier; limits and pricing can change and should be checked in
  the Groq console. Live verification stopped short of any paid fallback and
  succeeded without a billing restriction.

## 2. Live verification (2026-12-22, development database only)

The configured provider was `groq` with model `openai/gpt-oss-120b`. Only the
development database (`DEV_MONGO_URI`) was used. No Gemini live request was
made because the configured Gemini project remains blocked by an HTTP 403
free-tier/billing restriction.

| Live check | Result | Actual elapsed time |
| --- | --- | --- |
| Groq model listing (read-only) | HTTP 200; `openai/gpt-oss-120b` listed (11 models returned) | ~525 ms |
| Stored-only search for "Bachelor of Design in Sustainable Fashion" | HTTP 200; 2 stored matches; zero AI calls | 154 ms |
| Explicit "Explore with AI" search (`POST /api/search/generate`) | HTTP 200; 5 new unique validated nodes persisted with `origin: "search"` and `parentId: null`, returned after the 2 stored matches (7 results total) | 2049 ms |
| Explicit branch generation for "Sustainable Fashion Design" (`POST /api/nodes/:id/generate`) | HTTP 200; 4 new validated children persisted with `origin: "expansion"` and the correct `parentId` | 1632 ms |
| Uncached roadmap summary (`POST /api/summary`, 2-node generated path) | HTTP 200; `fallback` absent; 5 outcomes and 2568-character advice saved as an anonymous summary (`userId: null`) | 2172 ms |
| Repeat roadmap summary for the same path | HTTP 200; served from the 5-minute server cache; `fallback` absent | 126 ms |

Development database checks after the live run:

- 9 generated records existed from this run: 5 search-generated roots and 4
  expansion children, all with valid parent links (children point to
  `6b2a076aee8e1f6b665dc1b2`) and no partial/invalid records.
- The first live summary for `Sustainable Fashion Design → Sustainable Textile
  Materials` was saved at `2026-12-22T05:15:26.220Z` with `fallback` absent,
  5 outcomes and 1981-character advice; the later latency check added a
  summary for `Sustainable Fashion Design → Fashion Sustainability Consultant`
  with `fallback` absent, 5 outcomes and 2568-character advice.
- Generated search roots remained excluded from `GET /api/nodes`, remained
  available through stored search, restored through the shared-path endpoint
  `/api/nodes/single/:id`, and displayed in the graph and summary without
  further AI calls.

### Screenshots

- `docs/screenshots/phase-4d/search-ai-suggestions-1440.png` — stored search
  results include live-generated careers marked "AI-suggested"; typing used
  only the stored GET endpoint.
- `docs/screenshots/phase-4d/search-explore-action-1440.png` — sparse-result
  query showing the explicit "Explore with AI" action without auto-calling AI.
- `docs/screenshots/phase-4d/tree-generated-path-1440.png` — shared generated
  path restored in the interactive graph with AI attribution in graph nodes,
  path panel and details panel.
- `docs/screenshots/phase-4d/summary-ai-guidance-1440.png` — live roadmap
  summary marked "AI-generated guidance" with outcomes and timeline.
- `docs/screenshots/phase-4d/billing-error-state-1440.png` — mocked billing
  failure state (browser-intercepted 503 `AI_BILLING_REQUIRED`, no live request)
  showing the short "AI billing required" label in the graph node and the fuller
  explanation in the details panel.

## 3. Mocked and regression verification

All automated tests use mocks or temporary in-memory MongoDB instances and do
not load `server/.env`, connect to Atlas, or call Gemini/Groq.

| Check | Result |
| --- | --- |
| Server tests (`npm test --prefix server`) | **60/60 passed** (includes 11 new Phase 4D provider/route tests; existing Phase 4C tests included) |
| Client tests (`npm test --prefix client`) | **59/59 passed** (includes 2 new Phase 4D error/state tests) |
| Client lint (`npm run lint --prefix client`) | Passed |
| Production build (`npm run build --prefix client`) | Passed; `CareerGraph` 192.31 kB raw / 62.22 kB gzip, main entry 436.48 kB raw / 138.09 kB gzip |
| `git diff --check` | Clean |
| Production audit — root | **0 vulnerabilities** |
| Production audit — client | **0 vulnerabilities** |
| Production audit — server | **0 vulnerabilities** |

Covered behavior:

- Explicit provider selection for Gemini and Groq, default Gemini behavior,
  unsupported provider rejection, missing-key handling and no cross-provider
  fallback.
- Groq request format: endpoint, bearer header, model override, strict JSON
  schema, required fields and `additionalProperties: false`.
- Invalid Groq responses (malformed JSON, empty content, non-JSON body, schema
  violations) map to `AI_INVALID_RESPONSE` without retrying.
- Auth (401/403), billing (402/403 billing indicators), rate limit (429),
  timeout (408/abort/deadline), unavailable (503/network) classification and
  bounded retries.
- Sanitized diagnostics: no credentials, prompts or raw provider text logged or
  returned.
- Dynamic search: stored-first ordering, arbitrary degree/course queries,
  validation/deduplication/persistence, generated root isolation, stored-only
  browsing with zero AI calls, shared-path restoration, branch exploration and
  guest summaries.
- Summary guidance normalization: model Markdown and HTML tags are stripped to
  plain text before caching/storage, legacy cached reports are re-normalized on
  cache hits, and raw HTML is never rendered.
- Client error helpers: distinct short node labels and fuller details for every
  error category; search and tree slices preserve stored state and error codes
  for billing failures; standard summary fallback remains intact.
- Graph/list synchronization, valid parent-child relationships, deduplication,
  attribution and existing authentication/mentor regression tests remain green.

## 4. Remaining issues and follow-ups

- **Gemini live generation remains blocked** by the configured project's HTTP
  403 free-tier/billing restriction. Gemini stays configurable and is covered by
  mocked tests, but live Gemini verification is still pending account
  entitlement.
- **Groq free-tier limits** (10 RPM / 100 RPD / 8K TPM / 200K TPD for
  `openai/gpt-oss-120b` per official docs) are shared with any other use of the
  same API key and may change. The app's per-IP `AI_RATE_LIMIT` is additional
  and per server process. If the account requires billing or paid usage, do not
  add a paid provider automatically.
- **Summary formatting:** advice is stored/rendered as plain text, so literal
  Markdown markers from a model (for example `**...**`) are shown as text.
- **Deployment follow-ups unchanged:** required production MongoDB indexes must
  be created before enabling generation, multi-replica rate limiting needs an
  edge or shared store, and graceful shutdown/readiness, SPA fallback and
  restrictive frontend CSP configuration remain future deployment tasks.
- No commit, push or deployment was performed; awaiting approval.
