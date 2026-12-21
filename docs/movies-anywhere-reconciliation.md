# Movies Anywhere reconciliation

Studios add titles to Movies Anywhere in batches, and titles sometimes leave. The reconciliation
compares your Movies Anywhere account with the collection and keeps one Google Sheet, "Movies
Anywhere reconciliation", listing the movies whose watch options need fixing. Run it whenever you
grab a new export, roughly monthly. Claude Code does the running; you answer a few questions and work
the sheet.

## Each run

1. **Export from Movies Anywhere.** It lands in Drive as `<YYYYMMDD>_macatalog`. Make sure it's in the
   exports folder with the earlier ones. Older exports can stay; the newest by date is used.
2. **Ask Claude Code**: "I have a new Movies Anywhere export." It runs the `ma-reconcile` skill.
3. **Answer the review questions**, one at a time in chat. Each shows the Movies Anywhere entry, the
   likely movie in the collection, the evidence and a suggestion. Answer with the movie, **ignore**
   (a movie you never want in the collection) or **skip** (decide later; it's asked again next run).
   Answers are remembered, so a question is never asked twice. Most runs have none or a few.
4. **Read the summary.** Claude Code reports what the run added, marked fixed and reopened. The
   sheet's Summary tab has the same counts.
5. **Work the sheet** whenever suits you (below). Nothing needs finishing before the next export.

## Working the sheet

The sheet opens on **To do**: only rows still needing a fix. **Everything** shows all rows, with when
each issue was first found, last found and fixed.

For each row: click **Edit** to open the movie in the admin form, make the fix, tick **Done**. The
**MA link** opens the movie on Movies Anywhere if you want to check it first. Filter or sort by
**Issue** to take one kind at a time.

| Issue | What to do |
|---|---|
| Add to Movies Anywhere | Add a Movies Anywhere watch option. Often other services changed too. |
| Quality changed | Update the Movies Anywhere quality. "Watch Now" picks the best quality, so this matters. |
| Possibly removed | Check the MA link. If it's really gone, remove the Movies Anywhere watch option. |
| Missing link | Paste the row's MA link into the Movies Anywhere watch option. |
| Not in the collection | Add the movie (Edit opens the add page), or ask Claude Code to ignore it. |
| Awaiting review | A question you skipped. It comes back at the next run. |

**Stored entry** shows whether the collection's Movies Anywhere entry has a link or only a quality.
Many quality-only entries came from an old import, so for "Possibly removed", filter Stored entry to
`link` to see likely real removals first.

## What the next run does to the sheet

- New issues are added as new rows.
- An issue you fixed but didn't tick is marked fixed and leaves To do.
- An issue you ticked but the new export still shows is unticked and marked "still found": the fix
  didn't take.
- Rows are never deleted, and columns you add yourself are left alone.

## When a match is wrong

Tell Claude Code, for example "the Halloween match is wrong". It removes that one saved match and
the next run matches the movie again, asking you if it's unsure.

## Setup and keys (done once)

Already set up on 2026-12-21. Kept here for recovery.

**Google setup.** In the Google Cloud project **Engel Movies** (`movies-4348d`), the Drive and Sheets
APIs are enabled and the service account `ma-reconcile@movies-4348d.iam.gserviceaccount.com` has a
JSON key stored outside the repo. The exports folder is shared with it as Viewer, the master sheet as
Editor. The optional `scripts/ma-reconcile/sheet-on-edit.gs` (pasted into the sheet's Extensions →
Apps Script) hides a row the moment you tick it.

**`.env` entries** (local only, never in Cloudflare or the repo): `SUPABASE_SECRET_KEY` (a dedicated
`sb_secret_…` key), `GOOGLE_SERVICE_ACCOUNT_KEY_FILE` (path to the JSON key), `MA_EXPORT_FOLDER_ID`,
`MA_SHEET_ID`. The tool also uses `VITE_SUPABASE_URL` and `VITE_TMDB_TOKEN`.

**What breaks it:** deleting the Engel Movies project, moving the exports folder or saving exports
elsewhere, unsharing the folder or sheet from the service account, or replacing the master sheet
(the new one starts with no history).

**If a key leaks:** for Google, delete the key on the service account (Cloud console → Keys), add a
new JSON key and update `GOOGLE_SERVICE_ACCOUNT_KEY_FILE`. For Supabase, create a new secret key
(Project Settings → API Keys), update `SUPABASE_SECRET_KEY`, then delete the old one. Never delete
the `default` key: the hourly TMDB refresh uses it.
