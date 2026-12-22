# Phase 5A Functional and Regression Audit

- **Project:** PathFinder 2.0
- **Branch:** `pathfinder-v2`
- **Baseline commit:** `edf7f1401712baaf9b21b8436baff563b5994041`
- **Expected baseline:** 160 passing automated tests
- **Observed baseline:** 160 passing (81 server + 79 client)
- **Feature development:** frozen; no product source changes made during this audit
- **Environment:** Windows, Node v25.6.0, headless Chrome via Playwright, Vite dev client on `localhost:5173`, API on `localhost:5000`, `NODE_ENV=development` with `DEV_MONGO_URI` (the server refuses to use the production URI as a development fallback)

## Executive summary

No **Critical** release blockers were found.

| Severity | Count | Findings |
| --- | --- | --- |
| Critical | 0 | — |
| High | 2 | Hindi translation timeout; saved reports / My Path cannot be reopened |
| Medium | 2 | Broad interest relevance; category results not projected into the graph itself |
| Low | 4 | Orphan parent context; heading hierarchy; Devanagari font dependency; summary-record accumulation |

### Remediation update

| Finding | Status | Result |
| --- | --- | --- |
| H1 Hindi translation timeout | **Resolved** | Operation-specific provider timeouts: 10 s for search/branch generation, 25 s for reports/translation inside the 30 s backend deadline. The previously failing five-step report translated live in **8.49 s**; the cached repeat took **36 ms** with an identical response. |
| H2 Saved reports / My Path | **Resolved** | Added `GET /api/summary/:id`, owner/guest authorization, `/summary/:id`, URL synchronization and last-report restoration. Real-browser direct navigation, refresh, mobile reload and cached Hindi restoration all passed with **0 regeneration** and **0 translation** requests. |
| M1 Broad interest relevance | **Resolved** | Word-boundary matching, normalized terms, weighted label/tag/description relevance and matched-term explanations. Technology no longer returned Agricultural Consultant, Automobile Mechanic or Carpentry & Woodwork; Creative no longer returned Chartered Accountant or Civil Engineer. |
| M2 Results not in the graph | **Deferred** | The remediation explicitly required preserving the current discovery panel and graph layout. The panel remains the result surface; selecting a result restores it into the graph. |
| L1 Orphan labelled “Top level” | **Resolved** | Orphaned nodes now show “Parent unavailable”. |
| L2 Skipped heading levels | **Resolved** | Coverage and chip-group titles now use `h4`; a regression guard prevents `h5` in the skill discovery component. |
| L3 Devanagari font dependency | **Open (limitation)** | Still relies on system Devanagari fonts; verified on Windows at 320 and 390 px. |
| L4 Summary-record accumulation | **Open (limitation)** | Direct report access exists, but there is still no report-history list or retention policy. |

Remaining open items are M2 (accepted layout constraint), L3 and L4. Post-remediation verification: **84/84 server tests**, **83/83 client tests**, lint passed, production build passed and `git diff --check` clean.

The core exploration, graph, path sharing, multi-skill discovery, report generation and translation-validation flows are functional. The two High findings were addressed in the remediation pass below; final approval is pending.

---

## Findings

### H1 (High) Hindi translation of longer reports times out

**Reproduction**

1. Generate a five-step report for a job → skill path, e.g. Agricultural Consultant → Communication & Advisory Skills (`summaryId <summaryId>`).
2. `POST /api/summary/<summaryId>/translate` with `{ "language": "hi" }`.
3. Observed: HTTP **504**, `{ "code": "AI_TIMEOUT" }` after ~10.1 s. The English report remains intact and the UI shows the Hindi error with a retry action.

The same class of request succeeded earlier at **9.58 s**, right at the boundary. Translation of shorter reports succeeds; longer reports are unpredictable.

**Root cause**

`server/utils/aiProvider.js` uses a fixed `PER_ATTEMPT_TIMEOUT_MS = 10000`. The Groq translation call is aborted at 10 s. `requestAI` then receives an `AIRequestError` and rethrows immediately, so the 30 s request deadline and retry budget cannot help.

**Affected files**

- `server/utils/aiProvider.js`
- `server/utils/aiRequest.js`

**Recommended minimal fix**

Use a per-kind attempt timeout (for example 20–25 s for summary, translation and skill discovery) inside a slightly larger request deadline, while keeping short node-generation calls at the current timeout. Alternatively make the timeout configurable with a conservative maximum.

---

### H2 (High) Saved reports and My Path cannot be reopened after refresh

**Reproduction**

1. Generate a career report and note its `summaryId`.
2. Refresh `/summary` or click **My Path** after a refresh.
3. Observed: the report is gone and the empty state is shown.
4. `GET /api/summary/<summaryId>` returns `404 { "code": "NOT_FOUND" }`.

**Root cause**

The report exists in Mongo, but the client only reads it from Redux (`summary.data`). There is no retrieval endpoint, no report list and no persisted last-report ID. The authenticated **My Path** link points at `/summary`, which therefore has nothing to show after a reload.

**Affected files**

- `client/src/pages/Summary.jsx`
- `client/src/store/slices/summarySlice.js`
- `client/src/components/Navbar.jsx`
- `server/routes/summary.js`

**Recommended minimal fix**

Add `GET /api/summary/:id` with the same owner/guest-capability rules as translation, persist the last summary ID in the URL (for example `/summary/:id`) or local storage, and have **My Path** restore it. A list endpoint for authenticated users can follow later.

---

### M1 (Medium) Interest-based discovery relevance is broad and opaque

**Reproduction**

```
GET /api/explore?interest=technology&limit=20
GET /api/explore?interest=creative&limit=20
```

Observed examples include Agricultural Consultant, Automobile Mechanic and Carpentry & Woodwork under Technology, and Chartered Accountant and Civil Engineer under Creative Arts & Design.

**Root cause**

One case-insensitive substring regex is applied across label, tags, description and category using short generic terms such as `AI`, `art`, `data` and `design`. There is no field weighting and the response does not say which term caused a match.

**Affected files**

- `server/routes/explore.js`

**Recommended minimal fix**

Use word-boundary matching, weight label/tags above descriptions, remove or lengthen ambiguous short terms, and optionally return the matched terms for transparency. This is a relevance limitation, not a data-integrity failure.

---

### M2 (Medium) Category results are not displayed in the Graph itself

**Reproduction**

1. Open the career explorer.
2. Select **Degrees**.
3. Observed: the discovery cards update below, while the React Flow graph continues to show the current root/path.

**Root cause**

`StartingPointDiscovery` is a shared panel above both views. Discovery results are not projected into the graph roots; the graph changes only after **Start here** restores a single-node path.

**Affected files**

- `client/src/components/StartingPointDiscovery.jsx`
- `client/src/pages/Tree.jsx`
- `client/src/components/graph/CareerGraph.jsx`

**Recommended minimal fix**

When no path is selected, feed discovery items into the existing root projection (or render a small dedicated discovery graph). Otherwise document the panel as the intended result surface.

---

### L1 (Low) Nodes with a deleted parent are labelled “Top level”

**Reproduction:** browse a node whose `parentId` points to a deleted record. The API returns `parent: null` and the card says “Top level”.

**Root cause:** the client treats a missing parent object as no parent, ignoring the still-present `parentId`.

**Affected files:** `client/src/components/StartingPointDiscovery.jsx`

**Recommended minimal fix:** if `parentId` exists but `parent` is null, display “Parent unavailable”.

---

### L2 (Low) Coverage-group heading hierarchy skips levels

**Reproduction:** inspect the Skills tab of multi-skill discovery with a screen reader or the accessibility tree. Coverage group titles are `h5` directly under `h3` (and under `h4` in the AI section).

**Root cause:** one fixed heading level is used in two different section depths.

**Affected files:** `client/src/components/SkillDiscoveryPanel.jsx`

**Recommended minimal fix:** allow the group heading level to be supplied by the parent section or use a consistent `h4`.

---

### L3 (Low) Hindi rendering depends on system Devanagari fonts

**Reproduction:** render a Hindi report on a system with no Devanagari font installed.

**Root cause:** the project bundles Inter and Space Grotesk, which do not cover Devanagari; `workspace.css` falls back to Nirmala UI, Mangal or Noto Sans Devanagari. Rendering is correct on this Windows environment at 320 and 390 px, but is environment-dependent.

**Affected files:** `client/src/pages/workspace.css`

**Recommended minimal fix:** document the font requirement, or add a bundled Devanagari font if the no-new-dependency policy is relaxed.

---

### L4 (Low) Summary documents accumulate without a report-history view

**Reproduction:** call `POST /api/summary` repeatedly for the same path; each response has a different `summaryId`.

**Root cause:** the route always calls `Summary.create`, even when the AI report came from the generation cache. Combined with H2 there is no UI to find these records.

**Affected files:** `server/routes/summary.js`

**Recommended minimal fix:** decide whether summaries are history (add a list and retention policy) or a single latest record per path/owner (upsert). Do not change this without a product decision.

---

## Functional audit

| Area | Result | Evidence |
| --- | --- | --- |
| Registration, login, logout | Pass (automated) | `server/tests/auth.test.js`, `client/tests/authSlice.test.mjs`, auth validation tests; login/signup pages rendered in the real browser. No live account was created to avoid leaving dev data. |
| Guest exploration | Pass | Real-browser smoke: 4 graph roots, discovery, path selection, no auth required. |
| Category and interest discovery | Pass with M1 | Server `explore.test.js`; real-browser rapid switching and interest browsing. |
| Stored and dynamic AI search | Pass | Stored search tests; live Groq search 1663 ms, cached 105 ms. |
| Graph and List views | Pass | Real-browser switch, 4 list cards, graph restored; mocked graph layout tests. |
| Branch expansion, collapse, backtracking | Pass | 4 → 13 nodes in real browser; `graphBranches.test.mjs`. |
| Supplemental AI generation | Pass | Live Groq branch generation 1562 ms, 5 nodes; repeat 78 ms. |
| Fullscreen and viewport controls | Pass | Real and mocked browser checks; Escape exit, zoom/fit/locate, scroll restored. |
| Path sharing, restoration and refresh | Pass | Real-browser single-node restoration, invalid-URL handling, back/forward; `pathSharing.test.mjs`. |
| Multi-skill selection and discovery | Pass | Live Groq discovery 2360 ms, cached 113 ms; coverage sorted; client and server tests. |
| Three-section career reports | Pass | Live report 3921 ms, no fallback, 5 roadmap steps; summary tests. |
| English/Hindi translation | **Fail (H1)** | Translation of a long report timed out; shorter reports and the mocked Hindi UI pass. |
| Summary regeneration and retry | Pass | `phase1c.test.js`, `summarySlice` tests; live summary cache repeat 94 ms. |
| Saved reports and My Path | **Issue (H2)** | No retrieval route; `/summary` is empty after refresh. |
| Mentor listings and workflows | Pass (listings live; workflows automated) | 7 mentor cards in real browser; upload/approval coverage in `server/tests/safety.test.js`, `client/tests/expertSlice.test.mjs`, `expertProfile.test.mjs` and `mentorVideo.test.mjs`. |

## Edge cases

| Case | Result | Notes |
| --- | --- | --- |
| Empty database results | Pass | `explore.test.js`; mocked empty interest state. |
| Invalid and deleted node IDs | Pass | Server 400/404 contracts; real-browser invalid shared URL shows a safe error. |
| Invalid shared URLs | Pass | Real browser. |
| Direct job starting point | Pass | Real browser: restored `path=<jobId>`. |
| Direct skill starting point | Pass (automated) | `summaryPathways.test.js` and single-node restoration tests. |
| Deep career pathways | Pass (automated) | Depth-limit tests in `phase1c.test.js`; pathway-shape tests in `summaryPathways.test.js`. |
| Rapid category switching | Pass | Reducer request-ID test; real browser settled on the final category with no stale skill cards. |
| Repeated clicks and concurrent requests | Pass | Generation-cache pending dedupe and concurrent tests. |
| Expired authentication | Pass (automated) | Auth/session tests; not exercised in a live browser session. |
| Network interruptions | Pass | Real browser aborted one `/api/explore` request, saw the error state, then recovered on retry. |
| AI timeout, rate limits, malformed responses | Pass with H1 | Error-contract tests pass; one live translation timeout was observed. |
| Browser back/forward | Pass | Back left the explorer for `/summary`; Forward restored the path URL. Path selection intentionally uses history `replace`. |
| Refresh during loading | Not exercised | Stale-response and reset behavior are unit tested, but a live timing test was not performed. |

## Data integrity

| Check | Result |
| --- | --- |
| Correct parent-child relationships | Pass — graph projection and restoration only follow stored `parentId`; live path restored correctly. |
| No unintended duplicate nodes | Pass — unique partial sibling index and concurrent insert tests; pagination deduplicates by ID. |
| No partial or invalid AI-generated records | Pass — validation precedes insertion; invalid output tests confirm no partial saves. |
| Correct cache invalidation | Pass — summary content version clears translations; generation keys include content and skill combinations. |
| Accurate AI attribution | Pass — `origin` values are explicit and rendered as AI-suggested; tests and browser checks. |
| Skill collections independent of selected paths | Pass — client test confirms the skill set survives tree reset; separate Redux slice. |
| English report unchanged after translation | Pass — server test compares stored English sections before and after translation. |

## Live Groq verification

Development database only. Limited to one provider call per area plus repeats.

| Check | Result |
| --- | --- |
| Dynamic search (`Mycotecture`) | **Pass** — 1663 ms; 4 generated nodes; repeat 105 ms, identical |
| Supplemental branch generation (`Architecture (B.Arch)`) | **Pass** — 1562 ms; 5 generated nodes; repeat 78 ms, 5 stored |
| Multi-skill discovery (Agricultural Consultant skills) | **Pass** — 2360 ms; 1 stored match + 3 new careers; coverage sorted; repeat 113 ms, identical |
| Career report (job → skill) | **Pass** — 3921 ms; no fallback; 5 roadmap steps; repeat 94 ms, identical sections |
| Hindi translation | **Fail (H1)** — long-report attempts errored; a direct retry returned 504 `AI_TIMEOUT` at ~10.1 s. English remained intact and nothing partial was cached. |
| Cached repeat requests | **Pass** for search, branch, skill discovery and report; translation failures are correctly not cached |

## Regression verification

| Command | Result |
| --- | --- |
| Server tests (`npm test`, server) | **81/81 passed** |
| Client tests (`npm test`, client) | **79/79 passed** |
| Client lint (`npm run lint`) | Passed |
| Production build (`npm run build`) | Passed |
| `git diff --check` | Clean |

**Actual browser smoke (real dev stack):** home, mentor directory (7 cards), login/signup forms, summary empty state, explorer load, rapid category switching, interest browsing, Graph/List switch, branch expansion, fullscreen enter/exit, browser back/forward, direct career starting point, cancelled starting-point change, invalid shared URL, responsive checks at 390 and 320 px, and network-interruption retry. All completed without page errors or horizontal overflow.

**Mocked browser suites:** category discovery, summary tabs, fullscreen, multi-skill discovery and Hindi report UI all passed.

## Limitations

- No live account was created, so registration/login/logout browser flows were verified through the automated suites and form rendering rather than a real credentialed session.
- Authenticated mentor upload/approval was verified through automated tests, not a live expert session.
- A page refresh during an in-flight request was not timing-tested in the browser.
- Hindi screenshots were verified on Windows system fonts; other environments may fall back differently.
- Interest matching quality is limited by the keyword mapping described in M1.

## Recommendation

The two High findings are remediated in the working tree and verified by automated and real-browser checks. M2 is deferred by the approved scope; L3 (system Devanagari fonts) and L4 (summary retention/history) remain documented limitations.

Awaiting approval before commit, push or Phase 5B work.
