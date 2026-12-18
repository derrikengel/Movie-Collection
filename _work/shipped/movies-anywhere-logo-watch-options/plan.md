# Plan: Movies Anywhere Logo in Watch Options

**Spec**: `_work/shipped/movies-anywhere-logo-watch-options/spec.md`
**Branch**: master
**Work type**: change-to watch-options
**Feature doc**: watch-options

## Context

On a movie detail page, `src/components/detail/MovieServices.vue` renders the "Watch Now" button,
the "Other watch options" button, and the Watch Options modal (a native `popover`). This increment
fixes when "Other watch options" appears (today it counts only services with a link, so
*Mission: Impossible – Fallout*, with a quality-only Fandango entry, gets no button) and puts the
Movies Anywhere logo inside that button when the movie is Movies Anywhere compatible. Everything
lives in that one component; the unit of work is the `movies-anywhere-logo-watch-options` feature,
landing as a single commit on `master`. The watch options area has no feature doc yet, so the final
step creates `_features/watch-options.md` at area level.

---

## Key Decisions

- **Watch option count replaces `linkedServices`**: a new computed counts services with a `url` or a
  `quality`, plus one if `movie.disc_format` is set. "Other watch options" shows when
  `primaryService && watchOptionCount > 1`. `linkedServices` (line 78) is used only by the button's
  `v-if`, so it is removed. `primaryService` and the modal are unchanged, as the spec requires.
- **Movies Anywhere compatible**: `movie.movie_services` has an entry with
  `service === 'movies_anywhere'` and a `url` or a `quality`. Same predicate as a watch option,
  restricted to that service, so a shared helper (`isWatchOption(svc)`) serves both.
- **Logo colors: the `light` variant, white mark on a purple tile (revised 2026-12-18).** Planned as
  purple on white; after seeing it, the user switched to `'svc-movies-anywhere light'` because it works
  fine on the dark background. Measured contrast: purple tile vs `--blue-950` page 3.10:1 (passes WCAG
  1.4.11's 3:1), white mark on purple 6.41:1. A template comment records the choice, since it bypasses
  `serviceClass()`. Fills come from `--brand-fg` / `--brand-bg` via the `:global(.brand-fg)` /
  `:global(.brand-bg)` rules shared with `.primaryIcon`, so the button's hover `color` change does not
  recolor the logo.
- **Logo markup and accessible name**: a `<span role="img" aria-label="Movies Anywhere" v-html=...>`
  as the first child of the "Other watch options" `<button>`. The button's accessible name becomes
  "Movies Anywhere Other watch options" and the visible text stays "Other watch options". Being a
  child of the button, a click on it opens the modal with no extra handler.
- **Logo size: `--text-2xl` (24px), the same as the "Watch Now" icon (user's choice, 2026-12-18).**
  `.primaryIcon` and `.optionsLogo` share one rule. The button `gap` is `--size-2`, and its top spacing
  moved from `padding-top` to `margin-top`. Measured in Chromium: the button is 24px tall with the logo
  and 17px without; logo and text stay on one line at 320px, centers aligned.
- **Test harness: adds `@vue/test-utils` as a dev dependency.** This is the project's first component
  test; nothing installed can mount a Vue SFC with props today. `@vue/test-utils` is the official
  Vue 3 mounting library and works under Vitest's jsdom environment. Convention established here:
  component specs live in the component area's `__tests__/` folder (the folder
  `src/components/detail/__tests__/` already exists, empty), start with
  `// @vitest-environment jsdom`, mount with `mount()` from `@vue/test-utils`, and find elements by
  text, role or ARIA attributes, never by CSS Module class names (they are hashed, per
  `docs/testing.md`).
- **jsdom has no Popover API** (checked: `node_modules/jsdom/lib` has no `showPopover`). The click
  handlers call `popoverEl?.showPopover()`, which would throw. The spec stubs
  `HTMLElement.prototype.showPopover` / `hidePopover` in `beforeEach` with an implementation that
  records the element it was called on (e.g. sets `data-test-open`), and asserts the recorded element
  is the one containing the "Watch Options" heading. Restore in `afterEach`. *(Done during Step 1's
  review: the stub, `attachTo: document.body`, and helpers that ignore elements inside `[popover]` are
  already in `MovieServices.spec.js`; Step 2 reuses them.)*
- **Step 1 review also made the component accessible (2026-12-18)**: the "Watch Now" service icon is
  `role="img"` with the service name as its label (the only place the service is named); purely
  decorative icons are `aria-hidden`; the popover is `role="dialog"` labelled by its heading; triggers
  carry `aria-haspopup="dialog"`; opening goes through `openOptions(event)`, which moves focus to the
  Close button, and the popover's `toggle` handler returns focus to the trigger. The Movies Anywhere logo
  in Step 2 must keep the "Other watch options" button's `@click="openOptions"`. Judge icons against
  WCAG (is the icon the only carrier of its meaning?), not a blanket `aria-hidden` rule.
- **Commands** (from `.agents/config/stack.md`): run from PowerShell or a `C:\...` path. Tests:
  `npm test`; a single file: `npx vitest run src/components/detail/__tests__/MovieServices.spec.js`.
  Build: `npm run build`. Dev server for manual checks: `npm run dev`.
- **Fixtures**: plain movie objects in the spec file shaped like the store's rows:
  `{ title, disc_format, movie_services: [{ id, service, quality, url }] }`. Expected outcomes come
  from the spec's scenarios (Fallout, Gladiator, Sinners, Inception, Barbie, Arrival, Dune), not from
  re-deriving the component's logic.
- **No E2E and no schema change.** The spec says a component test is enough. Quality-only services
  are legacy imported data (memory: legacy import cleanup planned separately); this increment only
  has to count them correctly.

---

## Steps

Each step is designed to be completed independently in its own context window.
The step heading contains a ready-to-use prompt you can paste into a new session.

---

### Step 1 — Show "Other watch options" whenever there is more than one watch option

> **Prompt**: Implement Step 1 of `_work/shipped/movies-anywhere-logo-watch-options/plan.md`. First install
> `@vue/test-utils` as a dev dependency (`npm install -D @vue/test-utils`, from PowerShell). Then
> write `src/components/detail/__tests__/MovieServices.spec.js` (first line
> `// @vitest-environment jsdom`), mounting `@/components/detail/MovieServices.vue` with fixture
> `movie` props and finding the "Other watch options" button by its text. Test, from the spec's
> scenarios: Fallout (Apple TV 4K with link + Fandango 4K quality-only, no link) shows the button;
> Gladiator (Apple TV 4K with link + `disc_format: '4K Blu-Ray'`) shows it; Sinners (only Movies
> Anywhere 4K with link, no disc) does not. Run
> `npx vitest run src/components/detail/__tests__/MovieServices.spec.js` and confirm the Fallout and
> Gladiator cases fail (RED). Then in `MovieServices.vue` replace `linkedServices` with a
> `watchOptionCount` computed (services with a `url` or `quality`, plus 1 for `disc_format`) via an
> `isWatchOption(svc)` helper, and change the button's `v-if` to
> `primaryService && watchOptionCount > 1`. Leave `primaryService` and the modal alone. Follow
> CLAUDE.md code style (4 spaces, single quotes, no column alignment). End state: `npm test` green.

**What to build**:
- `package.json` / `package-lock.json`: `@vue/test-utils` in `devDependencies`.
- `src/components/detail/__tests__/MovieServices.spec.js` (new): fixtures for Fallout, Gladiator and
  Sinners; a small helper that finds the button whose text is "Other watch options".
- `src/components/detail/MovieServices.vue`: add `isWatchOption(svc)` (`!!(svc.url || svc.quality)`)
  and `watchOptionCount` computed; delete `linkedServices`; update the button `v-if` (line 12).

**Test first**:
- Write the three cases above in `MovieServices.spec.js`.
- Each asserts only whether a button reading "Other watch options" is rendered, and for Fallout and
  Gladiator that the "Watch Now" link points at the Apple TV fixture URL (the scenario's first Then).
- Run `npx vitest run src/components/detail/__tests__/MovieServices.spec.js`: Fallout and Gladiator
  fail, Sinners passes (current code already hides it for one linked service).

**Validation**:
- [Automated]: `npm test`: all existing specs plus the three new cases pass.
- [Manual]: `npm run dev`, open `/mission-impossible-fallout-2018` (or Fallout's real slug): "Other
  watch options" now appears under "Watch Now" and opens the modal listing Apple TV and Fandango.
  Open a movie with a single linked service and no disc: no "Other watch options".

---

### Step 2 — Movies Anywhere logo inside "Other watch options"

> **Prompt**: Implement Step 2 of `_work/shipped/movies-anywhere-logo-watch-options/plan.md`. Step 1 is done:
> `@vue/test-utils` is installed, `src/components/detail/__tests__/MovieServices.spec.js` exists, and
> `MovieServices.vue` has an `isWatchOption(svc)` helper and a `watchOptionCount` computed. Add cases to
> that spec, one behavior at a time, confirming each fails before implementing: Inception (Fandango 4K
> link + Movies Anywhere 4K link) shows an element with `role="img"` and `aria-label="Movies Anywhere"`
> inside the "Other watch options" button, before its text; Barbie (Movies Anywhere 4K link + YouTube
> HD link, so Movies Anywhere is primary) also shows it; Arrival (Apple TV HD link + Movies Anywhere HD
> quality-only) shows it; Dune (Apple TV 4K link + YouTube HD link) shows the button with no such
> element; clicking the logo in Inception opens the Watch Options popover. jsdom has no Popover API:
> stub `HTMLElement.prototype.showPopover`/`hidePopover` in `beforeEach` to record the element it was
> called on, restore in `afterEach`, and assert the recorded element contains the "Watch Options"
> heading. Then implement in `MovieServices.vue`: an `isMoviesAnywhereCompatible` computed (a
> `movies_anywhere` service that `isWatchOption`), and a
> `<span v-if="isMoviesAnywhereCompatible" role="img" aria-label="Movies Anywhere"
> :class="[s.optionsLogo, 'svc-movies-anywhere']" v-html="moviesAnywhereIcon" />` as the button's first
> child. Style `.optionsLogo` like `.primaryIcon` (flex-centered, `flex-shrink: 0`, a `font-size` for
> the 1em SVG) with `:global(.brand-fg)`/`:global(.brand-bg)` fills, and no `light` class, so it renders
> purple on a white tile. CSS properties alphabetized, tokens only. Run `npm test` (PowerShell) until
> green, then do the manual check.

**What to build**:
- `src/components/detail/__tests__/MovieServices.spec.js`: Inception, Barbie, Arrival, Dune fixtures
  and the popover stub.
- `src/components/detail/MovieServices.vue`:
  - `isMoviesAnywhereCompatible` computed.
  - The logo `<span>` inside the "Other watch options" button, before the text.
  - `.optionsLogo` rule, plus `.optionsLogo :global(.brand-fg)` (`fill: var(--brand-fg)`) and
    `.optionsLogo :global(.brand-bg)` (`fill: var(--brand-bg)`); adjust `.optionsBtn` `gap` if needed.
    While there, alphabetize `.optionsBtn` (`gap` currently sits after `justify-content`).

**Test first** (add and run one at a time; each goes RED before its code):
1. Inception: the "Other watch options" button contains an element with `role="img"` and accessible
   label "Movies Anywhere", placed before the button's text. Covers the logo appearing and its
   accessible name.
2. Barbie: same assertion when Movies Anywhere is the "Watch Now" service. Goes green with case 1's
   code; it guards against a future "skip if primary" change.
3. Arrival: same assertion for a quality-only Movies Anywhere entry.
4. Dune: "Other watch options" is present and contains no "Movies Anywhere" image. Passes against
   case 1's code; keep it as the negative guard.
5. Inception: triggering a click on the logo element calls `showPopover` on the element that
   contains the "Watch Options" heading. Passes once the logo is inside the button.

Run `npx vitest run src/components/detail/__tests__/MovieServices.spec.js` after writing each.

**Validation**:
- [Automated]: `npm test`: every case in `MovieServices.spec.js` passes along with the existing suite.
  `npm run build` succeeds.
- [Manual]: `npm run dev`. On a Movies Anywhere compatible movie, "Other watch options" shows the
  purple-on-white Movies Anywhere tile to the left of the text, vertically centered, not underlined.
  Hover (desktop): the text lightens and the logo keeps its colors. Tap the logo: the modal opens. In
  DevTools at a 320px-wide viewport, logo and text stay on one line and the button's height barely
  changes. On a movie without Movies Anywhere (e.g. one with Apple TV + YouTube), the button looks as
  it did before. In the accessibility tree, the button's name includes "Movies Anywhere".

---

### Final — Record the durable behavior *(a spell you cast, not an implement-step)*

Cast directly after Step 2, not via `/implement-step`.

> **Prompt**: Run `/feature update watch-options`. No doc exists for this area yet, so create
> `_features/watch-options.md` named for the area (the "Watch Now" button, "Other watch options" and
> the Watch Options modal), not for this increment. Fold in **only** the user-observable behavior
> from this work: when "Other watch options" appears (more than one watch option, counting
> quality-only services and a disc) and the Movies Anywhere logo inside it (when it shows, that it
> opens the modal, that screen readers hear "Movies Anywhere"). Use the spec's scenarios, corrected to
> match what shipped, and point the coverage table at `src/components/detail/__tests__/MovieServices.spec.js`.
> Flag the rest of the area (how "Watch Now" picks its service, the modal's contents) for from-code
> backfill. Leave the harness change (`@vue/test-utils`) in the shipped spec/plan; it is not a Rule.
> Add a revision note dated the ship date.
>
> **Validation**: `_features/watch-options.md` describes current behavior with no transition-style
> ("now appears", "fixed") Rules; no doc named after this increment was created.

---

## File Summary

| Action | File |
|--------|------|
| Modify | `package.json`, `package-lock.json` (add `@vue/test-utils` dev dependency) |
| Create | `src/components/detail/__tests__/MovieServices.spec.js` |
| Modify | `src/components/detail/MovieServices.vue` |
| Create | `_features/watch-options.md` (the existing area's first doc; observable behavior only) |
