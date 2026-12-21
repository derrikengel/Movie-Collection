# Plan: Movies Anywhere Reconciliation

**Spec**: `_work/shipped/movies-anywhere-reconciliation/spec.md`
**Branch**: master (per `.agents/config/conventions.md`, work is committed directly to `master`)
**Work type**: new-capability
**Feature doc**: movies-anywhere-reconciliation

## Context

The admin needs to know which owned movies gained or lost Movies Anywhere, without hunting by hand.
This builds a local tool that reads an export of the household's Movies Anywhere account, matches each
entry to a movie in the collection (remembering every decision in a new admin-only table), works out
the issues to fix, and merges them into one ongoing Google Sheet with a To do view. Claude Code
drives each run: it runs the tool and asks the uncertain matches in chat. The tool itself reads the
newest export from the admin's Google Drive and updates the master sheet, through a Google service
account, so no large data passes through the chat. The tool only reads movies and watch options;
every fix still happens in the existing admin form.

Nothing like it exists yet: the project has no local scripts folder, and the closest analogues are the
TMDB calls in `src/composables/useTmdbSearch.js`, the admin-only `tmdb_refresh_runs` table and its
migration, and the Edge Function pattern of keeping logic in plain, testable modules beside a thin
entry point. The unit of work is one pure module plus its tests per step, then the entry point, then
the sheet.

---

## Key Decisions

- **Where the tool lives (new convention)**: `scripts/ma-reconcile/`, plain Node ES modules run with
  `node --env-file=.env`. The repo has no `scripts/` folder yet, so this establishes one. Node is
  v24.12.0, which supports `--env-file` and global `fetch`. An npm script `ma:reconcile` runs it.
- **Tests (new convention)**: Vitest, in `scripts/ma-reconcile/__tests__/*.spec.js`. Vitest's
  default include already picks these up (`vite.config.js` only excludes `e2e/**` and
  `supabase/**`), so `npm test` runs them with no config change. `docs/testing.md` currently says unit
  tests live in `src/**/__tests__/`; Step 9 updates it. Tests are written test-first, per the
  project's rule (docs/testing.md, "When tests get written").
- **Pure modules, thin entry point**: as with the Edge Functions, all logic worth testing sits in
  modules that take plain inputs and return plain outputs: `export.js`, `normalize.js`, `match.js`,
  `issues.js`, `sheet.js`. Only `data.js` (Supabase), `tmdb.js` (TMDB), `google.js` (Drive and
  Sheets) and `index.js` (the commands) touch the network or disk, and tests never import them.
- **No imports from `src/`**: `src/` modules use the `@/` alias and `import.meta.env`, which plain
  Node can't resolve. The tool makes its own small TMDB search call (same endpoint and bearer header
  as `useTmdbSearch.js`) and its own title normalizing.
- **Keys** (settled in the spec): `SUPABASE_SECRET_KEY` (a dedicated `sb_secret_…` key, already in
  `.env`), plus `VITE_SUPABASE_URL` and `VITE_TMDB_TOKEN`, already in `.env`. The secret key
  bypasses RLS, so the script can write the decisions table; it must never write any other table.
  Google access adds three more `.env` entries, none committed:
  `GOOGLE_SERVICE_ACCOUNT_KEY_FILE` (absolute path to the service account's JSON key, stored outside
  the repo), `MA_EXPORT_FOLDER_ID` (the Drive folder holding the `_macatalog` exports; on
  2026-12-21 the export sat in folder `1dMMt-h1ITlB-LkbRhujVBtBYRz4jZl3S`) and `MA_SHEET_ID` (the
  master sheet).
- **Google access through a service account** (admin's choice, 2026-12-21): the export is about
  540 KB and the first master sheet will run past a thousand rows, too much to carry through the
  chat with the Google connectors on every run. The tool authenticates as a Google service account
  with the `google-auth-library` package (new dev dependency; lighter than `googleapis`) and calls
  the Drive and Sheets REST APIs with `fetch`. Scopes: `drive.readonly` and `spreadsheets`. The
  admin shares the export folder with the service account (Viewer) and the master sheet (Editor).
  The master sheet is created by the admin in their own Drive, not by the service account, so it
  counts against the admin's storage and they own it. The Google Sheets connector isn't used by
  the tool.
- **Decisions table**: `public.ma_matches`, one row per export entry, keyed by the export's
  Content ID. Columns: `content_id` (text, primary key), `ma_slug` (text, the title part of the
  Movies Anywhere link), `export_title`, `export_year`, `export_quality`, `movie_id` (uuid, null for
  ignore, `references movies on delete cascade`), `verdict` (`match` or `ignore`, checked; `match`
  needs a `movie_id`, `ignore` needs none), `method` (`link`, `tmdb`, `title` or `review`),
  `decided_at` (timestamptz, default now). Keeping each edition's title and quality lets the
  planned "Version Owned" feature assign matches to versions later. `on delete cascade` makes a
  match whose movie was deleted disappear, so that entry is matched afresh (spec edge case). RLS on,
  with admin-only select, insert, update and delete policies using the same `is_admin` check as
  `tmdb_refresh_runs`.
- **"Not in the collection" is never stored**: per the spec, an entry with no candidate is listed
  and matched again every run. Only `match` and `ignore` rows exist in the table.
- **Matching order and confidence**: (1) a remembered decision; (2) a movie whose stored Movies
  Anywhere link has the same slug, confident; (3) TMDB search on the normalized title and year: if
  the top result's year is within 1 of the export's and its `tmdb_id` belongs to exactly one movie
  in the collection, confident; (4) normalized-title match on the collection: confident only when
  exactly one movie has the same normalized title, a year within 1 and a runtime within 5 minutes
  (the export has `Runtime (Minutes)`, movies have `runtime_minutes`); a missing runtime on either
  side is not confident. Any movie whose normalized title matches with a year within 2 makes the
  entry uncertain (sent to review); none means not in the collection. Years differ by 1 fairly
  often between Movies Anywhere and the collection, and by 2 rarely (admin, 2026-12-21), so 1 is
  trusted and 2 is asked. Normalizing
  lowercases, strips punctuation and accents, drops a leading "the", and drops edition words
  ("unrated", "extended edition", "director's cut", "theatrical", "special edition") plus a trailing
  year, so "Step Brothers (Unrated)" reaches Step Brothers. Several entries may match one movie; an
  entry never matches more than one.
- **What the export contains** (read 2026-12-21 from the admin's real export, which they never
  edit): a Google Sheet in their Drive named `<YYYYMMDD>_macatalog` (e.g. `20261219_macatalog`), one
  row per movie in the household's own account, about 540 KB. Columns, in order: `Movie`,
  `Description`, `Genre`, `Runtime (Minutes)`, `Release Year`, `Release Date` (MM/DD/YYYY),
  `Rating`, `Quality` (e.g. `4K`), `Retailer`, `Purchase Date`, `URL`
  (`https://moviesanywhere.com/movie/<slug>`), `Content ID` (32 hex characters),
  `Rotten Tomatoes Score`, `Rotten Tomatoes Status`, `Audio Format`, `HDR/Color Format`,
  `Closed Captions`, `Audio Language`. The tool needs `Movie`, `Runtime (Minutes)`, `Release Year`,
  `Quality`, `URL` and `Content ID`. `Description` holds commas and quotes, so the CSV reader must
  handle quoted fields. The export date is the file name's `YYYYMMDD`. Stored links use the same
  form (checked live: e.g. `https://moviesanywhere.com/movie/now-you-see-me-2-2016`).
- **Qualities** (checked live, 2026-12-21): stored Movies Anywhere qualities are `SD`, `HD` and `4K`.
  Of 1,448 Movies Anywhere entries, 240 have a link and 1,208 are quality-only. Ranking for "best
  edition": 4K > HD > SD. One movie has no `tmdb_id`.
- **Issue kinds and the extra column**: Add to Movies Anywhere, Quality changed, Possibly removed,
  Missing link, Not in the collection, Awaiting review. Each sheet row also gets a **Stored entry**
  column (`link` or `quality only`) so the admin can filter the first run's long, mostly legacy
  "Possibly removed" list and see real removals (entries that had a link) first. This settles the
  spec's "first-run noise" question.
- **How a run flows**: `match` (find the newest `_macatalog` export in the folder, export it as CSV
  through the Drive API, match, save confident decisions, write the review list) → Claude Code asks
  each review question in chat and records each answer with `decide` → `report` (work out issues,
  read the master sheet, merge, write it back, print counts). `match --export <file.csv>` reads a
  local CSV instead, for testing or if Drive is unreachable. The export CSV and review list are
  saved under `_scratch/movies-anywhere-reconciliation/runs/<export-date>/` (git-ignored). Undoing a
  wrong match is a `delete from ma_matches where content_id = …` that Claude Code runs through the
  Supabase MCP, per the spec. The tool gets no undo command.
- **The sheet round trip**: `report` reads the master sheet's `Issues` tab (Sheets API
  `values.get`), turns it into row objects, merges (`sheet.js`), and writes the whole grid back
  (`values.update`, `USER_ENTERED`, so links become `HYPERLINK` formulas and Done stays a checkbox).
  Existing rows keep their place, so the admin's own sorting survives; new rows go at the bottom.
  Converting between the grid and row objects is pure and tested in `sheet.js`. A `Summary` tab
  holds the latest run's counts. `setup-sheet` applies the one-time formatting through
  `batchUpdate`: header row, frozen header, Done as checkboxes, hidden Key column, the "To do"
  filter view.
- **Sheet row identity**: a hidden **Key** column, `<issue kind>|<movie id>` (or
  `<issue kind>|<content id>` for Not in the collection and Awaiting review). The merge matches rows
  by Key, never by position, so sorting or filtering the sheet never breaks a run. Columns the tool
  doesn't own are left alone.
- **Reopening a ticked issue**: a ticked row the next run still finds is unticked and marked
  "still found". Confirmed by the admin on 2026-12-21. `report` also unhides every unticked row,
  since the on-edit script hid it when it was ticked. There is no "skip" state: every issue kind
  has a fix in the admin form, and an unwanted "Not in the collection" entry is recorded as
  `ignore` with `decide` (admin, 2026-12-21).
- **Hiding a row on tick**: Google Sheets filter views don't re-apply after an edit, so a ticked row
  would stay visible in To do until refreshed. Step 7 adds a small Apps Script `onEdit` trigger
  bound to the sheet (kept in the repo as `scripts/ma-reconcile/sheet-on-edit.gs`) that hides the
  row as soon as its Done box is ticked. The admin pastes it in once. If they'd rather refresh by
  hand, the step is skippable.
- **Google setup for the admin** (one time, before Step 7, about 15 minutes):
  1. In the Google Cloud console (console.cloud.google.com), signed in as the Google account that
     owns the exports, pick the project. The admin chose to reuse their existing project
     **"Engel Movies"** (project ID `movies-4348d`), an older Firebase project, on 2026-12-21.
     Deleting that project would break the reconciliation, so the runbook must say so. No billing
     account is needed.
  2. Enable the **Google Drive API** and **Google Sheets API** for it (APIs & Services → Library).
  3. Create a service account (IAM & Admin → Service Accounts), no roles needed. Note its email
     (`…@….iam.gserviceaccount.com`).
  4. On the service account, Keys → Add key → JSON. Save the file outside the repo (e.g.
     `C:\Users\<you>\.secrets\movie-collection-google.json`) and never commit or paste it.
  5. In Drive, share the folder holding the `_macatalog` exports with the service account's email
     as **Viewer**.
  6. Create an empty Google Sheet "Movies Anywhere reconciliation" in the admin's Drive and share
     it with the service account's email as **Editor**.
  7. Add to `.env`: `GOOGLE_SERVICE_ACCOUNT_KEY_FILE=<path from step 4>`,
     `MA_EXPORT_FOLDER_ID=<the folder's id from its address>`, `MA_SHEET_ID=<the sheet's id from its
     address>`.
- **Google limits and costs** (checked against Google's published quotas at planning time; re-check
  at setup): the Drive and Sheets APIs are free and need no billing account. Sheets allows about 60
  read and 60 write requests a minute per account; a run makes fewer than ten. A spreadsheet holds
  up to 10 million cells; the master sheet needs about 16 columns × a few thousand rows. Service
  accounts can't own new Drive files, which is why the admin creates the master sheet. A personal
  Google account has no organization policy blocking service account keys (new Workspace
  organizations block them by default).
- **Commands**: `npm test` (Vitest, includes the new tests), `npm run build` (run from PowerShell or
  a `C:\` path, per the planning gotchas). Migrations go in
  `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql` and are applied with the Supabase MCP
  `apply_migration` under the same name. Project ref `cfeopkbpotkyxhthgcfo`.

---

## Steps

Each step is designed to be completed independently in its own context window.
The step heading contains a ready-to-use prompt you can paste into a new session.

---

### Step 1 — Create the `ma_matches` decisions table

> **Prompt**: Implement Step 1 of `_work/shipped/movies-anywhere-reconciliation/plan.md`. Write
> `supabase/migrations/<YYYYMMDDHHMMSS>_ma_matches.sql` creating `public.ma_matches` exactly as the
> plan's "Decisions table" Key Decision describes: primary key `content_id`, `movie_id` referencing
> `public.movies(id)` on delete cascade, a check that `verdict` is `match` (with a `movie_id`) or
> `ignore` (without), a check on `method`, `decided_at` defaulting to now, and an index on
> `movie_id`. Enable RLS and add admin-only select, insert, update and delete policies modeled on
> the `Admin read` policy in `supabase/migrations/20261216203830_tmdb_refresh_schema.sql`. Apply it
> with the Supabase MCP `apply_migration` (project `cfeopkbpotkyxhthgcfo`) under the same name, then
> run the manual checks below and record what you saw.

**What to build**: one migration file; the applied migration.

**Test first**:
- Before applying, define the manual check: as the `anon` role (`set local role anon;` in a
  transaction), selecting from and inserting into `ma_matches` must return no rows and fail
  respectively. As the owner, a `match` row without a `movie_id` must be refused by the check.
- Running the check before the migration should fail with "relation does not exist" (RED).

**Validation**:
- [Manual]: after applying, `select * from ma_matches` as `anon` returns 0 rows, and an insert as
  `anon` fails with an RLS error. `get_advisors` (security) reports nothing new for `ma_matches`.
- [Manual]: deleting a movie in a rolled-back transaction removes its `ma_matches` row.

---

### Step 2 — Read a Movies Anywhere export

> **Prompt**: Implement Step 2 of `_work/shipped/movies-anywhere-reconciliation/plan.md`. Create
> `scripts/ma-reconcile/export.js` exporting `parseExport(csvText, fileName)`, which returns
> `{ exportDate, rows }`. Each row is `{ contentId, title, year, runtime, quality, url, slug }`, read
> from the columns listed in the plan's "What the export contains" Key Decision (`Content ID`,
> `Movie`, `Release Year`, `Runtime (Minutes)`, `Quality`, `URL`), where `slug` is the part after
> `/movie/` in the link. Other columns are ignored. It throws a plain-language error when the file
> has no title rows or lacks a required column. The export date is the `YYYYMMDD` at the start of
> the file name (`20261219_macatalog` → `2026-12-19`). Handle quoted CSV fields: `Description`
> holds commas and quotes. Write the tests first in `scripts/ma-reconcile/__tests__/export.spec.js`
> with a small inline fixture using the real header and invented rows. Run `npm test`.

**What to build**: `scripts/ma-reconcile/export.js` and its spec.

**Test first**: one behavior per cycle, RED before each implementation:
- A two-row export gives two rows with the expected fields, including the slug from the link.
- A description containing commas and quotes doesn't shift the columns after it.
- An export with a header but no rows throws "the export has no titles".
- An export missing the `Content ID` column throws an error naming the missing column.
- `20261219_macatalog` gives the export date 2026-12-19.

**Validation**:
- [Automated]: `npm test`. All `export.spec.js` tests pass, and the existing tests still pass.

---

### Step 3 — Normalize titles and links

> **Prompt**: Implement Step 3 of `_work/shipped/movies-anywhere-reconciliation/plan.md`. Create
> `scripts/ma-reconcile/normalize.js` exporting `normalizeTitle(title)` and `slugFromUrl(url)`,
> following the normalizing rules in the plan's "Matching order and confidence" Key Decision.
> Write the tests first in `scripts/ma-reconcile/__tests__/normalize.spec.js`, one behavior per
> cycle, each RED before GREEN. Run `npm test`.

**What to build**: `scripts/ma-reconcile/normalize.js` and its spec.

**Test first**:
- "Mission: Impossible – Fallout" and "Mission Impossible Fallout" normalize the same.
- "The Dark Knight" and "Dark Knight" normalize the same.
- "Step Brothers (Unrated)" and "Step Brothers" normalize the same.
- "Amélie" and "Amelie" normalize the same.
- `slugFromUrl('https://moviesanywhere.com/movie/now-you-see-me-2-2016')` is `now-you-see-me-2-2016`;
  an empty or non-Movies Anywhere link gives null.

**Validation**:
- [Automated]: `npm test` passes.

---

### Step 4 — Match export entries to movies

> **Prompt**: Implement Step 4 of `_work/shipped/movies-anywhere-reconciliation/plan.md`. Create
> `scripts/ma-reconcile/match.js` exporting
> `async matchEntries({ rows, movies, decisions, lookupTmdb })`, where `rows` come from
> `parseExport`, `movies` are `{ id, title, year, tmdbId, maUrl, maQuality }`, `decisions` are
> `ma_matches` rows, and `lookupTmdb(title, year)` resolves to a TMDB id or null (injected, so
> tests stub it). It returns one result per row:
> `{ row, outcome: 'remembered' | 'matched' | 'ignored' | 'review' | 'none', movieId, method, candidates }`.
> Follow the matching order and confidence rules in the plan's Key Decisions. Use `normalize.js`
> from Step 3. A remembered decision skips everything else. A TMDB lookup that throws makes that
> row `review`, never `none`. Write the tests first in `scripts/ma-reconcile/__tests__/match.spec.js`,
> one behavior per cycle. Run `npm test`.

**What to build**: `scripts/ma-reconcile/match.js` and its spec.

**Test first**: the spec's scenarios as unit cases, each RED before GREEN:
- A stored link with the same slug matches without TMDB being called ("A stored Movies Anywhere link
  matches without review").
- A TMDB id held by exactly one movie matches ("A TMDB match is remembered without review", Sinners
  2025).
- Two entries, "Step Brothers" and "Step Brothers (Unrated)", both match the one Step Brothers.
- "101 Dalmatians" (1961), with only the 1996 movie in the collection and TMDB not settling it,
  comes back `review` with the 1996 movie as a candidate.
- A title match one year apart with runtimes within 5 minutes comes back `matched`; the same title
  two years apart comes back `review`.
- An entry resembling nothing ("Paw Patrol: The Movie", 2021) comes back `none`.
- A remembered `ignore` comes back `ignored` and `lookupTmdb` is never called.
- A TMDB lookup that throws gives `review`.

**Validation**:
- [Automated]: `npm test` passes.

---

### Step 5 — Work out the issues

> **Prompt**: Implement Step 5 of `_work/shipped/movies-anywhere-reconciliation/plan.md`. Create
> `scripts/ma-reconcile/issues.js` exporting `findIssues({ results, movies })`, where `results` come
> from `matchEntries` (Step 4) and `movies` are as in Step 4 (a movie with a Movies Anywhere entry
> that has a quality or a link counts as on Movies Anywhere, as on the detail page). It returns
> issue objects `{ kind, key, movieId, slug, title, year, collectionQuality, maQuality, maUrl,
> contentId, storedEntry }` using the kinds, best-edition rule (4K > HD > SD) and Key format in the
> plan's Key Decisions. A movie with no issue produces nothing. Write the tests first in
> `scripts/ma-reconcile/__tests__/issues.spec.js`, one behavior per cycle. Run `npm test`.

**What to build**: `scripts/ma-reconcile/issues.js` and its spec.

**Test first**: one cycle each, using the spec's examples:
- Top Gun: Maverick matched, with no Movies Anywhere entry → Add to Movies Anywhere.
- Barbie, 4K with a link on both sides → no issue.
- Knives Out with a Movies Anywhere entry and no matched entry → Possibly removed, stored entry
  `link`. Mission: Impossible – Fallout, quality-only → Possibly removed, stored entry
  `quality only`.
- Dune stored HD, export 4K → Quality changed.
- Inception on both with no stored link → Missing link carrying the export's link.
- Step Brothers stored 4K, export 4K and HD editions → no issue; with only the HD edition left →
  Quality changed (4K vs HD), not Possibly removed.
- A `none` result → Not in the collection; a `review` result → Awaiting review.

**Validation**:
- [Automated]: `npm test` passes.

---

### Step 6 — Merge issues into the master sheet's rows

> **Prompt**: Implement Step 6 of `_work/shipped/movies-anywhere-reconciliation/plan.md`. Create
> `scripts/ma-reconcile/sheet.js` exporting `SHEET_COLUMNS` (Done, Issue, Title, Year, Collection
> quality, MA quality, MA link, MA ID, Detail page, Edit, Stored entry, First found, Last found,
> Fixed, Note, Key), `rowsFromGrid(grid)` and `gridFromRows(rows)` (converting the Sheets API's
> array of arrays, header first, to and from row objects keyed by column name; Done is `TRUE` or
> `FALSE`; links are written as `=HYPERLINK("url","label")`), and
> `mergeSheet({ existingRows, issues, runDate, siteUrl })`, returning
> `{ rows, counts: { added, fixed, reopened } }`. Follow the spec's "How a run updates the sheet" rules: match rows by
> Key; new issue adds an unticked row; an issue still found refreshes its values and Last found; an
> open row whose issue is gone gets Fixed = runDate; a ticked row whose issue is still found is
> unticked with Note "still found" (see the plan's "Reopening a ticked issue" decision); no row is
> ever dropped; columns not in `SHEET_COLUMNS` pass through untouched. Detail and Edit links are
> built from `siteUrl` (`https://movies.derrikengel.com`) and the slug; Edit is `/admin/add` for
> Not in the collection; blank cells where a value doesn't apply. Write the tests first in
> `scripts/ma-reconcile/__tests__/sheet.spec.js`, one behavior per cycle. Run `npm test`.

**What to build**: `scripts/ma-reconcile/sheet.js` and its spec.

**Test first**: the spec's sheet scenarios, each RED before GREEN:
- An empty sheet plus one issue gives one unticked row with both links.
- An unfixed issue keeps its row: no second row, and Last found is updated.
- An issue gone from the run marks its open row fixed on the run date.
- A ticked issue still found is unticked and noted "still found".
- A ticked issue no longer found stays ticked, with Fixed set.
- Rows are never dropped, and an extra column the admin added keeps its values.
- Merging the same issues twice on the same date changes nothing.
- A grid read back from the sheet and turned into rows, then into a grid again, is unchanged,
  including an extra admin column and a ticked Done box.

**Validation**:
- [Automated]: `npm test` passes.

---

### Step 7 — Connect to Google and set up the master sheet

> **Prompt**: Implement Step 7 of `_work/shipped/movies-anywhere-reconciliation/plan.md`. First check `.env`
> for `GOOGLE_SERVICE_ACCOUNT_KEY_FILE`, `MA_EXPORT_FOLDER_ID` and `MA_SHEET_ID` (names only, never
> print values). If any is missing, walk the admin through the setup in the plan's "Google setup for
> the admin" section and wait. Then `npm install --save-dev google-auth-library` and create
> `scripts/ma-reconcile/google.js`: `getAccessToken()` from the key file with scopes
> `drive.readonly` and `spreadsheets`; `findNewestExport(folderId)` (Drive `files.list`, name
> contains `_macatalog`, newest name first); `exportCsv(fileId)` (Drive `files.export`,
> `text/csv`); `readSheet(sheetId, range)` and `writeSheet(sheetId, range, grid)` (Sheets
> `values.get` / `values.update` with `USER_ENTERED`); `setupSheet(sheetId)` (`batchUpdate`: an
> `Issues` tab with the `SHEET_COLUMNS` header from `scripts/ma-reconcile/sheet.js`, frozen header,
> Done as checkboxes, Key hidden, a "To do" filter view showing Done unticked and Fixed blank, and a
> `Summary` tab). Create `scripts/ma-reconcile/index.js` with two commands for now,
> `check-google` (prints the newest export's name and the master sheet's title) and `setup-sheet`,
> and add the npm script `"ma:reconcile": "node --env-file=.env scripts/ma-reconcile/index.js"`.
> Stop with a clear message naming any missing `.env` entry. Write
> `scripts/ma-reconcile/sheet-on-edit.gs`, an Apps Script `onEdit` that hides a row on the `Issues`
> tab when its Done box is ticked, and ask the admin to paste it in (Extensions → Apps Script),
> which they may skip.

**What to build**: `scripts/ma-reconcile/google.js`, `scripts/ma-reconcile/index.js` (two
commands), `scripts/ma-reconcile/sheet-on-edit.gs`, `google-auth-library` in `package.json`, the
`ma:reconcile` npm script.

**Test first**:
- Define the manual checks below before writing. `google.js` is network-only and has no unit tests;
  the grid conversion it relies on is tested in Step 6.

**Validation**:
- [Automated]: `npm test` still passes.
- [Manual]: `npm run ma:reconcile -- check-google` prints `20261219_macatalog` (or a newer export)
  and the master sheet's title.
- [Manual]: after `npm run ma:reconcile -- setup-sheet`, the sheet has an `Issues` tab with the
  header frozen, a checkbox column, the Key column hidden, a "To do" filter view and a `Summary`
  tab. Running `setup-sheet` a second time changes nothing.
- [Manual]: with the Apps Script pasted in, ticking a Done box in a test row hides the row.

---

### Step 8 — Run a reconciliation end to end

> **Prompt**: Implement Step 8 of `_work/shipped/movies-anywhere-reconciliation/plan.md`. Create
> `scripts/ma-reconcile/data.js` (Supabase client from `VITE_SUPABASE_URL` and
> `SUPABASE_SECRET_KEY`; reads movies with `runtime_minutes`, `tmdb_id` and their Movies Anywhere
> `movie_services` row; reads, inserts and deletes nothing but `ma_matches`) and
> `scripts/ma-reconcile/tmdb.js` (`lookupTmdb(title, year)` using `GET /3/search/movie` with
> `VITE_TMDB_TOKEN`, as in `src/composables/useTmdbSearch.js`). Add three commands to
> `scripts/ma-reconcile/index.js`: `match [--export <file.csv>]` (newest export from Drive via
> `google.js` unless a local file is given; save the CSV under
> `_scratch/movies-anywhere-reconciliation/runs/<export-date>/`; parse, match, save confident
> matches with their method; write `review.json` with candidates and a suggested answer; print
> counts), `decide <contentId> <movieId|ignore>` (save one review answer with method `review`),
> and `report` (find issues from the saved export, read the `Issues` tab, merge with
> `mergeSheet`, write it back, write counts to `Summary`, print them). Then run it for real with
> the admin as the plan's "How a run flows" describes, asking each review question in chat.

**What to build**: `scripts/ma-reconcile/data.js`, `scripts/ma-reconcile/tmdb.js`, three commands in
`scripts/ma-reconcile/index.js`.

**Test first**:
- Define the manual checks below before writing. The logic is unit-tested in Steps 2–6; these
  files only connect it to Supabase, TMDB and Google.

**Validation**:
- [Automated]: `npm test` still passes.
- [Manual]: `npm run ma:reconcile -- match` prints counts that add up to the export's rows, and
  `select method, count(*) from ma_matches group by method` shows the saved matches.
- [Manual]: a second `match` on the same export asks nothing new and makes no TMDB lookups for
  remembered entries.
- [Manual]: after `report`, the sheet opens on To do; spot-check five rows: their Detail and Edit
  links open the right movie on movies.derrikengel.com.
- [Manual]: tick one row without fixing it, run `report` again on the same export: that row is
  unticked, marked "still found" and visible again (not left hidden by the on-edit script); the
  rest of the sheet is unchanged.
- [Manual]: `grep -n "from('" scripts/ma-reconcile/data.js` shows writes only to `ma_matches`.

---

### Step 9 — The `ma-reconcile` skill, a short runbook and project docs

> **Prompt**: Implement Step 9 of `_work/shipped/movies-anywhere-reconciliation/plan.md`. Use the
> `write-a-skill` skill to write `.claude/skills/ma-reconcile/SKILL.md`, a project skill (not part of
> the cantrip toolkit, so `/update-toolkit` leaves it alone) holding the procedure Claude Code follows
> to run a reconciliation. Its description should trigger on casual requests such as "run the Movies
> Anywhere reconciliation", "I have a new Movies Anywhere export" and "the Halloween match is wrong".
> It covers: checking the `.env` entries by name only (never printing values); `match` (newest
> export from Drive) and the `match --export` local-file fallback; asking each review question in
> chat, one at a time, in one fixed layout (export title, year, runtime and quality; each candidate
> with its year and runtime; the evidence; a suggested answer; the choices this movie / ignore /
> skip), recording answers with `decide`; `report` and summarizing its counts; undoing a wrong match
> by deleting only that `ma_matches` row through the Supabase MCP; and never writing any other table
> or printing a key. Then write `docs/movies-anywhere-reconciliation.md` as a **short** runbook for
> the admin, covering only what they do themselves: the one-time Google setup (from the plan's
> "Google setup for the admin"), the `.env` entries (`SUPABASE_SECRET_KEY`,
> `GOOGLE_SERVICE_ACCOUNT_KEY_FILE`, `MA_EXPORT_FOLDER_ID`, `MA_SHEET_ID`), recovery (a leaked
> Google key: delete it in the Cloud console and make a new one; replacing the Supabase secret key),
> and what breaks the tool (deleting the "Engel Movies" project `movies-4348d`, moving the exports
> folder, unsharing the folder or sheet). It points to the skill for running a reconciliation and
> does not repeat its steps. Update `docs/testing.md` and `.agents/config/stack.md` to say unit
> tests also live in `scripts/**/__tests__/`. In
> `CLAUDE.md`: add `scripts/ma-reconcile/` to the file structure, `ma_matches` to the schema
> summary, a "Local tools only" environment group with the four `.env` entries, and the
> reconciliation to "What's Built" with a pointer to the skill and the runbook. Add "Movies Anywhere
> reconciliation", "Master sheet" and "Ignore" to `CONTEXT.md`. Add the `scripts/` row to
> `.agents/config/paths.md`.

**What to build**: `.claude/skills/ma-reconcile/SKILL.md`, the short runbook, and the doc updates
listed.

**Validation**:
- [Automated]: `npm test` passes.
- [Manual]: in a fresh session, saying "I have a new Movies Anywhere export" loads the `ma-reconcile`
  skill and reaches an updated sheet without needing this plan.
- [Manual]: the runbook holds no run steps that duplicate the skill.

*Revised 2026-12-21 at the admin's request:* the runbook became the admin's guide to the ongoing
process (each run, working the sheet, what each issue means, what the next run does, a wrong match),
with setup, keys and recovery condensed into a reference section at the end. It describes the
process from the admin's side only; the commands stay in the skill.

---

### Final — Record the durable behavior *(a spell you cast, not an implement-step)*

> **Prompt**: Run `/feature update movies-anywhere-reconciliation` to verify the living behavioral
> doc reflects the actual implementation. Review each scenario against the code and test results.
> Update any scenario where the implementation diverged from the draft. Fill in the test coverage
> table with real test paths and line numbers, marking the sheet-view scenarios (ticking hides a
> row) by their manual check rather than a test. Remove the "Draft" banner. Commit the verified doc.
>
> **Validation**: Every scenario matches observable behavior; the coverage table has no
> unexpected "Not covered" gaps.

---

## File Summary

| Action | File |
|--------|------|
| Create | `supabase/migrations/<YYYYMMDDHHMMSS>_ma_matches.sql` |
| Create | `scripts/ma-reconcile/export.js` |
| Create | `scripts/ma-reconcile/normalize.js` |
| Create | `scripts/ma-reconcile/match.js` |
| Create | `scripts/ma-reconcile/issues.js` |
| Create | `scripts/ma-reconcile/sheet.js` |
| Create | `scripts/ma-reconcile/google.js` |
| Create | `scripts/ma-reconcile/data.js` |
| Create | `scripts/ma-reconcile/tmdb.js` |
| Create | `scripts/ma-reconcile/index.js` |
| Create | `scripts/ma-reconcile/sheet-on-edit.gs` |
| Create | `scripts/ma-reconcile/__tests__/export.spec.js` |
| Create | `scripts/ma-reconcile/__tests__/normalize.spec.js` |
| Create | `scripts/ma-reconcile/__tests__/match.spec.js` |
| Create | `scripts/ma-reconcile/__tests__/issues.spec.js` |
| Create | `scripts/ma-reconcile/__tests__/sheet.spec.js` |
| Create | `.claude/skills/ma-reconcile/SKILL.md` |
| Create | `docs/movies-anywhere-reconciliation.md` (short: setup, recovery, what breaks it) |
| Modify | `package.json` (`ma:reconcile` script, `google-auth-library` dev dependency) |
| Modify | `package-lock.json` |
| Modify | `docs/testing.md` |
| Modify | `CLAUDE.md` |
| Modify | `CONTEXT.md` |
| Modify | `.agents/config/stack.md` |
| Modify | `.agents/config/paths.md` |
| Update | `_features/movies-anywhere-reconciliation.md` (verify the draft, remove the banner) |
