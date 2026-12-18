# Step 12 evidence: doc facts checked against shipped code

Each fact recorded in CLAUDE.md, CONTEXT.md or conventions.md, with the code that backs it.

| Fact recorded | Backed by |
|---|---|
| Hourly schedule, `0 * * * *`, job name `tmdb-refresh` | `supabase/migrations/20261217230540_tmdb_refresh_schedule.sql:10-12` |
| Vault secret name `tmdb_refresh_secret_key`, set by hand, never committed | same file `:4-5`, `:18-22` |
| Cron call sends the key on `apikey`, not `Authorization` | same file `:2-3`, `:16-18` |
| Daily retention deletes run rows older than 90 days (`15 3 * * *`) | same file `:30-35` |
| `tmdb_refreshed_at` / `tmdb_refresh_attempted_at` on `movies` and `movie_requests` | `supabase/migrations/20261216203830_tmdb_refresh_schema.sql:5-11` |
| `tmdb_refresh_runs` columns; RLS on; admin-only SELECT; no write policy | same file `:21-39` |
| `error` column on `tmdb_refresh_runs` | `supabase/migrations/20261217203705_tmdb_refresh_runs_error.sql:5-6` |
| Due rule: null or older than 30 days; null `tmdb_id` never picked; longest-waiting first | `supabase/functions/tmdb-refresh/queue.ts:1,63-96`; `index.ts:64-74` |
| Batch size `ceil(eligible / 720)`, min 1, cap 50, `capped` flag | `queue.ts:1-13` (`RUNS_PER_INTERVAL = 30 * 24`, `MAX_BATCH = 50`) |
| `batch_capped` written to run row | `index.ts:168,173,245` |
| `{ "batchSize": n }` override, still capped at 50 | `index.ts:104-115,166-168` |
| One TMDB call: `GET /3/movie/{id}?append_to_response=credits` | `index.ts:76-87` |
| 429 → stop, `stopped_early`, item and rest unstamped | `refresh.ts:60-62`; `index.ts:192-196` |
| 401/403 → stop, unstamped, reason in run `error` | `refresh.ts:66-68`; `index.ts:197-201,246` |
| Other non-2xx, network error, empty TMDB cast with stored cast → failure, stamp attempt only, listed in `failures` | `refresh.ts:32-37,70-84`; `index.ts:203-230` |
| Run that dies part-way records `error` | `index.ts:232-235,246` |
| PATCH by id only, never insert | `index.ts:89-102` |
| Caller key on `apikey`, compared with `default` key in `SUPABASE_SECRET_KEYS`, constant time, else 401 | `auth.ts:1-39`; `index.ts:14,121-124` |
| Function's own PostgREST calls use the secret key on `apikey` | `index.ts:39-44` |
| `TMDB_TOKEN` env var | `index.ts:15,78` |
| `verify_jwt = false` not enforced in repo: no `supabase/config.toml` | `ls supabase` → `functions`, `migrations` only |
| Cast entry `{ id, name, character, profile_path }`, top 10, `profile_path` `''` when none | `src/lib/tmdb.js:6-10`; `refresh.ts:39-50` |
| Cast mapping exists twice, kept in step | `refresh.ts:40` comment; `src/lib/tmdb.js:6-10` |
| Admin form fetches `/credits` on select | `src/composables/useTmdbSearch.js:30-61` |
| Add / fulfil sets both timestamps; edit omits cast, rating, timestamps | `src/lib/movies.js:62-93` (`buildMovieRow`, `isEdit` returns early) |
| Create request sets both timestamps | `src/stores/requests.js:84-87` |
| Rating read-only; last refreshed date on edit only; no cast in the form | `src/views/admin/MovieFormView.vue:246-248,460-466` (no cast markup in the template) |
| Actor slug `<id>-<name>`; parse leading digits then `-` or end | `src/lib/movies.js:24-41` |
| Actor resolved by person ID; header from latest `tmdb_refreshed_at`, nulls last; movies only | `src/lib/actors.js:1-38`; `src/composables/useResolvedActor.js:7-27` |
| Not found → home; wrong name part → `router.replace` keeping query | `src/views/ActorView.vue:22,29` |
| Cast members without an ID render as plain cards | `src/components/detail/MovieCast.vue:6-7,31` |

## Deviations from the plan summary

- `actorSlug` returns the bare ID when no Latin name part survives, and maps letters NFD doesn't split
  (`ø` → `o`, `ß` → `ss`, …). `src/lib/movies.js:14-32`. Not recorded in CLAUDE.md beyond the slug
  shape; the code comment covers it.
- `SUPABASE_SECRET_KEYS` is a platform-provided variable, not a hand-set secret. Listed in the env
  block with that note.
- The 429 path does not write `error`; it records `retry_after` in the HTTP response only
  (`index.ts:194`). The docs say only that it sets `stopped_early`.

## Not evidenced here

- Live deploy state (`verify_jwt` actually false on the deployed function, the vault secret existing,
  `TMDB_TOKEN` set) was not checked; this step is doc-only.
