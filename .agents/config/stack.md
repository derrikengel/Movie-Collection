# Stack

## Build

`npm run build` (Vite production build + vite-plugin-pwa `injectManifest`, output in `dist/`).

Verified 2026-12-16: builds successfully and generates `dist/sw.js`. On Windows, run it from an
uppercase drive path (PowerShell or `C:\...`); from Git Bash's `/c/...` it fails on drive-letter casing.

No CI and no git hooks. Cloudflare Pages runs the build on push.

## Tests

Runbook: `docs/testing.md`. Verified 2026-12-16 on Windows (PowerShell):

| Command | Runs | Result |
|---|---|---|
| `npm test` | Vitest unit tests, `src/**/__tests__/*.spec.js` | 9 passed |
| `npm run test:functions` | Deno tests, `supabase/functions/**/*.test.ts` | 4 passed |
| `npm run test:e2e` | Playwright against `npm run dev` and production Supabase | 5 passed, 1 fixme |

Signed-in E2E needs `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` in local `.env`. The admin E2E test is
`fixme` until the Test Account's `profiles.is_admin` is set to true. First run on a new machine:
`npx playwright install chromium`.

Tests are written test-first with new work, never backfilled onto existing code (docs/testing.md,
"When tests get written"). The backfilled suite in `stash@{0}` ("tests setup", July 2026) was set aside
for that reason. Do not restore tests from it.
