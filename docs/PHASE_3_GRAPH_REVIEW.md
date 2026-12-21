# Phase 3 Graph Review

Final review of Phase 3A–3D on `pathfinder-v2`: interactive graph exploration,
responsive workspace, node details, and shareable path restoration.

## Scope

- **3A** Career graph foundation and Crimson Obsidian styling.
- **3B** Independent branch expansion, cached children, backtracking, explicit AI suggestions.
- **3C** Selected-node details, responsive workspace, collapsible path panel.
- **3D** Path persistence, sharing, URL synchronization, final audit.

No backend routes, database models, migrations, dependencies, authentication,
or mentor functionality changed in Phase 3.

## Architecture

### State

`client/src/store/slices/treeSlice.js` remains the single source of graph truth:

- `graphChildren`, `graphChildIds`, `graphNodes`: normalized records returned by the API.
- `expanded`: which loaded branches are visible.
- `branches`: per-branch loading, error, generation permission and request IDs.
- `selectedPath`: ordered stored records from the current starting point.
- `restore`: the shared-path request state (ids, loading, error, code, request ID).

React Flow viewport state stays local to `CareerGraph`. URL state is derived from
`selectedPath` and is never a second graph store.

### Projection and layout

`graphLayout.js` projects only stored `parentId` relationships, rejects cycles,
and lays out visible branches deterministically. Measured node heights feed the
layout so long descriptions do not overlap siblings. The selected chain is
highlighted only when every link is continuous.

### Path model

`graphPath.js` reconstructs an ancestor chain from stored records.
`validSelectedPath` rejects missing, disconnected, repeated or cyclic links
before a summary can be generated. A search result may be the first step even
when its parent is outside the loaded map.

## Graph interactions

- Clicking a node selects it and reconstructs its stored-parent path.
- The arrow control expands or collapses that node independently.
- Expanding requests direct children once; collapse keeps the cache; re-expand
  makes no request.
- Concurrent branch requests resolve independently and late responses cannot
  overwrite a reset or newer selection.
- Path steps are buttons for backtracking; collapsing an ancestor truncates
  the path to that ancestor.
- Graph and List share the same Redux selection and expansion state.
- AI suggestion controls appear only after an empty-child response with backend
  permission. Browsing never triggers a POST.

## Sharing and restoration

Canonical link: `/tree?path=<id1>,<id2>,...` containing only ordered node IDs.
`pathShareUrl` writes literal commas; browsers may percent-encode them as `%2C`
in the address bar, which decodes to the same comma-separated value.

`restorePath` (`treeSlice.js`) validates and restores:

1. Every ID is a 24-character hex ObjectId.
2. No duplicate IDs and no more than 32 steps.
3. Each node is read from the Redux cache or `GET /api/nodes/single/:id`.
4. Every adjacent pair must satisfy `child.parentId === parent._id`.
5. Direct children of required ancestors are loaded with `GET /api/nodes/:id`,
   skipping cached or in-flight branches. Sibling subtrees are not fetched.
6. State is hydrated atomically; ancestors are expanded; selected edges render.
7. Request IDs discard stale restore responses.

A single-node path is valid. The first node may be a non-root search result.
Invalid links show a recovery alert with **Clear path** and, for network or
server failures, **Retry loading**. Invalid paths leave the summary action
disabled and never fabricate nodes.

### URL synchronization

- Selection and backtracking replace the current history entry (`replace: true`).
- `lastWritten` prevents the explorer from restoring URLs it wrote itself.
- `requested` prevents a restore from being re-dispatched for the same param.
- A new starting point replaces the previous path.
- Clearing the path removes the parameter and resets the explorer.
- Graph/List switching leaves the URL untouched.

## Network behavior

| Action | Requests |
| --- | --- |
| Initial explorer load | `GET /api/nodes` |
| Expand a new branch | `GET /api/nodes/:id` once |
| Re-expand after collapse | None |
| Select a node | None in graph; `GET /api/nodes/:id` in list only when needed |
| Open a shared path | One `GET /api/nodes/single/:id` per uncached node; one `GET /api/nodes/:id` per ancestor without cached children |
| Refresh a shared path | Same as opening it (Redux is not persisted) |
| Graph/List switch | None |
| AI suggestions | Only the explicit button, `POST /api/nodes/:id/generate` |
| Generate summary | Only the explicit button, `POST /api/summary` |

Browser verification recorded **no POST** during restoration, refresh,
navigation, backtracking or view switching.

## Accessibility

- Visible coral focus rings (verified 2px outline, 2px offset).
- `aria-expanded` on branch and path-panel controls.
- Keyboard-operable graph nodes, backtracking steps and next-step buttons.
- Polite live regions announce selection and shared-path status.
- Status is never conveyed by color alone; icons and text accompany it.
- Long labels, descriptions and tags wrap with `overflow-wrap: anywhere`.
- Reduced motion collapses transitions and animations (`1e-05s` computed).
- Toolbars and path actions measure 44px; graph-node inline toggles are 30px
  (above the WCAG 2.2 24px minimum).
- Key contrast ratios: pearl on background 18.1:1, secondary on background
  7.1:1, coral on surface 6.9:1, warning on background 10.8:1, muted on raised 5.0:1.

## Responsive behavior

| Width | Layout |
| --- | --- |
| 1920 / 1440 / 1280 / 1024 | Graph in the wide column; path and detail rail beside it; path open by default |
| 768 | Single column; collapsible path above graph; detail below; path closed by default |
| 390 / 320 | Same stack with compact toolbar; path collapsed showing the step count |

No horizontal overflow was measured at 320–1920px, with 200% text scaling at
320px, or at the 720 CSS-pixel / 2× DPR zoom equivalent. Touch pan and pinch
zoom remain enabled; page scrolling outside the canvas is not trapped.

## Performance

Production build (final):

- Lazy `CareerGraph` chunk: **194.33 kB** raw, **63.07 kB** gzip.
- Main entry chunk: 423.32 kB raw, 132.76 kB gzip.
- `CareerGraph` CSS: 19.34 kB raw, 3.76 kB gzip.

The graph remains lazy-loaded so non-graph pages do not download React Flow.

## Final test results

- Client tests: **57/57 passed** (`node --test tests/*.test.mjs`).
- Server tests: **43/43 passed** (`node --test --test-concurrency=1 tests/*.test.js`).
- Client lint: passed (`eslint .`).
- Production build: passed (`vite build`).
- `git diff --check`: clean (only Git's LF→CRLF notices).

New Phase 3D coverage in `client/tests/pathSharing.test.mjs` covers URL
parsing/serialization, bounds and duplicates, single-node and search-result
paths, guest restoration, cached re-restoration, stale responses, invalid
chains, missing nodes, network failures, clipboard success/failure, and
summary-to-explorer navigation.

## Known limitations

- Redux is not persisted, so a refresh re-fetches the shared path's nodes and
  ancestor children. Cached data is reused only within the session.
- The graph shows loaded branches, not the entire database tree. Deep paths on
  narrow screens may require panning or the Locate control.
- Address-bar commas may appear percent-encoded; the value is unchanged.
- Headless Chrome did not apply the browser zoom keyboard shortcut. 200% zoom
  was checked through an equivalent 720 CSS-pixel viewport at 2× DPR; 200% text
  scaling was tested separately. Real browser zoom should still be spot-checked
  manually.
- Pinch gestures were not physically exercised; zoom/pan configuration and
  responsive reflow were verified in the browser.
