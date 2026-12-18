# Reviewer rules

## Shared context

Vue 3 + Vite PWA (Composition API, Pinia, CSS Modules, no TypeScript) over Supabase Postgres/Auth with
RLS, deployed to Cloudflare Pages; `npm run build` is the only build entry point. Tests: Vitest unit and
component specs in `src/**/__tests__/`, Deno tests for Edge Functions, Playwright E2E in `e2e/` (runbook:
`docs/testing.md`). All movies load once into Pinia on app start and are filtered/searched client-side
(Fuse.js); user lists update optimistically; pushes come from Supabase Edge Functions on DB webhooks.

## Reviewer names

Left empty: the installed reviewers are named by role (`code-reviewer`, `accessibility-reviewer`,
`perf-reviewer`), so discovery by role works.
