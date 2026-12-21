---
name: ma-reconcile
description: Runs the Movies Anywhere reconciliation, which matches the household's Movies Anywhere export to the collection, asks the admin about uncertain matches in chat, and updates the master Google Sheet of issues to fix. Use when the admin says "run the Movies Anywhere reconciliation", "I have a new Movies Anywhere export", "update the Movies Anywhere sheet", or that a Movies Anywhere match is wrong (e.g. "the Halloween match is wrong").
---

# Movies Anywhere reconciliation

The tool is `scripts/ma-reconcile/`, run as `npm run ma:reconcile -- <command>` from the repo root.
It reads movies and watch options and writes only the `ma_matches` table and the master sheet. Every
fix to a movie happens by hand in the admin form. Admin setup and recovery live in
`docs/movies-anywhere-reconciliation.md`; point the admin there when Google access is missing.

## Hard rules

- Never print a key or a `.env` value, and never open the Google key file. Check entries by name.
- Never write any table except `ma_matches`, and in `ma_matches` delete only the row being undone.
- Never answer a review question for the admin. A suggestion is only a suggestion.

## 1. Check the `.env` entries

```bash
grep -oE '^(VITE_SUPABASE_URL|SUPABASE_SECRET_KEY|VITE_TMDB_TOKEN|GOOGLE_[A-Z_]+|MA_[A-Z_]+)=' .env
```

Six names must print: the three above plus `GOOGLE_SERVICE_ACCOUNT_KEY_FILE`,
`MA_EXPORT_FOLDER_ID` and `MA_SHEET_ID`. If a Google entry is missing, stop and send the admin to the runbook's
Google setup. If the master sheet is new, run `check-google` (prints the newest export's name and
the sheet's title), then `setup-sheet` (safe to repeat; it changes nothing on a set-up sheet).

## 2. Match

```bash
npm run ma:reconcile -- match
```

It takes the newest `<YYYYMMDD>_macatalog` export from the Drive folder, saves it under
`_scratch/movies-anywhere-reconciliation/runs/<export-date>/`, saves the confident matches, writes
`review.json` beside it and prints counts. If Drive is unreachable, or the admin has a CSV file, use
`match --export <path-to-file.csv>`. The file name must start with the export date (`20261219_…`).

## 3. Ask each review question

Read `review.json`: `{ exportName, exportDate, questions }`, each question
`{ contentId, title, year, runtime, quality, url, candidates, suggested }`, each candidate
`{ movieId, title, year, runtime, maQuality, detail }`. `suggested` is the candidate's `movieId`
closest in year, then runtime, or null.

Say how many questions there are, then ask them **one at a time**, always in this layout:

```
Question 3 of 12
Export: Halloween (2018), 106 min, HD  (moviesanywhere.com/movie/halloween-2018)
Candidates:
  A. Halloween (2018), no runtime stored, no Movies Anywhere entry  (detail link)
Evidence: same title and year; the collection has no runtime, so the tool couldn't confirm it.
Suggested: A
Answer: A, ignore, or skip
```

- Evidence is what you can see in the question: title match, year and runtime gaps, the candidate's
  Movies Anywhere quality. No candidates means the TMDB lookup failed: say so and offer only
  ignore or skip.
- Suggest `ignore` when no candidate is plausible, otherwise the `suggested` candidate.
- Record each answer before asking the next:
  `npm run ma:reconcile -- decide <contentId> <movieId>` or `... decide <contentId> ignore`.
- **skip** records nothing. The entry shows as "Awaiting review" and is asked again next run.

## 4. Report

```bash
npm run ma:reconcile -- report
```

It works out the issues from the latest saved export, merges each kind into its own tab (Add to MA,
Quality changed, Missing link, Possibly removed, Not in collection, Awaiting review), hides each
tab's ticked and fixed rows, rewrites `Everything` and writes the counts to `Summary`. Tell the
admin, in a few lines, using the tab names it prints: each tab's found and open counts, new rows,
rows marked fixed and rows reopened.

`report` checks the sheet before writing anything and stops if something is off:

- **It asks for `setup-sheet`** (an old tab still has rows to move, or a tab is missing): run
  `npm run ma:reconcile -- setup-sheet`, show the admin what it printed, then run `report` again.
  Before `setup-sheet` moves the old tab's rows, make sure the admin has a copy of the sheet (File →
  Make a copy). If `setup-sheet` stops on a row with no Key, pass its message to the admin.
- **A tab is missing because it was renamed**: ask the admin to rename it back rather than running
  `setup-sheet`, which would add an empty tab beside the renamed one.
- **A row is on the wrong tab**: pass the message on (it names the row, its tab and the right tab)
  and ask the admin to move the row, then run `report` again.

## Changing a decision

- **A "Not in the collection" entry the admin never wants:** `decide <contentId> ignore`, using the
  row's MA ID column. `decide` only accepts entries in the latest saved export.
- **A wrong match, with the right answer known:** `decide <contentId> <movieId|ignore>` replaces it.
- **Undo a wrong match** (the spec's path): with the Supabase MCP (project `cfeopkbpotkyxhthgcfo`),
  find the row first, show it to the admin and get a yes:

  ```sql
  select m.content_id, m.export_title, m.export_year, m.export_quality, m.method, mv.title
  from public.ma_matches m left join public.movies mv on mv.id = m.movie_id
  where m.export_title ilike '%halloween%';  -- the title the admin named
  ```

  Then `delete from public.ma_matches where content_id = '<that content id>';` (one row, by
  `content_id` only). Run `match` again: the entry is matched afresh or comes back as a question.
  Then run `report`.
