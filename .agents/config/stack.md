# Stack

## Build

`npm run build` (Vite production build + vite-plugin-pwa `injectManifest`, output in `dist/`).

Verified 2026-12-16: builds successfully and generates `dist/sw.js`. On Windows, run it from an
uppercase drive path (PowerShell or `C:\...`); from Git Bash's `/c/...` it fails on drive-letter casing.

No CI and no git hooks. Cloudflare Pages runs the build on push.

## Tests

None on `master`. No test runner is installed and `package.json` has no test script.

A Vitest unit-test setup (stores, lib, Supabase mock) and Playwright E2E setup exist in git stash
`stash@{0}` ("tests setup"), not applied. Empty leftover directories remain in `e2e/`. Once that lands,
record the verified commands here.
