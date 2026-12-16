# Spec for test-harness

> This spec captures initial requirements and design rationale. For **current system
> behavior**, see the runbook named on the **Work type** line below.

branch: master

**Work type**: fix-infra (runbook: `docs/testing.md`)
**Feature doc**: none

## Summary

Give the project a working automated test harness at three levels (unit, Edge Function, end-to-end)
so the next increment, `actor-identity-tmdb-refresh`, can be built test-first.

## Background: what happened to the earlier tests

On 2026-07-21 a full Vitest + Playwright setup (about 40 files) was put away with `git stash -u` as
`stash@{0}` "tests setup" and never restored. It was set aside on purpose: those tests were written
after the fact for existing code, and the owner chose to add tests test-first with new work instead. The Test Account hiding landed separately the same day
(`c647c7a`, as `VITE_TEST_PROFILE_ID` rather than the stash's list-shaped `VITE_HIDDEN_PROFILE_IDS`).
`git stash -u` removes files but not folders, which left the empty `e2e/` directories behind.

The stash was not applied wholesale: master had moved 14 commits since, and the stash also refactors
source files (`useMovieSubmit`, `filters`, `tmdb`). Its infrastructure (Playwright config, auth setup,
Supabase mock, router-guard spec) was reused. Its backfilled tests were not, and are not meant to be.

## Decisions

- **Test-first, no backfill.** Tests arrive with new work, written before the code (per each spec's
  Testing Guidelines). The handful of tests in this increment only prove each layer runs.
- **Vitest config lives in `vite.config.js`** so tests share the app's alias and plugins. Default
  environment is Node; jsdom is opt-in per file.
- **Unit tests cannot reach Supabase**: the test env points `VITE_SUPABASE_URL` at a dead local address.
- **Deno is an npm devDependency**, so `npm install` is the only setup step. `--node-modules-dir=none`
  makes Deno resolve `npm:` imports from its own cache, since the root `package.json` would otherwise
  put it in manual `node_modules` mode.
- **Edge Function logic is tested through extracted modules**, not `index.ts`, which reads secrets and
  calls `Deno.serve` on load. `notify-request-activity` was refactored this way with no behavior change.
- **E2E runs against production Supabase** (the only project). First signed-in tests are read-only.

## Acceptance Criteria

- `npm test`, `npm run test:functions` and `npm run test:e2e` each run cleanly with at least one real
  passing test: slug helpers and Test Account hiding (unit), request notification wording (Deno),
  logged-out router guards and a signed-in requests flow (E2E).
- The Test Account's session file and credentials are git-ignored; nothing secret is committed.
- `docs/testing.md` covers running each layer and the Test Account setup; CLAUDE.md, CONTEXT.md and
  `.agents/config/stack.md` match the result.

## Resolved During the Work

- The Test Account's `profiles.is_admin` was `false`, contradicting CONTEXT.md. The owner approved
  setting it to `true` (2026-12-16), and the admin E2E test now runs.
- Two latent bugs whose fixes sat unapplied in the stash were filed on the Notion board rather than
  fixed here: missing-image crash in `tmdb.js` URL helpers, and the minimum runtime filter hiding
  movies with no runtime.
