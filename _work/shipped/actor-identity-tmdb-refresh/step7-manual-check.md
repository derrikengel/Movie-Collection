# Step 7 manual check: tmdb-refresh, batchSize 2

## Before (captured 2026-12-17, before deploy)

`select count(*) from tmdb_refresh_runs` → 0

Queue head (`movies where tmdb_id is not null order by tmdb_refresh_attempted_at nulls first, id limit 2`):

| id | title | tmdb_id | tmdb_rating | tmdb_refreshed_at | attempted_at | md5(description) | md5(poster_path) | md5(notes) | md5(cast_members) | cast | cast with id |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 00045bbd-6f3a-43b8-bad7-5e22551be3d0 | Bill & Ted's Bogus Journey | 1649 | 6.3 | null | null | 89037c579335302411d442c33a129eff | 50084c4ca5cf20face1dc1d8b16942d1 | d41d8cd98f00b204e9800998ecf8427e | 1050748ce237804a784d47608c1f57af | 10 | 0 |
| 0056474b-ee51-4ecf-ac12-861ba6fd9661 | Joker | 475557 | 8.1 | null | null | 792591b236eafaccb4c866130e0eb083 | 6cf8c264a6dd24734e6336b0ddcccb4a | d41d8cd98f00b204e9800998ecf8427e | a3e87a2ebd12d0b528ab0b7ae04a9eb1 | 10 | 0 |

## Invoke

Deployed `tmdb-refresh` v1 (verify_jwt on), then 2026-12-17T20:27:36Z:
`POST /functions/v1/tmdb-refresh` body `{"batchSize":2}`, bearer = the project's public legacy anon JWT
(passes JWT verification; the function itself writes with its own service-role env). Response, HTTP 200:

    {"run_id":1,"size":2,"checked":2,"changed":2,"failed":0,"failures":[],"stopped_early":false,"batch_capped":false}

## After

`tmdb_refresh_runs`: one row: id 1, started_at 20:27:37.93, finished_at 20:27:40.096, checked 2, changed 2,
failed 0, failures [], stopped_early false, batch_capped false.

| id | title | tmdb_rating | tmdb_refreshed_at | attempted_at | md5(description) | md5(poster_path) | md5(notes) | cast | cast with numeric id | cast[0] |
|---|---|---|---|---|---|---|---|---|---|---|
| 00045bbd-… | Bill & Ted's Bogus Journey | 6.3 | 2026-12-17 20:27:39.678 | same | 89037c579335302411d442c33a129eff (same) | 50084c4ca5cf20face1dc1d8b16942d1 (same) | d41d8cd98f00b204e9800998ecf8427e (same) | 10 | 10 | `{"id":6384,"name":"Keanu Reeves","character":"Ted","profile_path":"/8RZLOyYGsoRe9p44q3xin9QkMHv.jpg"}` |
| 0056474b-… | Joker | 8.1 | 2026-12-17 20:27:39.942 | same | 792591b236eafaccb4c866130e0eb083 (same) | 6cf8c264a6dd24734e6336b0ddcccb4a (same) | d41d8cd98f00b204e9800998ecf8427e (same) | 10 | 10 | `{"id":73421,"name":"Joaquin Phoenix","character":"Arthur Fleck","profile_path":"/u38k3hQBDwNX0VA22aQceDp9Iyv.jpg"}` |

Rows with `tmdb_refresh_attempted_at` set across movies + movie_requests: 2 (only these two were touched).

`changed: 2` with unchanged ratings is expected: the stored cast gained `id`s.

## Logs 20:20–20:45Z (function_logs, function_edge_logs, edge_logs)

Only one Edge Function invocation: `POST 200 /functions/v1/tmdb-refresh` at 20:27:40.256. No
`notify-movie-added` (or any other function) invocation. REST calls from the run, in order: POST
tmdb_refresh_runs (201), GET movies due (200), GET movie_requests due (200), PATCH movies id=eq.00045bbd… (200),
PATCH movies id=eq.0056474b… (200), PATCH tmdb_refresh_runs id=eq.1 (204). No INSERT on movies.

## Review fixes (2026-12-17), redeploy v2

- Migration `20261217203705_tmdb_refresh_runs_error.sql` applied; `tmdb_refresh_runs.error` exists.
- `tmdb-refresh` v2 deployed (verify_jwt on; files index.ts, auth.ts, refresh.ts, queue.ts).
- Anon-key call with `{"batchSize":2}` (net.http_post, request 146): `401 {"error":"unauthorized"}`.
  Run rows before 1, after 1; stamped items still 2. The function refused before opening a run row.
- Not exercised here: a service-role call against v2 (that would expose the key). Step 8's
  first backfill call is the first service-role run of v2; check its run row before looping.
- `npm run test:functions`: 37 passed. `deno check` and `deno lint` on index.ts/auth.ts: clean.

## Moved to the new API keys (2026-12-17), redeploy v3

Supabase retires the legacy `eyJ…` keys in early 2027. v3 is deployed with `verify_jwt = false`;
callers send the `sb_secret_…` key on `apikey`, checked in `auth.ts` against
`SUPABASE_SECRET_KEYS.default`. The function's own REST calls use the same key.

- Publishable key on `apikey` (request 147): `401 {"error":"unauthorized"}`.
- No key (request 148): `401 {"error":"unauthorized"}`.
- Both 401 rather than `500 misconfigured`, so `SUPABASE_SECRET_KEYS.default` exists in the
  function's environment. Run rows before 1, after 1.
- Not exercised: a secret-key call (would expose the key). Step 8's `--once` call is that check.
- `npm run test:functions`: 38 passed.

## Review fix: check order (2026-12-17), redeploy v6

`admitCaller` in `auth.ts` now decides the order: no secret key → 500 `misconfigured`; a caller without
the key → 401 whatever else is missing; only the key holder hears about another missing secret.
Deployed as platform version 6, `verify_jwt = false` kept.

- No key (net.http_post request 151): `401 {"error":"unauthorized"}`. Run rows before 54, after 54.
- `npm run test:functions`: 42 passed. `deno check index.ts`: clean.
