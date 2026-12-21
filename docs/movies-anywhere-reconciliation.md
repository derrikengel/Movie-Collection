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

Each kind of issue has its own tab, with only the columns that job needs. A tab opens on its to-do
rows: rows you've ticked or that a run marked fixed are hidden. **Summary** comes first, with a link
to each tab and how many rows are open on it.

For each row: click **Edit** to open the movie in the admin form, make the fix, tick **Done**. The
**MA link** opens the movie on Movies Anywhere if you want to check it first.

| Tab | What to do |
|---|---|
| Add to MA | Add a Movies Anywhere watch option. Often other services changed too. |
| Quality changed | Update the Movies Anywhere quality. "Watch Now" picks the best quality, so this matters. |
| Missing link | Paste the row's MA link into the Movies Anywhere watch option. |
| Possibly removed | Check the MA link. If it's really gone, remove the Movies Anywhere watch option. |
| Not in collection | Click **Add** to add the movie, or ask Claude Code to ignore it. |
| Awaiting review | A question you skipped. It comes back at the next run. |

On Possibly removed, the MA link is the one stored in the collection, since the movie isn't in the
export. **Stored entry** shows whether that entry has a link or only a quality; a quality-only entry
has no MA link. Many quality-only entries came from an old import, so filter Stored entry to `link`
to see likely real removals first.

**Everything**, the last tab, is the history: every row from every issue tab, with an **Issue**
column naming its tab and when each issue was first found, last found and fixed. Its Done and Note
follow the issue tabs straight away, but you can't tick or type there; make changes on the issue
tab. Sort or filter it however you like.

**Formatting** you add on an issue tab stays with its rows, and so do columns you add. Everything is
rewritten by every run, so there only formatting applied to whole columns survives; colors on single
rows or cells are lost. Apply formatting to whole columns where you can.

**Don't rename** the tabs or the tool's column headers. The next run reads a renamed tab as missing
and stops. It treats a renamed column as one of yours and adds the tool's column back at the end, so
whatever was in it (ticks, notes, the hidden Key) is lost to the tool. You can reorder tabs and
columns freely.

The optional on-edit script (see Setup) hides a row the moment you tick it. Without it, a ticked row
stays in view until the next run hides it.

## What the next run does to the sheet

- New issues are added as new rows at the bottom of their tab. Existing rows stay where they are.
- An issue you fixed but didn't tick is marked fixed and hidden.
- An issue you ticked but the new export still shows is unticked, marked "still found" and shown
  again: the fix didn't take.
- Every tab is reset to show its to-do rows and hide ticked and fixed ones, including rows you
  unhid yourself.
- Everything and Summary are rewritten.
- Rows are never deleted, and columns you add yourself are left alone.
- If a tab is missing or renamed, or a row sits on the wrong tab, the run stops before writing
  anything and says what's wrong. Claude Code runs `setup-sheet` to add a missing tab back, empty.

## When a match is wrong

Tell Claude Code, for example "the Halloween match is wrong". It removes that one saved match and
the next run matches the movie again, asking you if it's unsure.

## Setup and keys (done once)

Already set up on 2026-12-21. Kept here for recovery.

**Google setup.** In the Google Cloud project **Engel Movies** (`movies-4348d`), the Drive and Sheets
APIs are enabled and the service account `ma-reconcile@movies-4348d.iam.gserviceaccount.com` has a
JSON key stored outside the repo. The exports folder is shared with it as Viewer, the master sheet as
Editor. The optional `scripts/ma-reconcile/sheet-on-edit.gs` (pasted into the sheet's Extensions →
Apps Script) hides a row on an issue tab the moment you tick it. If the script changes, paste it in
again over the old one and save.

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
