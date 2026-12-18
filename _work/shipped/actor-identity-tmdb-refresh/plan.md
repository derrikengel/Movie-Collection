# Plan: Actor Identity by TMDB Person ID, Kept Current by a Scheduled TMDB Refresh

**Spec**: `_work/shipped/actor-identity-tmdb-refresh/spec.md`
**Branch**: master (project convention: committed directly to `master`)
**Work type**: change-to actor-pages
**Feature doc**: actor-pages, tmdb-refresh

## Context

Actor pages group credits by headshot (`profile_path`), so TMDB photo changes split one actor across
several pages (124 actors, 848 credits). This increment stores TMDB's person `id` on every cast entry,
resolves actor pages by that ID at `/actor/<id>-<name>`, takes cast and TMDB rating away from the
admin form, and adds a third Edge Function, `tmdb-refresh`, that re-pulls cast and rating for every
movie and request about once a month. Its first full pass is the one-time backfill, which must finish
before the ID-first addresses ship.

It builds on what exists: `useTmdbSearch.selectTmdb()` already fetches `/credits` (and drops `id`),
`useResolvedActor` + `ActorView` + `MovieCast` are the actor page, `useMovieSubmit` writes the admin
form, `requests.addRequest()` creates requests, and the two push Edge Functions show the Deno layout
(`message.ts` + `message.test.ts` beside `index.ts`). The unit of work is one feature landing on
`master`, but this one ships in an order that matters (see **Launch order**).

---

## Key Decisions

- **Launch order is part of the plan.** Cloudflare Pages deploys every push to `master`. Steps 1–9
  are safe to push as they land. Steps 10–11 (ID-first actor addresses) must not be pushed until the
  backfill in Step 8 has finished and been verified. Capture of person IDs on add/request (Steps 2–3)
  comes *before* the backfill so nothing added afterwards lacks an ID. The schedule (Step 9) is
  switched on only after the backfill, per the spec.
- **Live schema, inspected 2026-12-16** (project `cfeopkbpotkyxhthgcfo`, "Movie Collection"):
  - `movies` 2,051 rows, 1 without `tmdb_id` (*It*, 1990). `movie_requests` 15 rows.
  - `movies.cast_members` / `movie_requests.cast_members` are `jsonb`; entries today are
    `{ "name", "character", "profile_path" }`. `tmdb_rating` is `numeric` on both tables.
  - Extensions: `pg_net` 0.19.5 and `supabase_vault` 0.3.1 installed; **`pg_cron` not enabled**.
  - Webhook triggers: `movies` → `notify-movie-added` on **INSERT** only; `request_wants` →
    `notify-request-activity` on **INSERT** only. The refresh only UPDATEs, so it can never push.
  - RLS: `movies` public read, admin insert/update/delete. `movie_requests` authenticated
    read/insert/delete, **no UPDATE policy** (the job uses the service role, so none is needed).
  - `list_migrations` returns `[]` and the repo has no `supabase/migrations/`: schema has been
    changed ad hoc until now.
- **New convention: migration files.** Because nothing records schema changes yet, this increment
  establishes `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql` (the Supabase CLI layout), applied
  with the Supabase MCP `apply_migration` tool using the same name so it lands in the project's
  migration history too. Never commit a secret into a migration (the vault secret in Step 9 is set
  by hand). Suggest recording this in `.agents/config/conventions.md` → `## Planning gotchas`.
- **Columns.** Two timestamps per item on both `movies` and `movie_requests`, because the spec's
  queue order and its displayed date diverge on failure:
  - `tmdb_refreshed_at timestamptz` — last *successful* refresh. Shown on the edit page.
  - `tmdb_refresh_attempted_at timestamptz` — last *turn* (success or failure). Orders the queue,
    `NULLS FIRST`. A rate-limited item is not stamped, so it keeps its place.
  - Adding a movie, fulfilling a request and creating a request set both to now.
- **Run log.** Table `tmdb_refresh_runs`: `id bigint identity`, `started_at`, `finished_at`,
  `checked int`, `changed int`, `failed int`, `failures jsonb` (array of
  `{ kind, id, title, tmdb_id, reason }`), `stopped_early boolean`, `batch_capped boolean`. RLS on, admin-only SELECT, no
  client writes. Retention is a daily `pg_cron` job deleting rows with `started_at` older than 90
  days.
- **Cast entry shape.** `{ id, name, character, profile_path }`, where `id` is the TMDB person ID
  (option A in discovery). Top 10 in TMDB's returned order; array position is billing order.
  `profile_path` stays `''` when TMDB has none, matching today's client.
- **Cadence scales with the collection; nothing is tuned to today's size.** Two rules, applied on
  every run:
  - **Due rule:** an item is due when `tmdb_refresh_attempted_at` is null or older than
    `REFRESH_INTERVAL_DAYS = 30`. Only due items are picked, so no item is refreshed more often than
    monthly, however small the collection.
  - **Pace rule:** batch size = `ceil(eligible / (30 days × 24 runs))`, where `eligible` is the live
    count of movies + requests with a `tmdb_id`, minimum 1. Today (~2,066) that is 3 per hourly
    run; at 2,266 (200 more movies) it becomes 4; at 5,000 it is 7. The job keeps up on its own.
  - Together they self-correct: rounding up only makes runs finish the due list early and pick fewer
    (or zero) items, never refresh anything early. After the backfill stamps everything on the same
    day, the pace cap spreads the next month's turn evenly instead of in one burst.
  - **Ceiling:** batch size is capped at 50 for CPU (one TMDB call per item:
    `GET /3/movie/{tmdb_id}?append_to_response=credits`, rating and cast in one response). 50 per
    hourly run covers ~36,000 items a month, far past any realistic collection. If the uncapped
    size ever exceeds 50, the run log records it (`batch_capped: true`) so it shows up rather than
    the cycle quietly stretching.
  - The function accepts an optional `{ "batchSize": n }` body (still capped at 50) for the backfill;
    the due rule still applies, and every backfill item is due because it was never attempted.
  - This replaces the spec scenario "The longest-waiting items go first" literal (Movie A at 29 days
    is no longer picked, because it is not yet due). Longest-waiting-first ordering still holds among
    due items; `/feature update tmdb-refresh` records the scenario with ages over 30 days.
- **Failure rules, as code will apply them.** HTTP 429 → stop the run, log `stopped_early`, don't
  stamp the item or anything after it. Any other non-2xx, a network error, or an empty TMDB cast
  when the stored cast is non-empty → failure: stamp `tmdb_refresh_attempted_at` only, record it in
  `failures`. Empty TMDB cast with empty/null stored cast → success. Items with null `tmdb_id` are
  never selected. *(Revised after the Step 7 review:)* TMDB 401/403 (a refused token) stops the run
  like a 429, unstamped, and writes the reason to the run row's `error` column (added by
  `20261217203705_tmdb_refresh_runs_error.sql`), so a bad token can't push the whole queue back a
  month. A run that dies before reaching any item also records `error`, so it can't pass for a
  healthy `checked = 0` run.
- **Only the project's secret key may start a run, on the new API keys** *(added after the Step 7
  review; revised 2026-12-17 because Supabase retires the legacy `eyJ…` keys in early 2027)*.
  Callers send the `sb_secret_…` key on the **`apikey` header only** (on `Authorization: Bearer` the
  platform parses it as a JWT and rejects it). The function is deployed with `verify_jwt = false`,
  since that check only understands legacy keys, and `auth.ts` compares the `apikey` header with the
  `default` key in `SUPABASE_SECRET_KEYS` (constant time), else 401 before any run row is opened.
  The function's own PostgREST calls also use that secret key on `apikey`. Never use the legacy
  service-role key for this function. The response carries counts only (`run_id, size, checked,
  changed, failed, stopped_early, batch_capped, retry_after, error: boolean`); titles and reasons
  live in the run row and the log.
  - **Every redeploy must keep `verify_jwt = false`** (`deploy_edge_function` with `verify_jwt:
    false`). Nothing in the repo enforces it: there is no `supabase/config.toml`, and the MCP deploy
    would not read one. Left on, the platform rejects every `sb_secret_…` caller with 401 and the
    hourly job stops without any alert. Step 12 records this in CLAUDE.md's `tmdb-refresh` entry.
  - Check order (`admitCaller` in `auth.ts`): without the secret key → 500 `misconfigured`; a caller
    without the key → 401, whatever else is missing; only the key holder hears that another secret
    (`SUPABASE_URL`, `TMDB_TOKEN`) is missing.
- **The job only PATCHes by id, never upserts.** A request deleted mid-batch matches zero rows and is
  simply skipped (counted as checked, not failed, not re-created).
- **Field ownership on save.** The edit save omits `cast_members`, `tmdb_rating` and both refresh
  timestamps from its UPDATE payload, so an admin save can never overwrite a fresh refresh. The add
  payload includes them.
- **Cast mapping lives twice, deliberately.** The client (`src/lib/tmdb.js`, Vitest) and the Edge
  Function (`supabase/functions/tmdb-refresh/refresh.ts`, Deno) each map TMDB credits to cast
  entries. Edge Functions deploy only their own folder, so they can't import `src/`. Both are tested
  against the same literal example; keep them in step.
- **Actor address.** `actorSlug(id, name)` → `${id}-${nameSlug}`. The name part strips accents via
  `normalize('NFD')` and then applies `generateSlug`'s rule (non-alphanumerics → `-`, trimmed).
  `generateSlug` itself is not changed, so no movie slug moves. `parseActorSlug` reads a leading
  run of digits followed by `-` or end; anything else (old headshot slugs) is `null` → not found.
  Accepted edge: an old slug for a name starting with digits (e.g. `50-cent-abc`) parses as an ID.
- **Actor header source.** Name and headshot come from the credit on the movie with the latest
  `tmdb_refreshed_at`; movies with null dates rank last. Only `movies` count; requests are not on
  actor pages.
- **"Not found" stays as it is today**: `ActorView` sends the visitor home (`router.push({ name:
  'home' })`) when no credit matches. The name-part fix uses `router.replace`, keeping the query
  string, so no stale history entry is left.
- **Cast members without an ID** (*It*, 1990) render in `MovieCast` as a plain card, not a link.
- **No E2E that writes movies or requests.** Inserting a movie fires `notify-movie-added` to the whole
  household, and creating a request pushes to the owner. So add/fulfil/request payloads are covered
  by Vitest with `src/test/mockSupabase.js`, and E2E stays read-only (edit page, actor page).
- **Commands** (from `.agents/config/stack.md`, run from PowerShell / `C:\` path): `npm test`,
  `npm run test:functions`, `npm run test:e2e`, `npm run build`. Edge Function deploys and secrets go
  through the Supabase MCP (`deploy_edge_function`, `create_edge_function_secret`) or the dashboard;
  the Supabase CLI is not installed.

---

## Steps

Each step is designed to be completed independently in its own context window.
The step heading contains a ready-to-use prompt you can paste into a new session.

---

### Step 1 — Schema: refresh timestamps and run log

> **Prompt**: Implement Step 1 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Create
> `supabase/migrations/<timestamp>_tmdb_refresh_schema.sql` (a new convention; see Key Decisions)
> adding `tmdb_refreshed_at timestamptz` and `tmdb_refresh_attempted_at timestamptz` to both `movies`
> and `movie_requests`, an index on each table for `(tmdb_refresh_attempted_at NULLS FIRST)` where
> `tmdb_id is not null`, and the `tmdb_refresh_runs` table with RLS enabled and one admin-only SELECT
> policy using the same `(select is_admin from profiles where id = auth.uid())` check as the `movies`
> admin policies. Apply it with the Supabase MCP `apply_migration` (project `cfeopkbpotkyxhthgcfo`)
> under the same name. Do not enable `pg_cron` yet. Run the written check below before and after.

**What to build**:
- `supabase/migrations/<YYYYMMDDHHMMSS>_tmdb_refresh_schema.sql`:
  - `alter table movies add column tmdb_refreshed_at timestamptz, add column tmdb_refresh_attempted_at timestamptz;`
    and the same for `movie_requests`.
  - Partial indexes `movies_tmdb_refresh_queue_idx` / `movie_requests_tmdb_refresh_queue_idx`.
  - `create table tmdb_refresh_runs (...)` with the columns in Key Decisions, `started_at` default
    `now()`, counts default 0, `failures jsonb not null default '[]'`, `stopped_early boolean not null
    default false`, `batch_capped boolean not null default false`; `alter table ... enable row level security`; policy `Admin read` for SELECT.

**Test first** (manual check, written before applying):
- Before: `select column_name from information_schema.columns where table_name in ('movies','movie_requests') and column_name like 'tmdb_refresh%'`
  returns 0 rows, and `select to_regclass('public.tmdb_refresh_runs')` is null.
- After: the first returns 4 rows, the second is non-null, and the anon/public role reading
  `tmdb_refresh_runs` through the REST API gets an empty result.

**Validation**:
- [Manual]: run both queries via `execute_sql`; `get_advisors` (security) shows no new warning for
  `tmdb_refresh_runs`. The app still loads movies at `npm run dev` (`select *` picks up the new
  null columns harmlessly).

---

### Step 2 — Store person IDs when cast comes from TMDB

> **Prompt**: Implement Step 2 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Add
> `toCastMembers(credits)` to `src/lib/tmdb.js`, returning TMDB's first 10 cast entries as
> `{ id, name, character, profile_path }` (`profile_path` `''` when null), and use it in
> `useTmdbSearch.selectTmdb()` in place of the inline mapping. Test first in
> `src/lib/__tests__/tmdb.spec.js`; run `npm test` RED, then GREEN.

**What to build**:
- `src/lib/tmdb.js`: export `toCastMembers(credits)`; tolerate `credits` or `credits.cast` missing
  (returns `[]`).
- `src/composables/useTmdbSearch.js`: `cast_members: toCastMembers(credits)`.

**Test first**:
- `src/lib/__tests__/tmdb.spec.js` with a hand-written TMDB credits literal of 12 cast entries (first
  one Samara Weaving, `id: 1372369`, `profile_path: null`) and assert: 10 entries come back, in input
  order; the first is `{ id: 1372369, name: 'Samara Weaving', character: …, profile_path: '' }`;
  extra TMDB fields (`order`, `credit_id`, `popularity`) are not carried. A second case: missing
  `cast` → `[]`.
- `npm test` → RED (no export).

**Validation**:
- [Automated]: `npm test` passes, including the existing 9.

---

### Step 3 — Add, fulfil and request count as a refresh; edit leaves cast and rating alone

> **Prompt**: Implement Step 3 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Extract the row that
> `useMovieSubmit.handleSubmit()` writes into a pure `buildMovieRow(form, { isEdit, now })` in
> `src/lib/movies.js`. In add mode it includes `cast_members` (without `_key`), `tmdb_rating`, and
> `tmdb_refreshed_at` + `tmdb_refresh_attempted_at` set to `now`; in edit mode it omits all four.
> Make `requests.addRequest()` set both timestamps on a new `movie_requests` row. Write each test
> first: `src/lib/__tests__/movies.spec.js` for the row, `src/stores/__tests__/requests.spec.js`
> (mock pattern from `auth.spec.js`, `src/test/mockSupabase.js`) for the request insert. `npm test`
> RED then GREEN per behavior.

**What to build**:
- `src/lib/movies.js`: `buildMovieRow(form, { isEdit, now })`, moving the existing field mapping
  (slug, search keywords defaulting, `|| null` coercions, `acquired_at` ISO) out of
  `useMovieSubmit.js`. Move `generateSearchKeywords` with it.
- `src/composables/useMovieSubmit.js`: call `buildMovieRow(form, { isEdit: isEditMode.value, now:
  new Date().toISOString() })`.
- `src/stores/requests.js`: new-request insert adds `tmdb_refreshed_at` and
  `tmdb_refresh_attempted_at` (`new Date().toISOString()`). Cast already arrives with IDs from Step 2.

**Test first** (two cycles, in order):
1. `buildMovieRow` — edit: a form with cast and rating 6.9 produces a row with no `cast_members`,
   `tmdb_rating`, `tmdb_refreshed_at` or `tmdb_refresh_attempted_at` keys, but does carry
   `description: 'Family favorite.'`. Add: the same form with `now = '2026-12-16T12:00:00.000Z'`
   produces cast entries without `_key` (ids kept) and both timestamps equal to that literal. RED,
   implement, GREEN.
2. `addRequest` — queue the `movie_requests` insert and `request_wants` insert responses, call
   `addRequest(tmdbData)` with a fake timer at 2026-12-16, and assert the payload the mock received
   for `movie_requests` has both timestamps and cast entries with `id`. (Read `src/test/mockSupabase.js`
   to see how to capture the insert payload; extend the helper minimally if it can't.) RED, implement,
   GREEN.

**Validation**:
- [Automated]: `npm test` green.
- [Manual]: at `npm run dev` as an admin, open an edit page, change notes, save, and confirm the movie
  still shows the same cast and rating.

---

### Step 4 — Admin form: no cast, read-only rating, last refreshed date

> **Prompt**: Implement Step 4 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. In
> `src/views/admin/MovieFormView.vue`, remove the Cast Members block (markup ~lines 372–433, its
> `.cast*` styles, and the `setCastMembers`/`addCastMember`/`removeCastMember`/`moveCastMember`
> wiring), make the TMDB Rating input read-only, and show "Last refreshed from TMDB" with the
> movie's `tmdb_refreshed_at` date (or "Not refreshed from TMDB yet") beside it. Keep cast flowing
> through the form state silently in add mode so Step 3's add row still has it. Remove the now-unused
> cast editor functions from `src/composables/useMovieForm.js` (keep `setCastMembers`). Write the
> E2E test first in `e2e/authenticated/admin-movie-form.spec.js`; run `npm run test:e2e` RED, then
> GREEN.

**What to build**:
- `useMovieForm.js`: add `tmdb_refreshed_at` to form state and `populateFromMovie`; drop
  `addCastMember`, `removeCastMember`, `moveCastMember`.
- `MovieFormView.vue`: rating `<input readonly>` (keep its label so it stays accessible);
  a `<p>` under it reading "Last refreshed from TMDB on Dec 15, 2026" (format with an existing
  `src/lib/datetime.js` helper if one fits, else `toLocaleDateString('en-US', { dateStyle: 'medium' })`),
  shown in edit mode only. CSS Modules, tokens, alphabetized properties.

**Test first**:
- `e2e/authenticated/admin-movie-form.spec.js` (read-only, nothing submitted): open
  `/admin/edit/ready-or-not-2019` and assert there is no element labeled "Cast"; the "TMDB Rating"
  field is visible and has the `readonly` attribute; the "Description" field is editable; text
  matching `/Last refreshed from TMDB|Not refreshed from TMDB yet/` is visible. Confirm the slug
  exists first with `execute_sql` (`select slug from movies where title = 'Ready or Not'`).
- `npm run test:e2e` → RED.

**Validation**:
- [Automated]: `npm run test:e2e` green; `npm test` green; `npm run build` succeeds.
- [Manual]: at `npm run dev`, the edit page for *Ready or Not* shows no cast editor, a greyed rating
  you can't type into, and "Not refreshed from TMDB yet". Adding a movie still pre-fills the rating.

---

### Step 5 — Refresh outcome logic (Edge Function module)

> **Prompt**: Implement Step 5 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Create
> `supabase/functions/tmdb-refresh/refresh.ts`, a pure module (no `Deno.env`, no `fetch`) exporting
> `toCastMembers(credits)` (same rule as `src/lib/tmdb.js`) and
> `evaluateRefresh(item, response, now)`, where `item` is `{ cast_members, tmdb_rating }` and
> `response` is `{ status, body }` from TMDB's `/movie/{id}?append_to_response=credits`. It returns
> `{ outcome: 'changed' | 'unchanged' | 'failed' | 'rate-limited', patch?, reason? }`. Write each
> behavior's test first in `refresh.test.ts` (pattern: `notify-request-activity/message.test.ts`),
> one cycle at a time, with `npm run test:functions`.

**What to build**:
- `refresh.ts`:
  - `toCastMembers` as Step 2 (top 10, `{ id, name, character, profile_path }`).
  - `evaluateRefresh`: 429 → `rate-limited`, no patch. Other non-2xx → `failed`, reason
    `"TMDB <status>"`, patch `{ tmdb_refresh_attempted_at: now }`. Empty TMDB cast and non-empty
    stored cast → `failed`, reason `"empty cast"`, same patch. Otherwise patch
    `{ cast_members, tmdb_rating: parseFloat(vote_average.toFixed(1)), tmdb_refreshed_at: now,
    tmdb_refresh_attempted_at: now }` (`cast_members` `null` when empty, matching today's rows) and
    outcome `changed` if cast (compared field by field, in order) or rating differ, else `unchanged`.

**Test first** (one cycle each, in this order; values from the spec scenarios):
1. Rating 6.9 stored, TMDB `vote_average: 7.08` → `changed`, patch rating `7.1`, both timestamps `now`.
2. Stored cast includes Emma Thompson; TMDB top 10 doesn't → `changed`, patch cast equals TMDB's top
   10 with ids.
3. Identical cast and rating → `unchanged` (timestamps still set).
4. `status: 404` → `failed`, reason contains `404`, patch has only `tmdb_refresh_attempted_at`.
5. TMDB cast `[]`, stored 10 → `failed`, reason `empty cast`, no cast or rating in the patch.
6. TMDB cast `[]`, stored `null` (*Flow*) → success (`unchanged`), `tmdb_refreshed_at` set.
7. `status: 429` → `rate-limited`, no patch.

**Validation**:
- [Automated]: `npm run test:functions` green (existing 4 plus the new ones).

---

### Step 6 — Queue selection (Edge Function module)

> **Prompt**: Implement Step 6 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Create
> `supabase/functions/tmdb-refresh/queue.ts` exporting `batchSizeFor(eligibleCount)` and
> `pickBatch(movies, requests, size, now)`. `batchSizeFor` returns
> `{ size: min(50, max(1, ceil(eligibleCount / 720))), capped }` (720 = 30 days × 24 hourly runs;
> export `REFRESH_INTERVAL_DAYS = 30` and `MAX_BATCH = 50`). `pickBatch` merges candidate rows from
> both tables (each `{ id, tmdb_id, title, tmdb_refresh_attempted_at, ... }`), tags each with
> `kind: 'movie' | 'request'`, drops rows with null `tmdb_id` and rows attempted less than 30 days
> before `now`, orders by `tmdb_refresh_attempted_at` ascending with nulls first, and returns the
> first `size`. See Key Decisions, "Cadence scales with the collection". Test first in
> `queue.test.ts`, one cycle at a time; `npm run test:functions` RED then GREEN.

**What to build**:
- `queue.ts` with `batchSizeFor` and `pickBatch`. Ties broken by `kind` then `id` so the order is
  deterministic.

**Test first** (one cycle each, expected values worked by hand):
1. `batchSizeFor(2066)` → size 3; `batchSizeFor(2266)` → 4 (200 more movies); `batchSizeFor(5000)`
   → 7; `batchSizeFor(10)` → 1; `batchSizeFor(40000)` → size 50, `capped: true`.
2. Due items, longest-waiting first: Movie A attempted 35 days ago, B 2 days ago, C 40 days ago,
   size 2 → C, A.
3. Not yet due: Movie A attempted 29 days ago and B 2 days ago, size 5 → nothing returned.
4. A never-attempted request beats a movie attempted 40 days ago.
5. A movie with `tmdb_id: null` (*It*, 1990) is never returned, even when never attempted.

**Validation**:
- [Automated]: `npm run test:functions` green.

---

### Step 7 — Wire and deploy the `tmdb-refresh` Edge Function

> **Prompt**: Implement Step 7 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Write
> `supabase/functions/tmdb-refresh/index.ts`, modeled on `notify-movie-added/index.ts`'s REST `query`
> helper with the service role. On each request: insert a `tmdb_refresh_runs` row; count eligible
> items (movies + requests with `tmdb_id`, via `Prefer: count=exact` HEAD requests) and get the size
> from `batchSizeFor` (or the body's `batchSize`, capped at 50); fetch the `size` oldest due
> candidates from `movies` and from `movie_requests` (`tmdb_id=not.is.null`,
> `or=(tmdb_refresh_attempted_at.is.null,tmdb_refresh_attempted_at.lt.<now − 30 days>)`,
> `order=tmdb_refresh_attempted_at.asc.nullsfirst,id.asc`, `limit=size`); `pickBatch`; for each item, one
> TMDB call `GET https://api.themoviedb.org/3/movie/{tmdb_id}?append_to_response=credits` with
> `Authorization: Bearer ${TMDB_TOKEN}`; `evaluateRefresh`; on `rate-limited` stop; otherwise PATCH
> `?id=eq.<id>` with the patch (never insert); finally update the run row with counts, failures,
> `stopped_early`, `batch_capped` and `finished_at`. Set the
> `TMDB_TOKEN` secret and deploy via the Supabase MCP, then run the manual check below.

**What to build**:
- `index.ts`: secrets `SUPABASE_URL`, `SUPABASE_SECRET_KEYS` (its `default` key), `TMDB_TOKEN`. Wrap each item so
  a thrown network error becomes `evaluateRefresh(item, { status: 0 })` → failed. The wrap covers the
  whole item (TMDB fetch, JSON parse, `evaluateRefresh`, PATCH), not only the fetch: anything thrown
  for one item records it as a failure and stamps `tmdb_refresh_attempted_at`, so one item that
  always throws cannot sit at the head of the queue and stall every hourly run. `rate-limited` is a
  returned outcome, not a throw, so it still stops the run unstamped. The final run-row update goes
  in a `finally`, so a run that dies anyway still records how far it got. A PATCH that
  returns zero rows (request deleted mid-batch) counts as checked only. Return the run summary as
  JSON.
- Secret: `create_edge_function_secret` `TMDB_TOKEN` (same value as `VITE_TMDB_TOKEN` in `.env.local`;
  the owner pastes it, don't echo it in chat).
- Deploy: `deploy_edge_function` name `tmdb-refresh`, files `index.ts`, `refresh.ts`, `queue.ts`,
  JWT verification on.

**Test first** (manual check, written before deploying):
- Before: `select count(*) from tmdb_refresh_runs` = 0; pick the single queue head with
  `select id, title, tmdb_rating, tmdb_refreshed_at from movies where tmdb_id is not null order by tmdb_refresh_attempted_at nulls first, id limit 2`.
- Invoke once with `{ "batchSize": 2 }` (secret key on `apikey`, from the dashboard's function test
  panel or `net.http_post` via `execute_sql`).
- After: one run row with `checked = 2`, `finished_at` set, `stopped_early = false`; the two items have
  `tmdb_refreshed_at` = today and every cast entry has an `id`; their `description`, `poster_path`,
  `notes` are byte-identical to before; `notify-movie-added` shows no invocation at that time in the
  Edge Function logs.

**Validation**:
- [Automated]: `npm run test:functions` green.
- [Manual]: the after-check above.

---

### Step 8 — Run the one-time backfill

> **Prompt**: Implement Step 8 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Create a throwaway
> script `_scratch/backfill-tmdb-refresh.mjs` (git-ignored) that POSTs `{ "batchSize": 40 }` to
> `https://cfeopkbpotkyxhthgcfo.supabase.co/functions/v1/tmdb-refresh` with the project's secret key
> (`sb_secret_…`) on the `apikey` header, read from the `SUPABASE_SECRET_KEY` environment variable at
> runtime, waits for each response,
> stops on `stopped_early` (wait 30 s, then continue), and loops until a run returns `checked = 0`
> for never-attempted items (check with the SQL below between loops). Run it, then run the
> verification queries. Delete the script afterwards.

**What to build**:
- `_scratch/backfill-tmdb-refresh.mjs` (delete after running). ~52 calls at 40 items.
  The key goes on `apikey` only, never `Authorization` (see Key Decisions). The owner runs the
  script in their own terminal so the key never reaches the agent:
  `$env:SUPABASE_SECRET_KEY = '<sb_secret_…>'; node _scratch/backfill-tmdb-refresh.mjs --once`.
  `--once` makes one call and exits; the owner checks that run's row (`checked = 40`, `error`
  null, `finished_at` set) before running without `--once`. Stop the loop, rather than waiting
  and retrying, when a response is non-2xx or has `error: true` (e.g. TMDB refused the token); on
  `stopped_early` without `error`, wait `retry_after` seconds if given, else 30.

**Test first** (manual check, written before running):
- Before: `select count(*) from movies m, jsonb_array_elements(m.cast_members) c where m.tmdb_id is not null and c->>'id' is null`
  is roughly 20,000; same query on `movie_requests` is > 0.
- After: both return 0, except rows named in `tmdb_refresh_runs.failures` (list them for the owner).
  `select count(*) from movies where tmdb_id is not null and tmdb_refresh_attempted_at is null` = 0.
  Samara Weaving: `select count(distinct m.id) from movies m, jsonb_array_elements(m.cast_members) c where c->>'id' = '1372369'`
  = 9, and the titles include *Borderline* and *Ready or Not*. Brad Pitt (`287`) and Tom Cruise
  (`500`) each have a single person ID covering all their owned movies.

**Validation**:
- [Manual]: the after-checks above; report any failures from the run log to the owner.

---

### Step 9 — Schedule the monthly refresh and run-log retention

> **Prompt**: Implement Step 9 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Only after Step 8 is
> verified: create `supabase/migrations/<timestamp>_tmdb_refresh_schedule.sql` that enables
> `pg_cron`, schedules `tmdb-refresh` hourly (`'0 * * * *'`) via `net.http_post` to the function URL
> with an `apikey` header (not `Authorization`) read from `vault.decrypted_secrets` where `name =
> 'tmdb_refresh_secret_key'`, and schedules `tmdb-refresh-runs-retention` daily (`'15 3 * * *'`)
> running `delete from tmdb_refresh_runs where started_at < now() - interval '90 days'`. The vault
> secret itself is created by hand with `vault.create_secret(...)` and never committed. Apply with
> `apply_migration`, then run the checks below.

**What to build**:
- The migration file (no secret values in it).
- Vault secret `tmdb_refresh_secret_key` (owner runs
  `select vault.create_secret('<sb_secret_… key>', 'tmdb_refresh_secret_key')`).

**Test first** (manual check, written before applying):
- Retention: insert two test rows into `tmdb_refresh_runs` with `started_at` `now() - interval '100
  days'` and `now() - interval '60 days'`, run the retention job's command once
  (`select cron.schedule` body, executed directly), and expect the 100-day row gone and the 60-day
  row present. Delete the 60-day test row after.
- Schedule: `select jobname, schedule from cron.job` lists both jobs; after the next top of the hour,
  `tmdb_refresh_runs` has a new row with `checked = 0`: the backfill just stamped every item, so
  nothing is due for 30 days. That is correct, not a fault. Every run still logs, which shows the
  job is alive.
- Pace (check ~30 days after the backfill, or simulate now by setting `tmdb_refresh_attempted_at`
  back 31 days on 10 test-chosen movies): an hourly run picks `ceil(eligible / 720)` items
  (3 at today's size), oldest first.

**Validation**:
- [Manual]: both checks above.

---

### Step 10 — Actor address helpers

> **Prompt**: Implement Step 10 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Do not push to
> `master` before Step 8 is verified. In `src/lib/movies.js`, replace `slugifyActor` with
> `actorSlug(id, name)` → `"<id>-<name-slug>"` (accents stripped via `normalize('NFD')`, then the
> `generateSlug` rule) and `parseActorSlug(slug)` → the leading numeric person ID, or `null` when the
> slug doesn't start with digits followed by `-` or end. Update its header comment to point at this
> increment. Replace the `slugifyActor` tests in `src/lib/__tests__/movies.spec.js` with new ones,
> written first; `npm test` RED then GREEN.

**What to build**:
- `src/lib/movies.js`: `actorSlug`, `parseActorSlug`; delete `slugifyActor` and `slugifyName` if
  unused (grep first).

**Test first** (one cycle per function):
1. `actorSlug(1372369, 'Samara Weaving')` → `'1372369-samara-weaving'`;
   `actorSlug(8691, 'Zoë Saldaña')` → `'8691-zoe-saldana'`;
   `actorSlug(135651, 'Michael B. Jordan')` → `'135651-michael-b-jordan'`.
2. `parseActorSlug('1372369-sam-weaving')` → `1372369`; `parseActorSlug('1372369')` → `1372369`;
   `parseActorSlug('samara-weaving-abc123')` → `null`.

**Validation**:
- [Automated]: `npm test` green (callers still import `slugifyActor` until Step 11, so expect
  `npm run build` to fail here; that is fixed next step).

---

### Step 11 — Resolve actor pages by person ID

> **Prompt**: Implement Step 11 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Do not push to
> `master` before Step 8 is verified. Add `resolveActor(movies, personId)` to a new
> `src/lib/actors.js`, returning `null` when no credit has that `id`, else `{ id, name, profilePath,
> movies }` where `movies` are those with a credit for the ID (each with `_billing_rank` = credit
> index) and name/headshot come from the credit on the movie with the latest `tmdb_refreshed_at`
> (nulls last). Rewrite `src/composables/useResolvedActor.js` on top of it using `parseActorSlug`,
> and expose `canonicalSlug`. In `src/views/ActorView.vue`, `router.replace` to the canonical slug
> (keep `route.query`) when the param differs; keep the existing not-found redirect home. In
> `src/components/detail/MovieCast.vue`, link with `actorSlug(member.id, member.name)` and render a
> non-link card when `member.id` is missing; key by `member.id ?? member.name`. Tests first, one cycle
> at a time: `src/lib/__tests__/actors.spec.js` (Vitest), then `e2e/actor-pages.spec.js`
> (Playwright, logged-out, read-only).

**What to build**:
- `src/lib/actors.js`: `resolveActor`.
- `useResolvedActor.js`: `{ actorName, actorProfilePath, canonicalSlug, movies, notFound }`.
- `ActorView.vue`: watch `canonicalSlug`; replace when it differs from `route.params.actorSlug`.
- `MovieCast.vue`: `<component :is="member.id ? RouterLink : 'div'">` (or equivalent), same styles.

**Test first** (one cycle each, in order):
1. Grouping: *Borderline* credits `{ id: 1372369, profile_path: '/a.jpg' }`, *Ready or Not* credits
   `{ id: 1372369, profile_path: '/b.jpg' }` → both movies returned.
2. Same name, different person: "Chris Evans" `16828` on Movie A, "Chris Evans" `1234567` on Movie B →
   resolving `16828` returns only Movie A.
3. Header: *Borderline* refreshed `2026-11-02` with `/a.jpg`, *Ready or Not* `2026-12-10` with
   `/b.jpg` (and a credit spelled "Bradley Pitt"-style variant on the older one) → `profilePath` `/b.jpg`
   and the newer name.
4. Unknown ID `9999999` → `null`.
5. E2E `e2e/actor-pages.spec.js`: `/actor/1372369-sam-weaving` ends at
   `/actor/1372369-samara-weaving`, and the grid shows *Ready or Not* and *Borderline*; going back
   does not land on `-sam-weaving`; `/actor/samara-weaving-abc123` ends at `/`. (Depends on the
   Step 8 backfill being in production data.)

**Validation**:
- [Automated]: `npm test`, `npm run test:e2e`, `npm run build` all green.
- [Manual]: at `npm run dev`, tap Samara Weaving on *Borderline*: the address is
  `/actor/1372369-samara-weaving` and 9 movies show. Open *It* (1990): its cast cards aren't links.
  Brad Pitt and Tom Cruise each have one page with all their owned movies.
- Push to `master` only now (backfill verified).

---

### Step 12 — Update CLAUDE.md, CONTEXT.md and the superseded discovery

> **Prompt**: Implement Step 12 of `_work/shipped/actor-identity-tmdb-refresh/plan.md`. Update `CLAUDE.md`:
> the Tech Stack TMDB row and TMDB Integration section no longer say "used only during admin data
> entry"; add `tmdb-refresh` under Supabase Edge Functions (hourly `pg_cron`; due after 30 days; batch size
> scales as `ceil(eligible / 720)`, capped at 50 with `batch_capped` logged; the
> 429/failure rules, run log + 90-day retention; callers send the `sb_secret_…` key on `apikey`, and
> every deploy must keep `verify_jwt = false`, per Key Decisions); add `TMDB_TOKEN` to the Edge Function env list and
> note the vault secret `tmdb_refresh_secret_key`; add the cast entry `id`, both refresh timestamps
> and `tmdb_refresh_runs` to the schema summary; update the `/actor/:actorSlug` route note and the
> `useResolvedActor` / `ActorView` descriptions; mention `supabase/migrations/`. Add **Actor** and
> **TMDB refresh** to `CONTEXT.md`. Add a "Superseded by `_work/shipped/actor-identity-tmdb-refresh/`" line at
> the top of `_work/shipped/actor-filmography/discovery.md`. Add the migration-file convention to
> `.agents/config/conventions.md` → `## Planning gotchas`. US English, plain voice.

**What to build**: the four doc edits above.

**Validation**:
- [Automated]: `grep -n "only during admin data entry" CLAUDE.md` returns nothing.
- [Manual]: read the changed sections once against the shipped code.

---

### Final — Record the durable behavior *(a spell you cast, not an implement-step)*

**Do not number this as an implementation step.** Cast it directly after Step 12.

> **Prompt**: Run `/feature update actor-pages` and `/feature update tmdb-refresh`. Neither doc
> exists yet (`_features/` holds only `.gitkeep`), so create each at area level: `actor-pages`
> backfills the existing actor page behavior from code (filmography grid, Top Billing sort, ignored
> shown) and folds in this increment's identity and address rules; `tmdb-refresh` covers what TMDB
> owns (cast, TMDB rating), the monthly cadence, longest-waiting-first order, failure and rate-limit
> rules, items without a TMDB ID, the run log and its retention, and the last refreshed date on the
> edit page. Fold in **only** user- or operator-observable behavior; leave point-in-time criteria
> (the one-time backfill, "the shipped discovery is marked superseded") in the shipped spec. Add a
> revision note dated today.
>
> **Validation**: Both docs describe current behavior with no transition-style ("goes from… to…")
> Rules; no doc is named after the increment.

---

## File Summary

| Action | File |
|--------|------|
| Create | `supabase/migrations/<ts>_tmdb_refresh_schema.sql` |
| Create | `supabase/migrations/<ts>_tmdb_refresh_schedule.sql` |
| Modify | `src/lib/tmdb.js` |
| Create | `src/lib/__tests__/tmdb.spec.js` |
| Modify | `src/composables/useTmdbSearch.js` |
| Modify | `src/lib/movies.js` |
| Modify | `src/lib/__tests__/movies.spec.js` |
| Modify | `src/composables/useMovieSubmit.js` |
| Modify | `src/stores/requests.js` |
| Create | `src/stores/__tests__/requests.spec.js` |
| Modify (if needed) | `src/test/mockSupabase.js` |
| Modify | `src/composables/useMovieForm.js` |
| Modify | `src/views/admin/MovieFormView.vue` |
| Create | `e2e/authenticated/admin-movie-form.spec.js` |
| Create | `supabase/functions/tmdb-refresh/refresh.ts` |
| Create | `supabase/functions/tmdb-refresh/refresh.test.ts` |
| Create | `supabase/functions/tmdb-refresh/queue.ts` |
| Create | `supabase/functions/tmdb-refresh/queue.test.ts` |
| Create | `supabase/functions/tmdb-refresh/index.ts` |
| Create (delete after running) | `_scratch/backfill-tmdb-refresh.mjs` |
| Create | `src/lib/actors.js` |
| Create | `src/lib/__tests__/actors.spec.js` |
| Modify | `src/composables/useResolvedActor.js` |
| Modify | `src/views/ActorView.vue` |
| Modify | `src/components/detail/MovieCast.vue` |
| Create | `e2e/actor-pages.spec.js` |
| Modify | `CLAUDE.md`, `CONTEXT.md`, `_work/shipped/actor-filmography/discovery.md`, `.agents/config/conventions.md` |
| _(work type: `change-to actor-pages`)_ Create/Update | `_features/actor-pages.md` (area-level, backfilled) and `_features/tmdb-refresh.md` (new area named by the spec); no doc named after the increment |
