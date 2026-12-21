# Paths

## Code layout

Full annotated tree in CLAUDE.md § Project File Structure. Where each kind of thing lives:

| Kind | Location | Closest analogue |
|---|---|---|
| Page / route view | `src/views/`, lists in `src/views/lists/`, admin in `src/views/admin/` | `ActorView.vue` |
| Component | `src/components/<area>/` (detail, filters, grid, navigation, profile, requests) | `grid/MovieCard.vue` |
| Shared modal / overlay | `src/components/` root | `ConfirmDialog.vue` |
| Composable | `src/composables/use*.js` | `useMovieActions.js` |
| Pinia store | `src/stores/` | `userMovies.js` (optimistic + rollback) |
| Utility / API helper | `src/lib/` | `tmdb.js`, `movies.js` |
| Routes and guards | `src/router/index.js` | |
| Design tokens / global CSS | `src/assets/global.css` | |
| Service worker | `src/sw.js` | |
| Edge Function | `supabase/functions/<name>/` | `notify-movie-added` |
| Local admin tool (Node, run with `node --env-file=.env`) | `scripts/<name>/`, tests in `scripts/<name>/__tests__/` | `ma-reconcile` |
| Static assets | `public/` | |
| Domain glossary | `CONTEXT.md` | |
| Decision records | `_work/<slug>/discovery.md`, archived to `_work/shipped/<slug>/` | `_work/shipped/related-movies/discovery.md` |

## Generated output

`dist/` (build), `dev-dist/` (PWA dev), `.vite/`, `node_modules/`. Playwright leaves `playwright-report/`
and `test-results/`. None of it is committed.

## Workspace

Toolkit default layout: `ROADMAP.md`, `_features/`, `_work/<slug>/`, `_work/shipped/`, and a git-ignored
`_scratch/`. An earlier project `/spec` command wrote to `_specs/`, but that directory was never
committed, so there is no older convention to reconcile.
