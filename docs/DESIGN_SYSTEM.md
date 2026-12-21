# PathFinder 2.0 — Design System (Phase 2A)

Crimson Obsidian is PathFinder's visual identity: near-black warm neutrals,
cinematic burgundy/crimson ambient light, expressive Space Grotesk headings,
comfortable Inter body copy, and restrained coral accents.

All tokens live in `client/src/index.css` inside Tailwind v4's `@theme` block,
so they are available both as CSS variables and Tailwind utilities.

## Color tokens

| Token | Value | Tailwind examples | Notes |
| --- | --- | --- | --- |
| Background | `#100D0E` | `bg-background` | App canvas; ~80% of the UI stays in these dark neutrals |
| Surface | `#1C1717` | `bg-surface` | Cards, panels, inputs |
| Surface raised | `#241D1E` | `bg-surface-raised` | Menus, elevated panels, secondary buttons |
| Surface hover | `#2A2122` | `bg-surface-hover` | Hover surfaces, tooltips |
| Deep crimson | `#851919` | `bg-crimson-deep` | Gradient depth, ambient shadow |
| Primary red | `#D43D40` | `bg-crimson`, `text-crimson` | Brand accent, primary gradient start |
| Accent coral | `#FF7777` | `text-coral`, `border-coral` | Active states, linked actions, focus ring |
| Primary text | `#EEEEEE` | `text-text-primary` | 16.7:1 on background |
| Secondary text | `#A39B9C` | `text-text-secondary` | 7.1:1 on background, 6.5:1 on surface |
| Muted text | `#958B8C` | `text-text-muted` | 5.8:1 on background, 5.0:1 on raised |
| Border | `#36282A` | `border-border` | Default hairlines |
| Border strong | `#4A383B` | `border-border-strong` | Hover and active hairlines |

### Semantic status colors

| Token | Value | Contrast on `#100D0E` | Usage |
| --- | --- | --- | --- |
| Success | `#5BD6A2` | 10.7:1 | Completed steps, positive status |
| Warning | `#F2B84B` | 10.8:1 | Fallbacks, pending states, non-fatal alerts |
| Danger | `#FF6B7A` | 7.0:1 | Errors, destructive actions |
| Info | `#6BA6FF` | 7.9:1 | Informational badges, class category |

Each status color has a `-soft` companion token. Statuses are never communicated
by color alone: they pair with an icon and/or text label.

## Typography

- **Headings:** Space Grotesk Variable via `font-display` (bundled with
  `@fontsource-variable/space-grotesk`).
- **Body/UI:** Inter Variable via `font-sans` and the base body (bundled with
  `@fontsource-variable/inter`). No remote font requests are required.
- **Scale:** `text-display`, `text-h1`, `text-h2`, `text-h3`, `text-h4`,
  `text-lead`, `text-body`, `text-body-sm`, `text-caption`, `text-eyebrow`.
  Display/h1/h2 use `clamp()` for a consistent responsive ramp.
- Headings are balanced with `text-wrap: balance`; long paragraphs use
  `text-wrap: pretty` where supported.

## Shape and elevation

- Radii: `rounded-xs` (6px), `rounded-sm` (8px), `rounded-md` (12px),
  `rounded-lg` (16px), `rounded-xl` (20px), `rounded-2xl` (24px).
- Shadows: `shadow-card`, `shadow-raised`, `shadow-crimson`.
- Motion: short 200ms hover transitions and a 450ms `animate-fade-in-up`
  entrance. `prefers-reduced-motion` collapses animation and transition
  durations globally.

## Ambient gradients and surfaces

- `AmbientGradient` (`client/src/components/ui/AmbientGradient.jsx`) renders a
  positioned, non-interactive crimson, burgundy, or coral radial glow. Backed
  by `.ambient-crimson`, `.ambient-burgundy`, `.ambient-coral`.
- `.grid-bg` adds a subtle warm grid plus a burgundy top wash.
- `.text-gradient-crimson` is the headline accent gradient.
- `.surface-glass` / `glass` and `Card variant="glass"` provide translucent
  surfaces with backdrop blur.
- `.btn-primary-surface` / `--gradient-crimson` is the primary button gradient.

## Reusable components (`client/src/components/ui`)

| Component | Variants / notes |
| --- | --- |
| `Button` (`Button.jsx`, helper in `src/utils/buttonClasses.js`) | `primary`, `secondary`, `ghost`, `accent`, `danger`; sizes `xs`, `sm`, `pill`, `md`, `lg`, `icon`, `icon-sm`; loading state disables and shows spinner |
| `Card` (`Card.jsx`) | `surface`, `elevated`, `glass`, `outline`, `danger`; `interactive` hover lift; `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`, `Panel` |
| `Input` / `Field` / `Textarea` (`Input.jsx`) | Shared control styling, optional leading icon, label, required marker, hint and error text |
| `Badge` (`Badge.jsx`) | `neutral`, `accent`, `coral`, `success`, `warning`, `danger`, `info`, `outline`; optional icon |
| `Skeleton` (`Skeleton.jsx`) | `Skeleton`, `SkeletonText`, `SkeletonCard` with reduced-motion-safe shimmer |
| `EmptyState` / `ErrorState` (`States.jsx`) | Icon tile, title, description and optional actions |
| `Alert` (`Alert.jsx`) | `info`, `success`, `warning`, `danger` inline banners with optional actions |
| `Dialog` (`Dialog.jsx`) | Portal modal with focus trap, Escape close, backdrop close, scroll lock, focus restore and `aria-modal` |
| `Tooltip` (`Tooltip.jsx`) | Hover/focus tooltip with delay and `aria-describedby`; Escape hides |
| `AmbientGradient` | Reusable ambient backdrop |
| `LogoMark` / `Wordmark` (`Logo.jsx`) | Original path-node mark and PathFinder wordmark |

Career taxonomy helpers in `client/src/components/Category.jsx` map node
categories to Lucide icons and Badge variants. Meaningful stored `node.icon`
values are still rendered first; Lucide icons are the fallback.

## Compatibility classes

`.card`, `.btn-cyan`, `.btn-amber`, `.btn-outline`, `.chip-*`, `.skeleton`,
`.glass`, `.timeline-line`, and `.animate-fade-in-up` remain in `index.css`
mapped to the new tokens so any future or legacy markup stays on-brand.

## Navigation and accessibility

- Navbar uses `NavLink` (`aria-current="page"`) with a coral underline indicator.
- Mobile navigation is a disclosure with `aria-expanded`, `aria-controls`,
  Escape-to-close (focus returns to the toggle), outside-click close, and focus
  moved into the panel when opened.
- A skip-to-content link precedes the fixed header; page routes render inside
  `<main id="main-content">`.
- Focus rings use coral (`--color-coral`) with offset for visibility on dark
  surfaces.
- Icon-only controls carry `aria-label`; decorative icons are `aria-hidden`.
- NodeCard is keyboard-operable with Enter/Space and exposes a descriptive
  `aria-label`.

## Phase 3 explorer patterns

The career workspace reuses the tokens above without a new visual language.

- **Workspace shell:** `career-workspace--explorer` keeps a compact header and
  a 75rem content shell. The desktop grid gives the graph the wide column and
  stacks the selected path and node details in a narrow rail. Below 64rem the
  regions become one column: path, graph, details.
- **Path panel:** `PathPanel` wraps `PathSteps` in a disclosure with
  `aria-expanded`, a step count, **Copy path link** and the summary action.
  The panel starts open at desktop widths and closed below 1024px.
- **Share feedback:** clipboard success is announced in a polite live region.
  Failure shows an alert plus a read-only, focused-selectable URL input.
  Feedback uses text and icons, never color alone.
- **Node details:** `NodeDetailPanel` shows only stored name, category, icon,
  description and tags. The AI-suggested badge appears only for stored
  `origin` values `search` or `expansion`. Next steps are stored `parentId`
  children. Loading, error, retry, terminal and explicit-suggestion states
  share the existing `Alert` and `Button` primitives.
- **Graph surface:** dark dotted canvas, 224px nodes with category accent
  borders, coral selected edges and a frosted control bar. Node expand
  controls are separate from selection.
- **Typography and wrapping:** Space Grotesk for headings and node labels,
  Inter for body copy. Long labels, descriptions and tags use
  `overflow-wrap: anywhere`; descriptions preserve stored line breaks.
- **Targets and motion:** toolbars and path actions are at least 44px.
  Graph-node inline toggles are 30px, above the WCAG 2.2 minimum. Reduced
  motion collapses graph transitions and animations.

## Conventions

- Keep surfaces dark; reserve crimson/coral for active state, primary actions,
  focus, and genuine emphasis.
- Prefer Lucide icons over decorative emoji. Preserve stored career-node
  `node.icon` glyphs as meaningful data.
- Avoid adding glowing borders or looping animations; use ambient gradients and
  subtle hover transitions instead.
