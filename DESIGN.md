# SITO (Testovač) Design & Functional Specification

This document is the single source of truth for SITO's visual system, motion language, component architecture, and interactive behavior. It is written for AI agents and contributors expanding the app so every new screen, control, or mode looks, animates, and behaves identically to the existing product.

> **Source of truth:** All tokens live in [src/styles/base.css](src/styles/base.css) and component rules live in modular stylesheets under `src/styles/` (imported by [src/index.css](src/index.css) or [src/home.css](src/home.css)). Never dump new rules into `src/index.css`.

---

## 1. Product Identity & Design Philosophy

SITO is a Slovak medical entrance exam trainer (`LFUK`, with `JLF UK`, `UPJŠ`, and Czech faculties prepared in the school selector) featuring 1,000 Biology + 1,000 Chemistry questions, adaptive revision, real-exam simulation, and 84 linked PDF study materials.

### Visual & Interaction Principles
1. **Tactile paper-and-folder metaphor.** The app sits on a cool blue-gray desk canvas (`#dce2eb` light / `#090909` dark). The primary question card behaves like a crisp physical folder sheet with attached top **folder tabs** joined via concave SVG fillets.
2. **Clear 4-tier surface hierarchy.**
   - **Canvas (`--background`)**: app frame, sidebar background, scroll corner masks.
   - **Low-sitting (`history-item`)**: softer border/shadow cards inside the right rail so they never compete with the main card.
   - **Elevated (`question-card`, active tab)**: top-lit gradient fill, specular 1px inner top highlight, gradient outer border, multi-stop drop shadow.
   - **Recessed (`mode-toggle`, `stats-coverage-track`, `accuracy-bar-track`, `topbar-school-well`)**: sunken fill with inset top shadow for tracks and segmented pill wells.
3. **Calm, zero-layout-shift motion.** Nearly everything uses GPU-friendly transforms, `opacity`, or CSS Grid `0fr → 1fr` drawers with one shared deceleration curve (`--ease-fluid: cubic-bezier(0.22, 0.88, 0.32, 1)`). Counters roll vertically (`RollingNumber`) and use tabular system numerals so widths stay steady.
4. **Light mode is primary & default.** Dark mode (`:root[data-theme='dark']`) has full parity via CSS tokens. Always reference semantic tokens (`var(--surface)`, `var(--highlight)`, `var(--correct-text)`), never hardcode hex colors in components.
5. **Language convention.**
   - **Workspace UI chrome** (tabs, buttons, stats, settings, tooltips, tests setup controls): English.
   - **Exam content** (questions, options, scoring info box on `TestSetupView`) and **Home marketing page**: Slovak (`lang="sk"`). Always put `lang="sk"` on question/option text nodes and keep `spellCheck={false}` on editable fields.
6. **Progressive enhancement & zero bloat.**
   - Heavy secondary views (`HomeView`, `SchoolsView`, `StudyLibraryView`, `DebugMenu`, `PdfViewerDialog`, `SourceImageSlot`) are lazy-loaded.
   - `pages.css` is paired only with `HomeView` / `home.html`; `schools.css` is imported only by `SchoolsView`.
   - Respect `@media (prefers-reduced-motion: reduce)` by registering any new animated/transitioning class in [src/styles/utilities.css](src/styles/utilities.css).

---

## 2. Information Architecture & Shell

### App Pages, Modes & Phases
Defined in [src/types.ts](src/types.ts):
- **`AppPage`**: `'home' | 'schools' | 'workspace' | 'library'`
  - Initial boot goes to `'workspace'` if `?mode=practice|revision|test` is in the URL or a stored practice position exists; otherwise `'home'`.
  - When **Release Version** is enabled (via `DebugMenu`), the sidebar is hidden, editing is locked, the brand logo becomes non-interactive, and a floating bottom-left settings button appears.
- **`AppMode`** (inside `'workspace'`): `'practice' | 'revision' | 'test'`
- **`TestPhase`** (when `appMode === 'test'`): `'setup' | 'running' | 'review'`
- **`WorkspaceSection`** (drives shell morphing): `'practice' | 'revision' | 'test-setup' | 'test-active' | 'test-review'`

```mermaid
flowchart LR
  subgraph Shell["App Frame (Sidebar + Topbar)"]
    Home["home (HomeView)"]
    Schools["schools (SchoolsView)"]
    Library["library (StudyLibraryView)"]
    WS["workspace (WorkspaceShell)"]
  end
  WS --> PR["practice / revision\n(persistent base layer)"]
  WS --> TS["test-setup\n(KeepAliveLayer)"]
  WS --> TA["test-active\n(keyed by session.id)"]
  WS --> TR["test-review\n(keyed by result.id)"]
  WS -.-> PDF["PdfViewerDialog\n(native modal <dialog>)"]
  Shell -.-> DBG["DebugMenu\n(draggable floating window)"]
```

### Persistent `WorkspaceShell` Cross-Morph
[WorkspaceShell.tsx](src/components/layout/WorkspaceShell.tsx) keeps both the Practice/Revision layer and the Test layer mounted once Test has been visited (pre-warmed on idle via `requestIdleCallback`). Instead of unmounting/blinking when switching modes, it exposes **6 portal hosts** (`WorkspaceShellHosts`) arranged in two overlapping CSS grid layers (`grid-area: 1 / 1`):
1. `headerTabs` — folder tabs (`SubjectSelector` vs `TestTabBar`)
2. `headerControls` — right-aligned header controls (hidden when `hasHeaderControls === false`, allowing tabs to span full width)
3. `card` — main card inner layer (`QuestionCard` vs `TestSetupView`/`TestActiveView`/`TestReviewView`)
4. `statsTop` — top inline accuracy/progress bar row
5. `statsDetails` — collapsible statistics drawer body (height smoothly morphed on switch via `useLayoutEffect` + `offsetHeight`)
6. `sideBody` — right rail content below the stats header (`QuestionHistory` vs Test sidebar lists)

**Rule for new workspace sections:** render into these 6 hosts instead of replacing the card frame or right rail DOM. Preserve `data-card-morph-body` on primary card content so intra-test directional animations trigger properly.

### Desktop vs Mobile Layout
- **Desktop (`>= 1024px` / `lg:`)**:
  - Viewport-locked `lg:h-[100dvh] lg:overflow-hidden`.
  - Left rail: sticky `4.5rem` (`--sidebar-width`) icon+label sidebar with `1px` right border (`--chrome-border`).
  - Top bar: 3-column grid (`minmax(0, 1fr) auto minmax(0, 1fr)`), `3.5rem` min height (`--topbar-height`), showing `SitoLogo` (left), centered `ModeToggle` with attached `SchoolBrandBadge` (center), empty spacer (right).
  - Workspace grid: `lg:grid-cols-[minmax(0,1.55fr)_minmax(18.5rem,0.78fr)]`, column gap `clamp(1.75rem, 3vw, 3rem)`.
  - App shell padding: `--space-shell: 60px`.
  - Desktop stats bar offset: `App.tsx` dynamically sets `--stats-bar-offset` so the top progress bar aligns vertically with the active header controls/tabs midline.
- **Tablet / Small (`< 1024px`)**:
  - Document scrolls normally; history/side lists cap at `max-h-[70dvh]` (or `max-h-[65vh]` in Test active/review).
  - Top bar becomes sticky with blurred `--background` (`backdrop-filter: blur(8px)`).
- **Mobile (`< 640px`)**:
  - Sidebar narrows to `3.75rem`; `app-shell` padding shrinks to `min(60px, 5vw)`.
  - Top bar hides left logo & right actions, centers `ModeToggle` + compact `32×32` `SchoolBrandBadge` (whose tray drops vertically downward instead of expanding right).
  - `ModeToggle` shrinks to `26px` height, `60px` (`54px` under `400px`) min button width, `12px` text.

---

## 3. Color System & Surface Tokens

All colors are defined in [src/styles/base.css](src/styles/base.css). Dark overrides live under `:root[data-theme='dark']`.

### Core Surfaces, Borders & Text
| Token | Light (default) | Dark | Purpose |
| --- | --- | --- | --- |
| `--background` | `#dce2eb` | `#090909` | Desk canvas, sidebar, scroll corner masks |
| `--surface` | `#ffffff` | `#252525` | Cards, active tab, inputs, menus, tooltips |
| `--surface-raised` | `#eef2f8` | `#454545` | Modal headers, source image loading wells |
| `--surface-sunken` | `#e5ebf3` | `mix(bg 38%, surface)` | Neutral pills, PDF reader sidebar |
| `--control-bg` | `#d1d9e6` | `#353535` | Checkboxes, inactive pills, track fills |
| `--mode-toggle-bg` | `#d1d9e6` | `mix(bg 38%, surface)` | Recessed mode toggle & school well |
| `--chrome-bg` | `#f4f7fb` | `mix(surface 44%, bg)` | Chrome surfaces |
| `--chrome-border` | `#c2ccd9` | `mix(border 42%, transparent)` | Sidebar divider |
| `--border` | `#94a3b8` | `#4f4f4f` | Standard hairline/medium border |
| `--border-hover` | `#64748b` | `#686868` | Hovered neutral border |
| `--text` | `#0f172a` | `#ffffff` | Primary ink |
| `--text-muted` | `#475569` | `#b8b8b8` | Secondary labels, metadata, inactive icons |

### Interactive, Semantic & Mode Colors
| Role | Token | Light | Dark | Soft / Text Pairing |
| --- | --- | --- | --- | --- |
| Primary / Accent / Selected | `--highlight` | `#2362c7` | `#3777dc` | `--highlight-soft`, `--highlight-subtle`, `--highlight-hover`, `--highlight-ink` (`#fff`) |
| Correct / Knows / +4 | `--correct` | `#1e8738` | `#05913A` | `--correct-soft`, `--correct-subtle`, `--correct-text` (`#156a2b` / `#3fd072`) |
| Almost / Partial / 0..+2 | `--almost` | `#c86a00` | `#e39e1d` | `--almost-text` (`#9a4f00` / `#f5b841`) |
| Incorrect / Doesn't know / Negative | `--incorrect` | `#c92a1d` | `#a62d15` | `--incorrect-soft`, `--incorrect-text` (`#ad2116` / `#ff8e7a`) |
| Edit mode | `--edit` | `var(--almost)` | `var(--almost)` | `--edit-soft`, `--edit-text`, `--edit-ink` (`#fff` / `var(--background)`), `--edit-ring` |
| Revision mode | `--revision` | `var(--incorrect)` | `var(--incorrect)` | `--revision-soft`, `--revision-hover` |
| Random / Range mode | `--random` | `#7e22ce` | `#a855f7` | `--random-hover` |
| Copy / Screenshot flash | `--copy` | `#0f172a` | `#ffffff` | `--copy-edge-color` (`var(--highlight)` light / `#fff` dark), `--copy-edge-intensity: 100` |

> **Important accent customization:** Users can change `--highlight` live via `DebugMenu` (synced to `document.documentElement.style` by [debugSettingsCore.ts](src/utils/debugSettingsCore.ts)). Always derive tints via `color-mix(in srgb, var(--highlight) X%, var(--surface))` rather than hardcoding blue.

### Flag Palette (12 Assignable Colors + Transient `gray`)
Defined in [src/constants/flags.ts](src/constants/flags.ts):
- **Primary 5** (always shown in the card flag tray): `red`, `amber`, `green`, `cyan`, `purple`
- **Extra 7** (available for flag palettes/extended filtering): `yellow`, `lime`, `teal`, `blue`, `indigo`, `magenta`, `pink`
- **Transient `gray`**: assigned temporarily when the flag tray opens on an unflagged question (hollow ribbon preview); stripped automatically on close, navigation, blur, or persistence via `stripUnassignedFlags`.
- Shared CSS helpers in `base.css`: `.tab-flag-<color>`, `.history-flag-<color>` (set `color`), and `.flag-color-circle-<color>` (sets `--flag-circle-color`).

### Utility Remapping for Dark Mode
[src/styles/utilities.css](src/styles/utilities.css) remaps common Tailwind color utilities (`bg-slate-100`, `bg-white`, `text-gray-*`, `text-blue-600`, `text-emerald-800`, `text-amber-500`, `text-rose-700/800`, `border-gray-*`, `bg-emerald-50`, `bg-rose-50`, `border-emerald-500`, `border-rose-500`) to semantic CSS variables. **Prefer CSS variables in module stylesheets**, and only use the mapped Tailwind classes in JSX so dark mode stays automatic.

### Shadow Tokens
- `--shadow-card-elevated` / `--shadow-card-editing` — main card & active tabs (includes top specular `inset 0 1px 0 var(--surface-specular)` and 1px hairline ring in light mode).
- `--shadow-card-flat` / `--shadow-card-flat-editing` — used when `:root[data-card-fx='off']` or on secondary cards (`school-card`).
- `--shadow-popover` — dropdown menus (sort, filter).
- `--shadow-modal` — `DebugMenu` and `<dialog>` modals.
- `--shadow-tooltip` — floating tooltip pill.
- `--mode-toggle-track-shadow` / `--mode-toggle-thumb-shadow` — recessed track + elevated sliding thumb.
- `--stats-track-inner-shadow` — recessed progress bar tracks.
- `--photo-shadow` — hero/collage cutout drop shadows controlled by Debug sliders.

---

## 4. Typography

SITO uses a deliberate **3-family variable font stack** configured in [src/styles/base.css](src/styles/base.css):

| Token | Font Family | Digit Behavior | Where Used |
| --- | --- | --- | --- |
| `--app-font-family` | `'Plus Jakarta Sans Text'`, system fallback | **Excludes `U+0030–0039`** so digits fall back to system UI font | Headings, buttons, tabs, nav, badges, tooltips, labels |
| `--app-body-font-family` | `'Geist Text'`, system fallback | **Excludes `U+0030–0039`** | Long reading copy: option text, history items, descriptions, study links |
| `--app-number-font-family` | System UI stack (`-apple-system`, `Segoe UI`, `Roboto`, …) | Native crisp numerals + `font-variant-numeric: tabular-nums` | `RollingNumber`, counters, timers, ranges, scores, percentages |
| `--font-sito` | `'Sito Colander'` (`.ttf` variable, `wght 300–1200`) | Display wordmark font | Brand/display headlines on home page & iPad showcase (`.font-sito`: `wght 1000`, `HOLE 0`, `HRND 100`, `RAND 0`, uppercase, `-0.01em` tracking) |

> **Why digits are excluded from `unicode-range`:** Variable geometric fonts often shift widths between digits. Excluding `0–9` ensures identical metric stability across system numerals in rolling counters and aligned history rows. Only `latin` and `latin-ext` `.woff2` subsets are loaded (Slovak diacritics live in `latin-ext`).

### Type Scale & Tracking
| Token | Size | Typical Use |
| --- | --- | --- |
| `--text-2xs` | `10px` (`0.625rem`) | Toggle switch badges (`on`/`off`), mobile sidebar labels, tooltip descriptions, subject sublabels (`Bio`/`Chem`) |
| `--text-xs` | `11px` (`0.6875rem`) | Badges, tags, tooltip titles, range inputs, sidebar labels (sm+), TOC page numbers |
| `--text-sm` | `12px` (`0.75rem`) | Stats labels, history numbers, buttons in secondary views, study link cards |
| `--text-md` | `13px` (`0.8125rem`) | Mode toggle labels, debug panel headings, history numbers (sm+) |
| `--text-base` | `14px` (`0.875rem`) | Primary body, nav buttons (mobile), stats values, textareas |
| `--text-lg` | `15px` (`0.9375rem`) | Nav buttons (sm+), modal/reader titles |
| `--text-xl` | `16px` (`1rem`) | Large labels |
| `--text-2xl` | `18px` (`1.125rem`) | Question title (`.question-title-heading`), empty state titles, school card titles |
| `--text-3xl` | `20px` (`1.25rem`) | Sub-headings |
| `--font-fluid-base` | `clamp(0.875rem, 1.8dvh, 1rem)` | Option row text (scales gently with viewport height) |

Tracking tokens: `--tracking-tight` (`-0.02em`), `--tracking-snug` (`-0.015em`), `--tracking-ui` (`-0.01em`), `--tracking-subtle` (`-0.005em`), `--tracking-wide` (`0.01em`).

---

## 5. Geometry, Spacing, Line Widths & Layering

### Radii
- `--radius-sm: 0.375rem` (`6px`) — tooltips, tab concave fillets, flag filter buttons, subtle inputs
- `--radius-md: 0.5rem` (`8px`) — icon buttons, editable text boxes, source image frames, school buttons, scroll window inner corners (card)
- `--radius-lg: 0.75rem` (`12px`) — question card, history items, option rows, nav morph buttons, modals, menus
- `--radius-pill: 9999px` — mode toggle, toggle switches, checkboxes, flag circles, progress bar tracks/fills, badges, range pills

### 3-Tier Line / Outline System
Controlled globally from `Debug > Workspace & UI` ([debugSettingsCore.ts](src/utils/debugSettingsCore.ts)):
- `--line-icon: 3px` (`--line-thick`) — Lucide icon strokes (`svg.lucide`), selected option/history outline, active emphasis
- `--line-medium: 2px` — idle option border, icon/nav button border, decorative horizontal rules (`.history-search-bar`, `.question-navigation`, `.history-details`)
- `--line-light: 1.5px` — card frame border, history item idle border, edit input border, stats track border, tooltip border, sidebar divider

### Key Layout & Fluid Spacing Tokens
- `--space-1` (`4px`), `--space-1-5` (`6px`), `--space-2` (`8px`), `--space-2-5` (`10px`), `--space-3` (`12px`), `--space-3-5` (`14px`), `--space-4` (`16px`), `--space-5` (`20px`)
- `--space-shell: 60px` (outer workspace margin on `sm+`)
- `--card-btn-inset: clamp(0.875rem, 2dvh, 1.375rem)` and `--space-card-pad: calc(var(--card-btn-inset) + 1rem)` — ties the floating top-right card action buttons directly to the card's internal padding
- `--space-option-gap: clamp(0.375rem, 0.9dvh, 0.75rem)`, `--space-option-py: clamp(0.5rem, 1.3dvh, 0.875rem)`, `--space-option-px: clamp(0.625rem, 1.5dvh, 0.875rem)`
- `--space-edit-gap: clamp(0.5rem, 1.15dvh, 0.875rem)`
- `--space-title-gap: clamp(0.875rem, 2.5dvh, 1.5rem)`
- `--space-stats-gap: 2rem`, `--space-search-gap: 1.5rem`

### Z-Index Scale
| Token | Value | Layer |
| --- | --- | --- |
| `--z-base` | `1` | Base relative stacking |
| `--z-elevated` | `10` | Main card & bottom nav bar |
| `--z-sticky` | `15` | Mode toggle, school switcher |
| `--z-tab-active` | `16` | Active folder tab (sits over card top border) |
| `--z-scroll-shade` | `19` | History top/bottom gradient scroll fades |
| `--z-scroll-corner` | `20` | Concave corner masks over scroll containers |
| `--z-cutout` | `21` | Ribbon cutouts |
| `--z-ghost` | `22` | Copy screenshot ghost overlay |
| `--z-actions` | `25` | Top-right question card action buttons & flag tray |
| `--z-menu` | `30` | Top bar, sidebar, floating settings button |
| `40` (direct) | `40` | `PageRevealCurtain` |
| `--z-debug` | `60` | Floating `DebugMenu` |
| `--z-tooltip` | `120` | Global `AppTooltipLayer` |

*(Native modal `<dialog>` elements promote to the browser top layer automatically.)*

### Container Query
`.question-stage` declares `container-type: inline-size; container-name: question-stage;`. Tab bars (`TestTabBar`) and single-tab selectors adapt at `@container question-stage (min-width: 35rem)`.

---

## 6. Motion, Morphing & Visual Effects

### Timing & Easing Tokens
- **Curves**:
  - `--ease-fluid: cubic-bezier(0.22, 0.88, 0.32, 1)` — default for nearly every transition, drawer, and view enter
  - `--ease-press: cubic-bezier(0.2, 0.9, 0.25, 1)` — active tactile button presses (`scale(0.92–0.992)`)
  - `--ease-shutter-dip` / `--ease-shutter-pop` — camera-shutter dip-and-pop for Copy feedback
  - `--ease-flash-in` / `--ease-flash-out` — edge-light burst envelopes
- **Durations**:
  - `110ms` (`--duration-press`) — button press scale
  - `140ms` (`--duration-tooltip`) — tooltip fade/slide
  - `180ms` (`--duration-fast`) — hovers, menus, edited badges, icon swaps
  - `220ms` (`--duration-base`) — color/border/opacity transitions
  - `260ms` (`--duration-slide`) — chevrons, edit checkmark slide
  - `280ms` (`--duration-morph`) — drawer grid expansion, tab flex-grow, nav button morphs, mode thumb slide
  - `300ms` (`--duration-view`) — page/view fades
  - `340ms` (`--duration-bar`, `--duration-jump`) — progress bar segments, active item number hop
  - `440ms` (`--duration-roll`) — `RollingNumber` vertical digit roll
  - `700ms–1400ms` — edge-light bursts, shutter (`780ms`), flash (`880ms`), ghost (`900ms`), pulse (`1200ms`), shimmer (`1400ms`)
- **Staggers**: `--stagger-flag-open: 20ms`, `--stagger-flag-close: 18ms` (used for both the Flag tray and School switcher tray).

### Signature Motion Patterns (Reuse These!)
1. **CSS Grid Collapsible Drawers.** Never animate `height` or `max-height`. Use:
   ```css
   .my-drawer { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows var(--duration-morph) var(--ease-fluid), opacity var(--duration-base) var(--ease-fluid); }
   .my-drawer-open { grid-template-rows: 1fr; opacity: 1; }
   .my-drawer-inner { min-height: 0; overflow: hidden; }
   ```
   Always pair closed drawers with `inert={!isOpen}` and `aria-hidden={!isOpen}` so hidden focusables stay out of the tab order.
2. **Alternating `-a` / `-b` Keyframe Retriggers.** To replay a CSS keyframe (copy shutter, `EdgeLight` burst, `useMotionRef`, `useCurrentJumpRef`), toggle between identical `-a` and `-b` animation names instead of forcing synchronous reflows.
3. **`@starting-style` Entry.** Page stages (`.page-transition-stage`), `WorkspaceShell` active layers, and loaders use CSS `@starting-style` for zero-JS mount fade/slide.
4. **Presence Delayed Unmount (`usePresence`).** Keep drawer contents mounted for `290–320ms` after closing (see [useAnimationHelpers.ts](src/utils/useAnimationHelpers.ts)) so closing transitions play before unmounting. Mark settling history rows with `data-drawer-settling="1"` so `ResizeObserver` skips intermediate heights.
5. **GPU Swoosh Scroll (`runSwooshScroll`).** [scrollSwoosh.ts](src/utils/scrollSwoosh.ts) distinguishes short jumps (`glide`, `150–230ms`) from long jumps (`swoosh`: quick exit fade/translate, instant scroll jump, damped approach glide, total `<= 320ms`). Respects `prefers-reduced-motion` and cancels cleanly on user wheel/touch/pointerdown.
6. **EdgeLight Broadcast System.** [EdgeLight.tsx](src/components/common/EdgeLight.tsx) + [edgeLight.ts](src/utils/edgeLight.ts) render a `::before` radial surface spill and `::after` xor-masked perimeter rim glow. Supports `mode="static"` (2D proximity to `sourceRef` or directional) and `mode="burst"` / `channel="copy"` (triggered simultaneously across the card, active tab, fillets, accuracy tracks, and toggle switches when copying a question). Disabled globally by `:root[data-rimlight='off']` or `:root[data-copy-edge-fx='off']`.
7. **Concave Scroll Window Corners & Scroll Shades.** `.scroll-window-corners` overlays radial-gradient cutouts matched to `--corner-bg` (`--surface` inside cards, `--background` in history rail) when scrolled top/bottom/both. `.history-scroll-shades` adds smooth 6-stop vertical fade gradients at the scrolled edges.

### Debug Effect Switches
`DebugMenu` can toggle these root data attributes (keep CSS respecting them when extending matching components):
- `data-theme='dark' | 'light'`
- `data-card-fx='off'` — flattens card & active tabs (removes gradient borders & specular highlight)
- `data-history-fx='off'` — flattens history items
- `data-mode-toggle-fx='off'` — uses compact flat mode toggle sizing
- `data-pill-toggle-fx='off'` — disables toggle sheen/bevel overlay
- `data-bar-track-fx='off'` — flattens progress bar tracks
- `data-stats-fx-{knows|almost|doesnt-know|coverage}='off'` — disables per-segment pill sheen
- `data-rimlight='off'`, `data-copy-edge-fx='off'` — disables `EdgeLight` overlays

---

## 7. Component & Element Reference (Looks, Uses & Functionality)

### 7.1 Navigation & Global Chrome
- **App Sidebar** (`.app-sidebar`, in [App.tsx](src/App.tsx)):
  - **Looks:** Sticky vertical rail (`3.75rem` mobile / `4.5rem` sm+), transparent on `--background`, subtle `1px` right border (`--chrome-border`).
  - **Elements & Use:** Top `SitoLogo` button (jumps to Home), 4 primary nav buttons (`Home`, `Schools`, `Learn`, `Books`) with `aria-current="page"` when active, and bottom `Settings` button (`aria-haspopup="dialog"`). `Learn` shows a small blue live dot (`.sidebar-nav-live-dot`) if an active test session is in progress while browsing another page.
  - **Hidden in Release Version**, replaced by `.floating-settings-btn` fixed bottom-left.
- **Top Bar** (`.app-topbar`):
  - **Looks:** Rendered inside `workspace` only; 3-column grid centering `ModeToggle`.
  - **Left:** `SitoLogo` (clickable home link in dev mode, static mark in Release Version).
  - **Center:** `ModeToggle` + `SchoolBrandBadge` anchored cleanly to its right edge (below it on mobile).
- **`ModeToggle`** ([ModeToggle.tsx](src/components/common/ModeToggle.tsx)):
  - **Looks:** Recessed 3-column pill track (`--mode-toggle-bg`) with a single sliding elevated thumb (`--mode-toggle-thumb-bg`; shifts to `--revision-soft` on Revision, `--highlight-soft`/tinted white on Practice & Test).
  - **Uses & Functionality:** Switches between `Practice`, `Revision`, and `Test`. Shows a morphing blue dot inside `Test` when `hasActiveTest` is true and you are in another mode (with tooltip `"Test in progress"`). Full `role="tablist"` keyboard support: roving `tabIndex`, `ArrowLeft`/`ArrowRight`/`Home`/`End` switch modes and move focus.
- **`SchoolBrandBadge`** ([SchoolBrandBadge.tsx](src/components/common/SchoolBrandBadge.tsx)):
  - **Looks:** Circular recessed well matching `ModeToggle` height. Clicking unfolds a staggered pill tray (`.school-switcher-tray`) horizontally on desktop / vertically downward on mobile.
  - **Uses & Functionality:** Switches active medical faculty (`lfuk` available; `jlfuk`, `upjs` shown dimmed at `0.62` opacity as `"Coming soon"`). Keyboard: `ArrowDown`/`ArrowUp`/`Home`/`End` navigate enabled options; `Escape` or selection closes and restores focus to trigger.
- **`SitoLogo`** ([SitoLogo.tsx](src/components/common/SitoLogo.tsx)):
  - Inline SVG wordmark supporting `glyphSlice="all" | "prefix" | "last"`. Pass `ariaHidden` when inside a button that already carries `aria-label="SITO Home"`.

### 7.2 Folder Tabs & Concave Fillets
- **`SubjectSelector`** ([SubjectSelector.tsx](src/components/question/SubjectSelector.tsx)) & **`TestTabBar`** ([TestTabBar.tsx](src/components/test/TestTabBar.tsx)):
  - **Looks:** Physical manila-folder tabs (`height: 2.5rem + border-w`) sitting flush on top of `.question-card`, pulled down by `margin-bottom: calc(-1 * var(--tab-border-w))` so the active tab merges seamlessly into the card body. Two `6×9px` SVG concave fillets (`TabFillet` / `TestTabFillet`, using `useId()` gradient IDs) curve the outer bottom corners into the card border.
  - **Uses & Functionality:**
    - `SubjectSelector`: Switches `Biology` ↔ `Chemistry` (and exits All-subjects mode when clicking a single tab). Displays the active question number via `RollingNumber` and slides down a colored **bookmark ribbon** (`.subject-tab-flag-ribbon`) matching the question's flag color. Also replays `.copy-tab-shutter-a/b` & seam flash originating from the card center when copied.
    - `TestTabBar`: Variant `'default'` (single `Test` tab with live `X/total` progress) or `'presets'` (`Real Exam` / `Custom` in Setup, `Results` / `Review` in Review). Inactive tabs can hide badges (`hideBadgeWhenInactive`).

### 7.3 Question Card & Action Controls
- **`QuestionCard`** ([QuestionCard.tsx](src/components/question/QuestionCard.tsx)):
  - **Looks:** Primary elevated surface (`.question-card`) with gradient border, inner top specular highlight, fluid padding (`--space-card-pad`), and top-right floating action cluster (`.question-card-actions`).
  - **Action cluster (left to right):**
    1. **Flag button + Color Tray** (`.flag-trigger-btn`, `.flag-color-tray`): Opens a staggered horizontal tray of 5 primary flag color circles + a clear (`×`) circle. Opening on an unflagged question sets a transient `'gray'` hollow ribbon preview; selecting a color assigns it (and in Revision mode, pins the question if the change removes it from the active filter). Escape/outside click closes and strips `'gray'`.
    2. **Copy button** (`IconButton` with `activeTone="copy"`): Copies formatted question + options + result to clipboard (`formatQuestionForClipboard`). Triggers synchronized **shutter dip**, **ghost layer**, and **`EdgeLight` broadcast** across card, active tab, fillets, progress tracks, and toggle switches. Icon turns active for 2s (`Copied` / `Copy failed`).
    3. **Edit button** (`activeTone="edit"`) / **Notes button** (Release Version): Dev mode toggles inline Edit Mode (saving automatically if changes exist when toggling off, or closing if unchanged). Release Version renders a disabled placeholder `NotesIcon` button (`"Notes coming soon"`).
  - **Empty state** (`.question-empty-state`): Used when Revision pool is empty; displays a soft red circular icon, title, description, optional secondary switch-subject CTA, and primary `"Go to Practice"` CTA.
  - **Bottom drawer slot**: Renders `StudyLinksDrawer` above `QuestionNavigation` when not editing and study links exist.
- **`IconButton`** ([IconButton.tsx](src/components/common/IconButton.tsx)):
  - `32×32px` (`h-8 w-8`) bordered square button (`--radius-md`, `--outline-button`). Supports `activeTone: 'highlight' | 'edit' | 'copy'`, `data-tooltip`, `ariaPressed`, and `disabled` (`opacity-40`).
- **`ToggleSwitch`** ([ToggleSwitch.tsx](src/components/common/ToggleSwitch.tsx)):
  - Pill switch (`2.75rem × 1.5rem`, or `4rem` when `size="wide"`) with dual sliding text track (`off`/`on` or custom badges) and embedded `EdgeLight` copy listener. Supports `activeColor: 'highlight' | 'revision' | 'random'` and `isModified` (shows amber modified dot + label tint in Edit/Test Custom mode). Used for `All subjects`, `Random`, `Adaptive`, and Test `Time`.

### 7.4 Option Rows & Custom Checkboxes
- **`QuestionOptionList`** ([QuestionOptionList.tsx](src/components/question/QuestionOptionList.tsx)):
  - **Looks:** Vertical stack of `.question-option` cards (`--radius-lg`, body font `Geist Text`, fluid size `--font-fluid-base`). Uses an inset `box-shadow` on `::after` instead of real CSS `border` so switching from `2px` idle border to `3px` selected border **never shifts text**.
  - **States:**
    - `interactive` (idle): `--surface` fill, `2px --border` ring; hover adds `6%` `--highlight` tint + `--highlight` ring.
    - `selected`: `15%` `--highlight` tint + `3px --highlight` ring.
    - `correct` (evaluated): `15%` `--correct` tint + `3px --correct` ring.
    - `incorrect` (evaluated & wrongly selected): `15%` `--incorrect` tint + `3px --incorrect` ring.
  - **Checkbox (`.circle-checkbox`):** Solid borderless `16×16px` circle (`--control-bg`) that pops to solid `--highlight` with a springy (`cubic-bezier(0.2, 1.32, 0.4, 1)`) white SVG checkmark mask on `:checked`. Associated with the option text span via `useId()` + `aria-labelledby`. Keys use `option.label`.
  - **Row drawer:** Hidden rows collapse via `.question-option-drawer-hidden` (`grid-template-rows: 0fr`). Scrollable lists show `.scroll-window-corners-card`.

### 7.5 Bottom Navigation Morph
- **`QuestionNavigation`** ([QuestionNavigation.tsx](src/components/question/QuestionNavigation.tsx)):
  - Separated from the card body by a `2px --border` top line.
  - Uses 3 morphing buttons (`.nav-morph-btn`, height `2.5rem`, `--radius-lg`) with sliding horizontal slot tracks (`.nav-morph-track`) and two flex spacers (`.nav-morph-spacer`):
    | State | Left Button | Left Spacer | Middle Button | Right Spacer | Right Button |
    | --- | --- | --- | --- | --- | --- |
    | Normal (unevaluated) | `←` icon (`2.5rem`) | expanded | **Check Answer** (`8.25rem`, primary blue) | expanded | `→` icon (`2.5rem`) |
    | Evaluated | `←` icon (`2.5rem`) | expanded | Try Again (`4.5–6.25rem`, secondary) | expanded | `→` icon (`2.5rem`) |
    | Edit Mode | Reset to default (`7.25–9rem`, secondary) | expanded | Cancel (`4.5–6.25rem`, secondary) | **collapsed** (sits beside Save) | **Save correction** (`7.25–8.75rem`, amber `--edit`) |
  - Hovering arrow buttons nudges the arrow glyph `±2px` horizontally.

### 7.6 Edit Mode (In-Place Morph)
When editing is toggled on (dev mode only):
- **Question & Options morph into bordered editable boxes** (`.question-title-morph-editing`, `.option-text-morph-editing`) with `field-sizing: content` auto-growing textareas, integrated floating border label (`Question` sitting on top edge), and amber focus ring (`--edit-ring`).
- **`.edit-answer-mark`:** Checkboxes cross-morph into `24×24px` (scaled `0.6667` to sit cleanly in the slot) red/green sliding `×`/`✓` correctness toggles.
- **`FieldResizeHandle`** ([FieldResizeHandle.tsx](src/components/question/FieldResizeHandle.tsx)): Bottom-right pointer-captured vertical drag handle (`ns-resize`) with double-click to reset. Sets `data-resizing="true"` to disable transitions during drag and clears it on finish or unmount. Heights are keyed per `${subject}:${question.id}` inside `QuestionCard`.
- **Source Images Drawer** (`edit-source.css`): `SourceImageSlot` is **lazy-loaded** and `sourceImageUtils.ts` (containing the `476K` URL glob map) is **dynamically imported only when `isEditing && !isReleaseVersion`**. Shows original question scan + answer key scan side-by-side (`sm+`) with shimmer placeholder → smooth crossfade, plus a collapsible boxless divider toggle (`Hide Images` / `Reference images`).
- **Section Override & Flag Arrays**: Collapsible bar above the question box allowing forced section override (`knows`, `almost`, `doesnt-know`, or `auto` showing real state) and quick flag selection.
- **Modified Indicators**: Amber `ModifiedIcon` badges appear on any changed field label (`.edit-element-icon-field`), option correctness mark (`.edit-mark-badge`), or test config field.
- **Validation & Error Drawer**: `.edit-error-drawer` expands (`role="alert"`) if question text is empty, any answer is blank, or zero answers are marked correct.
- **Save behavior**: Content edits reset option ordering, clear question stats while preserving any assigned flag, store compact overrides in `localStorage`, and close edit mode with a `290ms` delayed draft cleanup.

### 7.7 Statistics Header & Progress Bars
- **`AccuracyProgressBar`** ([AccuracyProgressBar.tsx](src/components/stats/AccuracyProgressBar.tsx)):
  - Uses recessed pill tracks (`.accuracy-bar-track`) whose `flex-grow` matches each segment's count (`--segment-grow`). Zero-count tracks collapse smoothly to `0` width/opacity. Empty datasets show one neutral empty track.
  - **3 variants:**
    - `practice`: Green (`Knows`), Amber (`Almost knows`), Red (`Doesn't know`)
    - `revision`: Green (`Revised in this run`), Red (`Left to revise now`)
    - `test-review`: Green (`Perfect +4`), Amber (`Partial 0 to +2`), Red (`Negative −2 to −4`)
  - Includes a right-aligned chevron button (`.stats-collapse-btn`) controlling the `#stats-details-drawer` grid drawer (persisted in `localStorage`).
- **`StatsDetails`** ([StatsDetails.tsx](src/components/stats/StatsDetails.tsx)):
  - **Practice:** Coverage bar (`Answered X/N` vs `Left`), `Mastery %` (or `—`).
  - **Revision:** `Mastery %`, `Revised`, `Forgetting` (red highlight when > 0).
  - **Flag summary row:** Colored bookmark icons with rolling counts for every active flag color.

### 7.8 History Sidebar
- **`QuestionHistory`** ([QuestionHistory.tsx](src/components/history/QuestionHistory.tsx)):
  - **Virtualized list** using `Float64Array` prefix-sum offsets, binary search windowing, `360px` overscan, and `ResizeObserver` height measurement (resets measured cache on `> 4px` container width change).
  - **Deferred filtering:** Uses `useDeferredValue` for search/sort/flag filter/stats; displays a subtle top loading hairline (`.loading-hairline-active`) and `0.7` opacity (`.history-list-stale`) while stale.
  - **Scroll persistence:** Saves per-scope (`prac:Biology`, `rev:all`, etc.) scroll positions in `localStorage` via `deferredPersistence`, skips writes during swoosh animations, and protects initial mount restore.
  - **Auto-scroll:** Swooshes the current question into view only after confirming a valid target index; cancels immediately on user scroll/touch/pointerdown.
- **`HistorySearchAndSort`** ([HistorySearchAndSort.tsx](src/components/history/HistorySearchAndSort.tsx)):
  - Minimal bottom-bordered search line (`.history-search-bar`) that highlights `--highlight` on hover/focus (`:has()`), paired inline with a listbox sort trigger (`Ascending`, `Descending`, `Least known`, `Best known`; full arrow/Home/End/Escape handling via [useListboxDropdown.ts](src/utils/useListboxDropdown.ts)).
  - **Mode-aware toggle row:**
    - Practice: `Random` toggle (purple) + collapsible pill range inputs (`start – end`, `.history-range-input`) + `All subjects` toggle (blue).
    - Revision: `Adaptive` toggle (red/blue) + collapsible pill range inputs when adaptive is OFF + `All subjects` toggle (red).
  - **Flag/source filter strip:** Practice filters by `Any flagged` or specific colors; Revision filters by `Not-known` (`ReviseIcon`) + specific flag colors (at least one source remains active).
- **`HistoryItem`** ([HistoryItem.tsx](src/components/history/HistoryItem.tsx)):
  - Low-sitting card (`.history-item`) with question number (stacked with `Bio`/`Chem` sublabel when All subjects is on), bookmark ribbon slot (`.history-flag-slot`), 2-line clamped Slovak question text, mastery/state icon+percentage, and expand chevron.
  - Current item gets `3px --highlight` inset outline, subtle highlight fill (fades when expanded), and upward number hop (`useCurrentJumpRef`).
  - Expanding opens a grid drawer showing all options with read-only circular checkboxes and correct/incorrect coloring.

### 7.9 Test Mode (`test-mode.css`)
1. **`TestSetupView`** ([TestSetupView.tsx](src/components/test/TestSetupView.tsx)):
   - Tabs: `Real Exam` (100 Bio + 100 Chem, 180 min) and `Custom` (editable, persisted separately).
   - **Resume banner** (`.test-resume-banner`): Shown whenever an active `TestSession` exists (`In progress · answered/total`, `Discard`, `Resume`).
   - **Read-only specs view**: Title, active inclusion filter pills (`Known`, `Unknown`, `Unanswered`, `Keeps forgetting`, flag pills), Bio/Chem cards (hero question count, range, max pts), totals strip (`Total`, `Max score`, `Time`), and Slovak **Bodovanie** scoring info box.
   - **Edit Custom mode** (top-right edit button): Morphs specs into Bio/Chem `SubjectConfigPanel` steppers (`−10`/`+10`, range inputs with live draft flushing on Save), inclusion filter chips, flag icon filters, and `Time` toggle + duration input (`1–600 min`). Footer morphs to `Reset` / `Cancel` / `Save`.
   - **Right rail:** Past test history sorted by `Newest`/`Oldest`/`Highest`/`Lowest` with clickable cards opening `TestReviewView` and disambiguated trash delete buttons.
2. **`TestActiveView`** ([TestActiveView.tsx](src/components/test/TestActiveView.tsx)):
   - Header: Single `Test` tab (`X/total`) + `TestTimerPill` (countdown when timed with amber warning `<= 10m` and pulsing urgent red `<= 2m` auto-submitting at `00:00`; elapsed clock when untimed) + `Finish Test` button.
   - Main card: Flag button (`F`), conditional `role="alert"` confirm-submit bar (only when unanswered or flagged items remain), animated `Flagged` / `0 correct` meta badges, question title, `QuestionOptionList` (shortcuts `1–4` / `a–d`), bottom nav with `←`, morphing **`None` / `0 correct ✓` / `Submit`** button (shortcuts `0` / `n`), and **`→` / `Finish`** button.
   - Missing question fallback renders a recovery empty state with `Discard test` and `Finish & grade` instead of crashing/returning `null`.
   - Right rail: Square question navigator grid (`.test-nav-grid`, `.test-nav-square` states: unvisited, visited, answered, current, flagged ribbon).
   - Stats bar: `Answered` (green), `Flagged` (amber), `Unanswered` (neutral). `TestElapsedClock` skips state ticks while inside a collapsed `aria-hidden="true"` drawer; `TestTimerPill` always ticks so timeout auto-submit remains accurate.
3. **`TestReviewView`** ([TestReviewView.tsx](src/components/test/TestReviewView.tsx)):
   - Tabs: `Results` (summary) and `Review` (question-by-question). Shortcut `S` toggles tabs; `F` jumps to next flagged question.
   - **Results tab:** Hero score & percentage with progress bar, Bio/Chem breakdown cards, LFUK weighted score note (`42% + 42% = 84%`), dynamic score distribution bar chart (built from `+4, +2, 0, -2, -4` union any non-standard scores).
   - **Review tab:** Full option breakdown showing `+1` / `−1` per-option deltas (`.test-option-delta-plus` / `-minus`), read-only checkboxes bound via `aria-labelledby`, and `StudyLinksDrawer` (`variant="review"`).
   - **Right rail:** Virtualized `VirtualTestSideList` with search and filter (`All`, `Mistakes`, `Perfect`, `Lowest`, `Highest`); scroll resets on `${filter}:${search}`. Arrow navigation stays strictly inside active filter bounds.

### 7.10 Study Materials (`study-materials.css`)
- **`StudyLinksDrawer`** ([StudyLinksDrawer.tsx](src/components/study/StudyLinksDrawer.tsx)): Collapsible drawer below question/review cards listing primary + supplementary references (sorted primary first) with printed vs PDF page ranges and spread side hints (`left`/`right`).
- **`StudyLibraryView`** ([StudyLibraryView.tsx](src/components/study/StudyLibraryView.tsx)): Catalog browser for all 84 Bio + Chem materials. Composable subject pills, category chips (`role="group"`, `aria-pressed`), and diacritic-insensitive search (`NFD` + strip `\p{Diacritic}`, cached in a `WeakMap`). Shows local availability badges conservatively (only true when confirmed by `_availability.json`).
- **`PdfViewerDialog`** ([PdfViewerDialog.tsx](src/components/study/PdfViewerDialog.tsx)): Lazy-loaded native modal `<dialog className="study-reader-dialog">` with blurred backdrop, page jump form (`onBlur` commit + `Go` submit), Google Drive fallback link, collapsible reference/TOC sidebar (narrowest-span active highlight), and explicit focus to close button after `showModal()`.

### 7.11 Schools View (`schools.css`)
- **`SchoolsView`** ([SchoolsView.tsx](src/components/schools/SchoolsView.tsx)): Responsive 1/2/3-column grid of `.school-card` tiles showing faculty logo, status badge (`Available` vs dashed `Coming soon`), description, subject tags, exam format line, live answered progress on active school, and `.school-btn` action buttons.

### 7.12 Tooltips (`tooltip.css`)
- **`AppTooltipLayer`** ([AppTooltipLayer.tsx](src/components/common/AppTooltipLayer.tsx)): Single global fixed portal reading `data-tooltip` and optional `data-tooltip-placement` (`top`/`bottom`/`left`/`right`). Supports two-line tooltips split on `\n` (title + muted description). Flips/shifts automatically to stay inside viewport and avoid interactive obstacles (skipping `[inert], [aria-hidden="true"]`). Binds/restores `aria-describedby` on the active anchor.
- **Usage:** Just add `data-tooltip="Short label"` (or `"Title\nDetail"`). Never build custom per-component CSS tooltips or rely on browser `title` attributes in the workspace.

### 7.13 Home / Marketing Page (`pages.css` & `home.css`)
- Served both inside `index.html` (`activePage === 'home'`, lazy-loaded with `pages.css`) and standalone via `home.html` (single CSS bundle `home-*.css`, Tailwind v4 scoped to `components/home`).
- Full-bleed breakout via `--home-bleed` (reset to `0px` inside `.home-standalone-shell`).
- Key visual elements:
  - `HomeHeroSection` + `HomeDisplayTitle` (`Sito Colander`, `fetchPriority="high"` cutouts).
  - `SitoStrainerDome` & `SieveStudentsCollage`: WebP cutouts processed with canvas halftone/print effects via [photoEffects.ts](src/utils/photoEffects.ts) (async `toBlob` + object URLs + main-thread frame yielding).
  - `AppIpadShowcase`: Interactive iPad preview with rAF-coalesced thumb-follow physics ([thumbFollow.ts](src/utils/thumbFollow.ts), [pointerTracker.ts](src/utils/pointerTracker.ts)), multi-select Chemistry support, and accessible `role="tabpanel"` switching.
  - `PricingTickets` & `TicketStamp`: Perforated ticket visuals with stamped badges.
  - `HomeModals`: Native modal `<dialog className="home-modal-dialog">` with `closedby="any"` and pointer light-dismiss fallback.
  - Below-the-fold sections (`.home-compare-section`, `.home-pricing-section`, `.home-about-footer`) use `content-visibility: auto; contain-intrinsic-block-size: auto 700px;`.

### 7.14 Debug / Settings Panel (`debug-panel.css`)
- **`DebugMenu`** ([DebugMenu.tsx](src/components/debug/DebugMenu.tsx)): Lazy-loaded draggable floating panel (`max-width: 24.5rem`, `--z-debug`, `--shadow-modal`) with two pill tabs (`Appearance` and `Debug`). Allows live tuning of theme, accent color, line weights, surface/history/bar/toggle FX, rimlight, copy flash, shadows, thumb follow, photo effects, fake stats seeding/backup, and Release Version toggle. Collapsible `.debug-group-drawer` sections use grid `0fr → 1fr`.

---

## 8. Functional & Domain Mechanics

### Mastery & Knowledge Classification ([scoringUtils.ts](src/utils/scoringUtils.ts))
- Constants: `INITIAL_MASTERY = 0.35`, `ALPHA_CORRECT = 0.48`, `ALPHA_INCORRECT = 0.50`, `INCORRECT_MIN_WEIGHT = 0.5`, `KNOWS_THRESHOLD = 0.80`, `ALMOST_THRESHOLD = 0.40`.
- `KnowledgeState`:
  - `unanswered`: `attempts === 0`
  - `knows`: `mastery >= 0.80`
  - `almost`: `0.40 <= mastery < 0.80`
  - `doesnt-know`: `mastery < 0.40`
- `forcedState` overrides displayed section without altering real `mastery`, `correct`, `incorrect`, or `streak`.
- `recordQuestionAttempt` guards against non-finite `weight` (defaults to `1`).
- Revision pool includes questions where `needsRevision(stats)` (`almost` or `doesnt-know`) and/or matching selected flag colors. Adaptive revision re-queues incorrect answers via `scheduleIncorrectRetry` and clears them on selection/correct answer.

### LFUK Real Exam Scoring ([testUtils.ts](src/utils/testUtils.ts))
- Default Real Exam: `100 Biology + 100 Chemistry`, `180 min` timer (`1–600 min` allowed), `4` options per question (`0–4` may be correct).
- Each option scores independently: **`+1`** for selecting a true option or leaving a false option blank, **`−1`** for a mistake. Question totals are `+4, +2, 0, −2, or −4`.
- Confirming `None` marks `0 correct` explicitly (+4 if truly 0 correct).
- Overall LFUK weights: **`42% Biology + 42% Chemistry = 84%`**.
- Finishing a test records attempts into overall stats **only for visited/answered questions** (`applyTestResultToStats`).

### Persistence & Storage Keys ([storage.ts](src/constants/storage.ts), [storageUtils.ts](src/utils/storageUtils.ts))
- All writes go through [deferredPersistence.ts](src/utils/deferredPersistence.ts) (`schedulePersist`, with per-task `try/catch`).
- `App.tsx` uses **prev-value ref comparisons** (never `didMount*Ref` booleans) so React `StrictMode` double-mounts never overwrite `localStorage`.
- Questions use a **compact v2 overrides format** (`{ version: 2, overrides: { Biology: {...}, Chemistry: {...} } }`) storing only user-edited questions; removing all edits removes the key entirely. Legacy full-array format remains readable.
- Key list: `testovac-question-stats`, `testovac-questions`, `testovac-practice-position`, `testovac-stats-collapsed`, `testovac-debug-settings-v2`, `testovac-fake-stats-backup`, `testovac-fake-test-history-backup`, `testovac-test-history`, `testovac-test-config`, `testovac-custom-test-config`, `testovac-active-test`, `testovac-flag-palette`, `testovac-practice-all-subjects`, `testovac-revision-all-subjects`, `testovac-revision-adaptive`, `testovac-selected-school`, `testovac-history-view-state`, `testovac-history-scroll-anchors`.

### Keyboard & Accessibility Contract
- Global arrow navigation guard ([keyboardNav.ts](src/utils/keyboardNav.ts)): `shouldIgnoreGlobalArrowNav` suppresses global `ArrowLeft`/`ArrowRight` inside text inputs, sliders, `textarea`, `select`, `contentEditable`, `[role="listbox"]`, `[role="tablist"]`, `dialog`, or when any `dialog[open]` is present.
- `blurControlOnArrowNav` blurs buttons/checkboxes on arrow navigation to prevent stray blue focus rings flashing mid-navigation.
- Modals use native `<dialog>` with `showModal()`, `closedby="any"`, Safari pointer backdrop fallback, and explicit focus management.
- All focusable custom controls define `:focus-visible` using `outline: var(--outline-primary) solid var(--highlight)` (or `--edit` in edit controls).
- Checkboxes & options associate labels via `useId()` + `aria-labelledby`.
- Dynamic state changes (e.g., submit confirmation, edit errors, copied toast) use `role="alert"` / `aria-live="polite"` only while actually active/visible.

---

## 9. Modular CSS Map & Agent Checklists

### Where to Put New Styles
| File | Owns |
| --- | --- |
| `src/styles/base.css` | `@font-face` rules, `:root` & dark tokens, resets, scrollbars, flag mappings, page reveal curtain |
| `src/styles/controls.css` | `ModeToggle`, `IconButton`, flag tray & circles, `.circle-checkbox`, search bar, sort menu, range drawer, `ToggleSwitch` |
| `src/styles/rolling-number.css` | `RollingNumber` vertical clip/slide animations |
| `src/styles/subject-tabs.css` | App shell, sidebar, top bar, `SchoolBrandBadge`, workspace tab/control layers, folder tabs & SVG fillets |
| `src/styles/random-range.css` | Revision/test flag icon filter buttons (`.revision-source-btn`) |
| `src/styles/question-card.css` | Stats header/tracks/bars, elevated `question-card`, workspace card layers, scroll corners, option list & states, empty state |
| `src/styles/edit-source.css` | Edit images toggle, collapsible drawers, source image slots & shimmer, modified badges |
| `src/styles/edit-morph.css` | Edit answer checkmark morph, title/option morph boxes, border labels, textareas, resize handle |
| `src/styles/navigation.css` | Bottom nav bar, `.nav-morph-btn`, sliding slot tracks & spacers |
| `src/styles/history.css` | History rail, workspace side layers, scroll shades, low-sitting `.history-item`, bookmark ribbon, number jump |
| `src/styles/test-mode.css` | Test tabs, setup specs/config, resume banner, active timer/navigator/None button, review summary/distribution |
| `src/styles/debug-panel.css` | Floating draggable `DebugMenu`, tabs, collapsible groups, sliders & swatches |
| `src/styles/tooltip.css` | Global `AppTooltipLayer` pill & rotated directional arrow |
| `src/styles/edge-light.css` | Reusable dynamic rim light & radial spill overlay + copy broadcast |
| `src/styles/study-materials.css` | `PdfViewerDialog`, `StudyLinksDrawer`, `StudyLibraryView` |
| `src/styles/schools.css` | `SchoolsView` grid, `.school-card`, `.school-btn`, `.school-badge` (imported by `SchoolsView.tsx`) |
| `src/styles/pages.css` | Home marketing page sections, cutouts, iPad showcase, pricing tickets, `HomeModals` (loaded with `home.html` / lazy `HomeView`) |
| `src/styles/utilities.css` | `@media (prefers-reduced-motion: reduce)` overrides & dark-theme Tailwind utility remappings |

### Checklist When Expanding the App
**DO:**
- Reuse existing CSS variables (`--surface`, `--highlight`, `--duration-morph`, `--ease-fluid`, `--radius-lg`, `--line-medium`, `--outline-button`).
- Edit the matching module in `src/styles/` directly.
- Use `inset box-shadow` on `::after` (like `.question-option`) when border thickness changes between states so layout never jumps.
- Use CSS Grid `0fr → 1fr` drawers with `inert` and `aria-hidden` when closed.
- Use native `<dialog>` with `showModal()` for new modals, and guard global keyboard shortcuts against `dialog[open]` and `.settings-modal-window-open`.
- Add `useId()` for SVG gradient IDs and form/checkbox `aria-labelledby` links.
- Add `RollingNumber` with `tabular-nums` for dynamic counts, scores, and question numbers.
- Add `data-tooltip` for icon-only or terse controls.
- Register new animated/transitioning selectors in `src/styles/utilities.css` under `prefers-reduced-motion: reduce`.
- Lazy-load large secondary views, data JSONs, or asset globs.
- Add `lang="sk"` to Slovak exam content and keep workspace UI chrome in English.
- Run `npm run lint && npm test && npm run build` for routine verification.

**DON'T:**
- Don't put new styles in `src/index.css`.
- Don't hardcode hex colors or raw Tailwind palette colors that aren't mapped in `utilities.css`.
- Don't animate `height`/`max-height` on collapsible drawers.
- Don't import `pages.css` statically from `App.tsx` or `HomeView.tsx` (keep it paired in `App.tsx`'s lazy loader so `home.html` never double-links it).
- Don't import `sourceImageUtils.ts` or `studyLinks*.json` eagerly on the main path.
- Don't use `didMount*Ref` boolean guards for persistence effects (breaks under React `StrictMode`; compare against a prev-value ref instead).
- Don't call `setState` synchronously inside `useEffect` (breaks `oxlint`'s `react(set-state-in-effect)`).
- Don't run Chrome DevTools or browser screenshots without asking the user first (per `AGENTS.md`).
