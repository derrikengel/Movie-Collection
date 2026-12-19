# Discovery: Movies Anywhere Reconciliation

_Discovery input for `/spec` — produced by `/explore` on 2026-12-19. Scope: lightweight._

## Problem framing
- **Who:** the admin (content entry) directly; the family indirectly through watch options on the
  movie detail page.
- **Cost today:** Paramount and Lionsgate are adding titles to Movies Anywhere in monthly batches,
  and titles occasionally leave when they change studios. The admin can't tell which owned movies
  gained or lost Movies Anywhere, so watch options can't be trusted. Each Movies Anywhere change
  usually means changes to other services too (Fandango at Home, Apple TV, YouTube).
- **Worth keeping:** content entry stays manual and admin-driven. Adding a movie must not gain a step
  (no hunting for Movies Anywhere keys).
- **Observed vs assumed:** staleness from new batches is observed. Removals are known to happen but
  none has been confirmed in this collection yet.
- **Data on 2026-12-19:** export about 1,616 rows; Supabase has 2,056 movies, 1,448 with a
  `movies_anywhere` row, only 239 of those with a URL. Stored URLs use the same format as the export's
  URL column (`moviesanywhere.com/movie/<slug>`).
- **In one sentence:** I can't tell which of my movies gained or lost Movies Anywhere since I last
  entered the data, so I need a reliable list of what changed, in both directions, that I can act on
  by hand.

## Outcomes sought
- A report, run on demand at irregular intervals (e.g. Jan 12, then Mar 1), listing movies to add to
  Movies Anywhere and movies possibly removed from it.
- The report reflects current **state**, not change since last run: anything not yet fixed shows up
  again, so content entry can be spread over weeks with no separate checklist.
- Manual review is limited to matches that are truly uncertain, and each decision is asked once.

## Options considered
- **A. Fuzzy-match the full export against Supabase every run** (normalized title, year ±2,
  runtime). Rejected as the routine process: it re-surfaces the same uncertain matches each run and
  buries small batches. Kept as the fallback tier inside matching.
- **B. Compare the new export to the previous one by Content ID.** Exact and cheap, but it reports
  events, not state. Items not finished between runs drop out of the next report. It also can't see
  staleness that exists today. Rejected.
- **C. Store the Movies Anywhere key per movie, then join exactly.** Chosen, with one change: the
  admin never enters keys. The reconciliation tool saves them as a side effect of matching.
- **D. Match through TMDB** (title + year → `tmdb_id`, join on the `tmdb_id` every movie already
  has). Chosen as the main matching tier for export rows not yet known.
- **Where saved matches live:** Supabase table (chosen) vs a column on `movie_services` (can't record
  "ignore" for rows with no movie) vs a repo JSON file (drifts from live data).
- **How it runs:** local script (chosen) vs a Claude Code-only run (no new secrets, less repeatable)
  vs an admin upload page (most to build; possible later upgrade).

## Trade-offs & second-order effects
- Saved matches are trusted on later runs, so a wrong one stays wrong until noticed. The report should
  make saved matches visible and easy to undo.
- The local script needs a key that can write to the new table, which means putting the project's
  `sb_secret_…` key in local `.env`. Today the machine holds no such key.
- **Indirect benefit:** every match gives the Movies Anywhere URL (1,209 rows lack one) and the
  export's quality (HD/4K), so the report can suggest URLs and flag quality differences.
- **First-run noise:** legacy imported `movie_services` rows are inconsistent, so the first
  "possibly removed" list will include movies marked Movies Anywhere that never were. The first run
  doubles as a legacy-data cleanup.
- The report covers Movies Anywhere only. Its additions hint at changes to Fandango, Apple TV and
  YouTube, but it can't verify those services.

## Direction
- A **local script** reads a Movies Anywhere export CSV and reconciles it against Supabase:
  1. Export rows with a saved match join exactly by Content ID.
  2. Unknown rows match by stored Movies Anywhere URL, then TMDB (`tmdb_id`), then fuzzy fallback.
     Confident matches are saved automatically.
  3. Uncertain matches go to a review step where **Claude Code prepares each candidate with evidence
     and a suggested verdict, and the admin says yes or no**. Every decision is saved.
- Matches live in a **new Supabase table** mapping Content ID → movie, or **ignore** (duplicate
  editions, titles not in the collection), plus how it was matched.
- The report lists: **add** (in the export, no Movies Anywhere row), **possibly removed** (Movies
  Anywhere row, not in the export), and a lower-priority section of **extras** (URL to fill in,
  quality differences). Each item links to `/admin/edit/:slug`.

## Open questions for /spec
- Table name, columns and RLS (admin-only); whether it keys on Content ID, URL slug, or both.
- Confidence thresholds for auto-saving a match versus sending it to review.
- Report format and location (markdown in `_scratch/`, terminal, HTML) and how review decisions are
  recorded (interactive prompt vs an edited file the script reads back).
- How the script gets the secret key and the TMDB token locally, and keeping both out of the repo.
- Whether one export row can match several movies, or several rows one movie (e.g. two
  "101 Dalmatians" editions).
- How to present first-run noise from legacy rows so it doesn't drown out real removals.
- Admin upload page as a possible future upgrade: out of scope for now.
