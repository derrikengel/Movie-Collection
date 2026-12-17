# Step 9 evidence (2026-12-17, project cfeopkbpotkyxhthgcfo)

## Preconditions
- movies / movie_requests with tmdb_id and null tmdb_refresh_attempted_at: 0 / 0
- vault.secrets rows named tmdb_refresh_secret_key: 1 (checked by name only)
- pg_cron installed before apply: no

## RED (before apply)
- `select jobname, schedule from cron.job` → ERROR 42P01 relation "cron.job" does not exist
- Retention fixtures inserted: run 55 (started_at now() - 100 days), run 56 (now() - 60 days)

## Apply
- `apply_migration` name `tmdb_refresh_schedule` → success; history version 20261217230540
- File renamed from 20261217211118_... to 20261217230540_tmdb_refresh_schedule.sql to match

## GREEN: schedule
| jobid | jobname | schedule | active | apikey header | Authorization header | key literal in command |
|---|---|---|---|---|---|---|
| 1 | tmdb-refresh | 0 * * * * | true | yes | no | no |
| 2 | tmdb-refresh-runs-retention | 15 3 * * * | true | no | no | no |

## GREEN: retention (job 2's stored command executed once)
- Remaining fixture rows: only id 56 (60 days). id 55 (100 days) gone.
- id 56 then deleted by hand. No fixtures remain.

## GREEN: hourly command, nothing due (job 1's stored command executed once)
- net._http_response 152: status 200, body
  `{"run_id":57,"size":3,"checked":0,"changed":0,"failed":0,"stopped_early":false,"batch_capped":false,"retry_after":null,"error":false}`
- tmdb_refresh_runs 57: finished_at 23:06:41, checked 0, error null

## Pace simulation
- Backdated tmdb_refresh_attempted_at on 10 movies to now() - 31..40 days (tmdb_refreshed_at untouched):
  Bill & Ted's Bogus Journey 31, Joker 32, Summer of 84 33, While You Were Sleeping 34, Snatch 35,
  Shrek 36, The Departed 37, Last Christmas 38, Election 39, Masterminds 40.
- eligible = 2065 → ceil(2065 / 720) = 3 expected.
- Run 58 (http 153, status 200): size 3, checked 3, failed 0, error null. Restamped: Masterminds,
  Election, Last Christmas (the three oldest); the other seven were untouched.
- Runs 59 and 60 (executed to clear the rest): checked 3 each, failed 0, error null.
- Left due: Bill & Ted's Bogus Journey (31 days). The 00:00 UTC cron run should pick it up.

## For the owner to check later
- After 2026-12-18 00:00 UTC: a new tmdb_refresh_runs row with error null that was not started by hand,
  checked = 1 (Bill & Ted), and Bill & Ted's tmdb_refresh_attempted_at is today. Hours after that should
  show checked = 0.
- After 03:15 UTC: `select * from cron.job_run_details where jobid = 2` shows status succeeded.
