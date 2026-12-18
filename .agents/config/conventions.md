# Conventions

Toolkit configuration read by the installed cantrip skills. Every heading may be left empty; a heading
left empty says why.

## Branch naming

No feature-branch prefix convention. Work is committed directly to `master`.

- `master` is the production branch (deployed to movies.derrikengel.com via Cloudflare Pages).
- Cloudflare Pages builds a preview deployment for every non-production branch, so pushing any branch
  produces a preview URL.
- `dev` is a stale branch holding an old version of the site; do not build on it. It may later be reset
  into a proper dev branch.
- `v2` and `v3` are early iterations of the app, slated for deletion. Ignore them.
- `dependabot/*` branches are bot-owned. Do not commit to them.
- Single remote, `origin` (GitHub, `derrikengel/Movie-Collection`). No remote is push-forbidden.

## Commit format

Short imperative subject, usually lowercase-first, no prefix (no Conventional Commits types), no ticket
references, no emoji, no body for routine changes. Examples from history:

- `fix duplicate push notifications`
- `add related movies via shared TMDB collections`
- `move hover states to media query for hover-capable devices with a fine pointer`

Sentence-case subjects also appear (`Block crawlers with robots.txt and noindex meta`). Either is fine.

## Commit trailers

Agent-authored commits end with a `Co-Authored-By: Claude <model> <noreply@anthropic.com>` trailer.
Commits written by hand carry none.

## Documentation voice

US English (color, behavior). Plain and concise, matching README.md and CLAUDE.md: short declarative
sentences, tables for reference facts, no marketing tone. Domain terms follow `CONTEXT.md`.

## Planning gotchas

- **Build on Windows from an uppercase drive path.** `npm run build` fails with a "Could not resolve
  ../../c:/Repos/..." error when the working directory has a lowercase drive letter (Git Bash's
  `/c/...`). Run it from PowerShell or a `C:\...` path. Verified 2026-12-16.
- **`backdrop-filter` traps `position: fixed`.** Any modal or overlay needs `<Teleport to="body">`.
  (CLAUDE.md, Known Issues 1)
- **Keep `app.use(createManager())` in `main.js`.** `@vue-youtube/core` breaks without it. (CLAUDE.md,
  Known Issues 2)
- **Scroll restoration uses a promise-based `scrollBehavior`** because of KeepAlive + Transition; the
  standard Vue Router pattern does not work here.
- **No refetch after admin writes.** Admin add/edit writes to Supabase, then updates the Pinia store
  locally. Fulfilling a request (`?requestId=`) also deletes the request row.
- **No localStorage caching.** Each session fetches fresh. Filter state lives in URL query params and
  must stay bidirectionally synced.
- **Access is enforced twice.** RLS in Supabase is the real boundary; route guards plus conditional
  rendering (`auth.isAdmin`) are the UI layer. A new table or admin feature needs both.
- **The Test Account is hidden in exactly one place**: `fetchAllProfiles()` in `src/stores/auth.js`,
  keyed by `VITE_TEST_PROFILE_ID`. New features that list profiles must read `allProfiles`, not query
  `profiles` directly. (CONTEXT.md, Accounts)
- **Push notifications are server-initiated only**, via DB webhooks into Edge Functions. Never trigger a
  push from the client. (CONTEXT.md, `_work/shipped/push-notifications/discovery.md`)
- **Schema changes go in migration files.** Write `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql`
  (the Supabase CLI layout) and apply it with the Supabase MCP `apply_migration` tool under the same
  name, so it also lands in the project's migration history. Never commit a secret in a migration:
  vault secrets (e.g. `tmdb_refresh_secret_key`) are set by hand. Schema changed before 2026-12-16 has
  no file. (CLAUDE.md, Database Schema Summary)
- **Check `_work/shipped/*/discovery.md` for the area being changed** and flag any contradiction with a
  recorded decision rather than silently overriding it.

## Implementation rules

Source of truth: CLAUDE.md § Code Style and § Styling Rules, and PATTERNS.md. No linter or formatter is
configured, so these are enforced by review, not tooling.

- 4-space indentation; `<script>` and `<style>` contents indented one level. (PATTERNS.md's code samples
  use 2 spaces; the source and CLAUDE.md use 4. Follow 4.)
- Single quotes in JS. Soft line limit 110, hard limit 120.
- One space between key and value in CSS and JS. Never column-align.
- CSS properties alphabetized within each rule.
- Vue 3 `<script setup>` only. No TypeScript, no Options API. Pinia stores in Composition API style.
- `<style module="s">` on every component, camelCase class names.
- Colors in oklch, opacity variants via relative color syntax. Design tokens from
  `src/assets/global.css`, never hardcoded values.
- Container queries inside components; media queries only for global layout.
- Prefer native Popover API, `<dialog>` and `<details>` over custom JS.
- Accessibility follows WCAG for how each element is used; there is no blanket project rule. For an icon,
  ask whether it is the only thing carrying its meaning (WCAG 1.1.1). If it is, give it a text alternative
  (`role="img"` + `aria-label` on the wrapper, or an `aria-label` on an icon-only button). If it is
  decorative or repeats adjacent text, hide it with `aria-hidden="true"`.
- List toggles are optimistic with rollback on failure.

## Unit of work

A feature, named by a kebab-case slug (e.g. `push-notifications`). One feature typically spans a view or
component, its store or composable, sometimes Supabase (schema, RLS, Edge Function), and a docs update
(CLAUDE.md, CONTEXT.md, or the increment's `discovery.md` when a design choice was weighed) — usually
landing as a single commit on `master`.

## Memory

- Claude Code auto-memory: per-user, outside the repo, not committed.
- Reviewer agents declare `memory: project`, so their memory lives in `.claude/agent-memory/<agent>/`
  and is committed. (Not created yet; it appears on first use.)
- Durable domain knowledge goes in `CONTEXT.md` (glossary). Design decisions go in the increment's
  `discovery.md` (written by `/explore`) and archive with it under `_work/shipped/`. Both are committed.
