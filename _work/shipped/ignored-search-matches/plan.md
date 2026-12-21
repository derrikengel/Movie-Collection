# Plan: Ignored Movies Tile in Search Results

**Spec**: `_work/shipped/ignored-search-matches/spec.md`
**Branch**: master
**Work type**: new-capability
**Feature doc**: `_features/collection-browsing.md`

## Context

When a signed-in member searches on the home page, their ignored movies are hidden by default.
This adds a last tile to the grid, such as "+3 ignored movies", linking to their own Ignored list
with the same search and filters applied. The filters store (`src/stores/filters.js`) already runs
the whole pipeline: fuzzy search via `createMovieSearch`, then genre, MPAA, year, runtime, and the
ignored filter (based on the signed-in member's `userMoviesStore.userMovies`). The Ignored list
(`src/views/lists/IgnoredView.vue`) already reads `q`, `genre`, `mpaa`, `ymin`, `ymax`, `rmin` and
`rmax` from the URL through the same store, so the link needs no new routing. The unit of work is one
feature: a store addition, a grid tile component, and the grid and home view wiring, landing on
`master`.

---

## Key Decisions

- **Spec open questions settled with the spec's own defaults.** The plan goes ahead on these; if the
  user decides otherwise, only the named step changes.
  - Count and link use the search **and** the other filters (genre, rating group, year, runtime), so
    the tile's number matches what the Ignored list shows (Steps 1–2).
  - Home page only. `MovieGrid` gets an opt-in prop that only `HomeView` sets, so the actor page and
    the other lists are unchanged (Step 4).
  - The wording is "+N ignored movies" / "+1 ignored movie", with no extra hint text (Step 3).
  - When nothing else matches, the tile replaces the "No movies match your filters." message and is
    the grid's only cell (Step 4; changed after review, the message and tile together read as a
    contradiction).
- **The count lives in the filters store**, as a computed `ignoredMatchCount`. It runs the same
  search, genre, MPAA, year and runtime steps as `filteredMovies`, then counts the movies the
  member has ignored. Reusing the store's own steps (and its `fuse` instance) is the only way to
  guarantee the tile's count matches the Ignored list, given fuzzy matching. It returns 0 when the
  search is empty or whitespace, or when `ignoredMode` isn't `'hide'`. Watched mode and sort never
  affect it.
- **Guests are covered for free.** `_applyIgnored` reads `userMoviesStore.userMovies`, which only
  holds the signed-in member's rows, so a guest's count is 0. Step 1 confirms with a test, and
  Step 4 also gates the tile on `auth.profile`, so a link is never built without a name.
- **The link query is a second store computed, `ignoredMatchQuery`**: `q` plus `genre`, `mpaa`,
  `ymin`, `ymax`, `rmin` and `rmax` when set. It leaves out `watched`, `ignored` and `sort`, because
  those are written relative to the current view's defaults and the Ignored list has different
  defaults (watched show, ignored show, sort "Recently Ignored"). It uses the same param names as
  `toQueryParams()`. Reuse it rather than duplicating it: factor the shared filter params out of
  `toQueryParams()`.
- **The link target is built in `MovieGrid`**:
  `{ name: 'ignored', params: { name: slugifyName(auth.profile.display_name) }, query: filters.ignoredMatchQuery }`.
  That matches how `useResolvedUser` resolves `:name` (`slugifyName` from `src/lib/movies.js`).
- **The tile is its own component**, `src/components/grid/IgnoredMatchesCard.vue`. It has no
  store logic and takes `count` and `to` props, so its wording and link test without Pinia. It is a
  `RouterLink` filling one grid cell. It has no poster and a quieter frosted or outlined style, using
  design tokens only. It is visibly a link, not a movie.
- **Testing the filters store needs `vue-router` mocked.** The store calls `useRouter()` and
  `useRoute()` and has a watcher that calls `router.replace`. Use
  `vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn() }), useRoute: () => ({ query: {} }) }))`
  and a fresh Pinia per test. Seed `useMoviesStore().movies` and `useUserMoviesStore().userMovies`
  directly; no Supabase calls are involved. This is the first filters store test, so it sets the
  pattern for later ones.
- **Test locations follow `docs/testing.md`.** Store tests go in
  `src/stores/__tests__/filters.spec.js`. Component tests go in
  `src/components/grid/__tests__/IgnoredMatchesCard.spec.js`, with `// @vitest-environment jsdom`
  and `@vue/test-utils`, as in `MovieServices.spec.js`. Signed-in E2E goes in
  `e2e/authenticated/ignored-search-matches.spec.js`, logged-out E2E in
  `e2e/ignored-search-matches.spec.js`.
- **The signed-in E2E test writes data.** It ignores a movie as the Test Account and must un-ignore it
  in a `finally`/`afterEach`, per `docs/testing.md`. Toggle through the movie's detail page action bar
  (the Ignore button), which is reachable by role, rather than the card hover overlay.
- **Commands** (from `.agents/config/stack.md`): `npm test`, `npm run test:e2e`, `npm run build`.
  Run the build from PowerShell or a `C:\...` path, not Git Bash's `/c/...`.

---

## Steps

Each step is designed to be completed independently in its own context window.
The step heading contains a ready-to-use prompt you can paste into a new session.

---

### Step 1 — Count the member's ignored movies that match the search

> **Prompt**: Implement Step 1 of `_work/ignored-search-matches/plan.md`. In `src/stores/filters.js`,
> add a computed `ignoredMatchCount` and return it from the store. It is the number of movies in the
> base pool (`_baseMovies ?? moviesStore.movies`) that pass the search, genre, MPAA, year and runtime
> steps and that the signed-in member has ignored (`userMoviesStore.userMovies` rows with `ignored`
> true). It is 0 when `search` is empty or whitespace, or when `ignoredMode` isn't `'hide'`. Reuse the
> existing `_apply*` helpers and `fuse`, and don't duplicate the matching. Work test-first in
> `src/stores/__tests__/filters.spec.js`, one case at a time, red then green. Mock `vue-router` as
> described in the plan's Key Decisions, and seed the movies and userMovies stores directly. Run
> `npm test`.

**What to build**:
- `src/stores/filters.js`: a new `ignoredMatchCount` computed, exported in the return object.
  Consider sharing the "search + genre + MPAA + year + runtime" chain with `filteredMovies` (for
  example, a `_matchingBeforeIgnored` computed that both use) so the two can't drift.
- `src/stores/__tests__/filters.spec.js` (new).

**Test first**:
- Write one case, watch it fail, implement, then add the next. Cases, using concrete titles from the
  spec:
  1. Movies "Saw", "Saw II", "Saw III", "Saw IV" with "Saw II–IV" ignored, search "saw" → 3.
  2. No search ("" and "   ") → 0, even with ignored movies present.
  3. `ignoredMode` set to `'show'` → 0.
  4. Another member's ignored row doesn't count: only `userMovies` (the signed-in member) does. With
     `userMovies` empty, as for a guest, → 0.
  5. An active filter narrows it: "Saw II" rated R and "Seesaw Sam" rated PG both ignored, MPAA group
     `mature`, search "saw" → 1.
  6. Watched mode `'hide'` with an ignored movie that's also watched → still counted.
- Assert only through the store's public surface (`filters.search`, `filters.ignoredMode`,
  `filters.mpaaGroups`, `filters.ignoredMatchCount`). Don't assert on helper calls.

**Validation**:
- [Automated]: `npm test`. The new spec passes along with the existing 9 tests.

---

### Step 2 — Build the Ignored list link query

> **Prompt**: Implement Step 2 of `_work/ignored-search-matches/plan.md`. In `src/stores/filters.js`,
> add a computed `ignoredMatchQuery` and return it from the store. It's an object with `q` (the
> current search) plus `genre`, `mpaa`, `ymin`, `ymax`, `rmin` and `rmax` when set, using the same
> names and formats as `toQueryParams()`. It never includes `watched`, `ignored` or `sort`. Factor
> the shared filter params out of `toQueryParams()` so both use one source, and don't change
> `toQueryParams()`'s output. Write the test first in `src/stores/__tests__/filters.spec.js` (the
> vue-router mock from Step 1 is already there). Run `npm test`.

**What to build**:
- `src/stores/filters.js`: `ignoredMatchQuery` computed, plus a small private helper both it and
  `toQueryParams()` use for the filter params.

**Test first**:
- Search "saw" with nothing else set → `{ q: 'saw' }`.
- Search "saw", genres `['Horror', 'Thriller']`, MPAA `['mature']`, year 2000–2010 →
  `{ q: 'saw', genre: 'Horror,Thriller', mpaa: 'mature', ymin: 2000, ymax: 2010 }`.
- With `watchedMode` `'hide'` and sort `'title-asc'` also set, neither `watched` nor `sort`
  appears.
- Confirm RED first, then implement. Existing behavior check: `npm test` stays green, and with the dev
  server running, changing filters on the home page still updates the URL as before.

**Validation**:
- [Automated]: `npm test` passes.

---

### Step 3 — The ignored matches tile

> **Prompt**: Implement Step 3 of `_work/ignored-search-matches/plan.md`. Create
> `src/components/grid/IgnoredMatchesCard.vue`, a `RouterLink` that fills one movie grid cell. Props:
> `count` (Number, required) and `to` (route location, required). Its text is "+1 ignored movie" for 1
> and "+N ignored movies" otherwise. It has no poster and a quieter style that is still clearly a
> link, for example a frosted or dashed-outline panel with the text centered, matching a `MovieCard`
> cell's footprint. Use `<style module="s">`, camelCase classes, design tokens from
> `src/assets/global.css`, oklch colors, alphabetized properties, 4-space indent. Write the test
> first in `src/components/grid/__tests__/IgnoredMatchesCard.spec.js`
> (`// @vitest-environment jsdom`, `@vue/test-utils`, a memory-history router or a `RouterLink` stub
> that keeps `to`). Run `npm test`.

**What to build**:
- `src/components/grid/IgnoredMatchesCard.vue` (new).
- `src/components/grid/__tests__/IgnoredMatchesCard.spec.js` (new).

**Test first**:
- `count: 3` renders the link text "+3 ignored movies".
- `count: 1` renders "+1 ignored movie".
- The link points at the `to` it was given, for example `/user/derrik/ignored?q=saw`, checked through
  the rendered `href` with a real router, or the stub's `to`.
- Add one case at a time, red then green.

**Validation**:
- [Automated]: `npm test` passes.

---

### Step 4 — Show the tile at the end of home page search results

> **Prompt**: Implement Step 4 of `_work/ignored-search-matches/plan.md`. Write the E2E tests first,
> then wire the tile in. In `src/components/grid/MovieGrid.vue`, add a Boolean prop
> `showIgnoredMatches` (default false). When it's true, `auth.profile` is loaded and
> `filters.ignoredMatchCount > 0`, render `IgnoredMatchesCard`:
> (a) as the last item inside the grid once every result has loaded (`!hasMore`), and
> (b) below the "No movies match your filters." message when no movies are visible.
> Its `to` is
> `{ name: 'ignored', params: { name: slugifyName(auth.profile.display_name) }, query: filters.ignoredMatchQuery }`.
> In `src/views/HomeView.vue`, pass `show-ignored-matches`. Leave every other `MovieGrid` user
> unchanged. E2E tests: `e2e/authenticated/ignored-search-matches.spec.js` and
> `e2e/ignored-search-matches.spec.js`, as described in the plan. Run `npm test`, then
> `npm run test:e2e`, then `npm run build` from PowerShell.

**What to build**:
- `src/components/grid/MovieGrid.vue`: the prop, the `auth` store and `slugifyName` imports, the
  `ignoredMatchesTo` computed, and the tile in both places. The empty-results branch must not hide
  the tile: the case where every match is ignored is the reason for this feature.
- `src/views/HomeView.vue`: pass the prop.
- `e2e/authenticated/ignored-search-matches.spec.js` (new), as the Test Account. Pick one stable
  movie in the collection with a distinctive title. Open its detail page and press Ignore. Go to
  `/?q=<distinctive title>` and expect a link reading "+1 ignored movie". Click it and expect the URL
  `/user/e2e-test/ignored?q=…` and the movie visible in the list. Always un-ignore it afterwards in
  `afterEach`/`finally`, and check that the toggle is back to off.
- `e2e/ignored-search-matches.spec.js` (new, logged out): `/?q=<same title>` shows the movie and no
  "ignored movie" link.

**Test first**:
- Write both E2E specs and run `npm run test:e2e`. The signed-in one should fail: no "+1 ignored
  movie" link. The logged-out one may pass already, which is fine because it guards the guest rule.
- Then implement.

**Validation**:
- [Automated]: `npm test` and `npm run test:e2e` pass. `npm run build` (from PowerShell) succeeds.
- [Manual]: Run `npm run dev` and sign in. Ignore two movies sharing a word, such as two "Saw" films,
  and search that word on the home page:
  - The tile reads "+2 ignored movies" after the last result and looks like a grid cell, not a
    movie.
  - Tapping it opens your Ignored list with the search filled in, showing exactly those two.
  - Turning Ignored to "show" removes the tile, and the two movies appear in the grid.
  - Search a title that only an ignored movie matches: the "No movies match" message shows, with the
    tile below it.
  - On a narrow viewport, the tile fits the grid columns.
  - The actor page and the Watchlist never show the tile.
  - Clean up: un-ignore the movies you used.

---

### Final — Record the durable behavior *(a spell you cast, not an implement-step)*

**Do not number this as an implementation step.** Cast `/feature update collection-browsing`
directly after the implement-step loop finishes.

> **Prompt**: Run `/feature update collection-browsing` to verify the living behavioral doc
> (`_features/collection-browsing.md`) reflects the actual implementation. Review each scenario
> against the code and test results. Update any scenario where the implementation diverged from the
> draft. Fill in the test coverage table with real test paths and line numbers. Remove the "Draft"
> banner. Keep the note that the rest of browsing (search, filters, sort) is undocumented and flagged
> for a from-code backfill. Commit the verified doc.
>
> **Validation**: Every scenario matches observable behavior. The coverage table has no unexpected
> "Not covered" gaps. Scenarios proved only by the manual check (for example, the tile appearing
> only after paging) are marked as such.

---

## File Summary

| Action | File |
|--------|------|
| Modify | `src/stores/filters.js` |
| Create | `src/stores/__tests__/filters.spec.js` |
| Create | `src/components/grid/IgnoredMatchesCard.vue` |
| Create | `src/components/grid/__tests__/IgnoredMatchesCard.spec.js` |
| Modify | `src/components/grid/MovieGrid.vue` |
| Modify | `src/views/HomeView.vue` |
| Create | `e2e/authenticated/ignored-search-matches.spec.js` |
| Create | `e2e/ignored-search-matches.spec.js` |
| _(work type: `new-capability`)_ Create/Update | `_features/collection-browsing.md` |
