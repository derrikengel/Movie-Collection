# Step 6 manual check: `setup-sheet` builds the tabs and moves the Issues rows

Run these from PowerShell at the repo root. Nothing here has been run yet: the worker that wrote
Step 6 didn't touch any Google Sheet.

## 1. Back up and point at the copy

1. Open the master sheet in Google Sheets. File → Make a copy. Keep "Share it with the same people"
   ticked, so the service account can edit the copy too (or share the copy with the service
   account's email, as an Editor).
2. Copy the copy's ID from its URL (`/spreadsheets/d/<ID>/edit`).
3. In `.env`, note the current `MA_SHEET_ID` (the real sheet), then set `MA_SHEET_ID` to the copy's
   ID.
4. `npm run ma:reconcile -- check-google` and confirm "Master sheet" shows the copy's title
   ("Copy of …").

## 2. Note the copy before the run

On the copy's `Issues` tab:

- **Rows per Issue kind.** Data → Create a filter, or a scratch cell on another tab with
  `=COUNTIF(Issues!B:B, "Add to Movies Anywhere")` and the same for each kind. (Issue is column B
  unless you moved it.) Write down the count for each of the six kinds:

  | Issue (on `Issues`) | Goes to tab | Rows |
  |---|---|---|
  | Add to Movies Anywhere | Add to MA | |
  | Quality changed | Quality changed | |
  | Missing link | Missing link | |
  | Possibly removed | Possibly removed | |
  | Not in the collection | Not in collection | |
  | Awaiting review | Awaiting review | |

- **Two sample rows.** Pick one ticked row with a Note, and one unticked row (a Not in the collection
  row is a good pick: its Edit link should become Add). For each, write down Title, Done, First found,
  Last found, Fixed and Note.
- **Rows with no Key.** Unhide the Key column and check every row with a Title has a Key. A row with
  none stops the move and names its row number. (If there are blank rows above it, the number can be
  off by the number of blank rows.)
- Before the change, `setup-sheet` would have reported "already set up" here, as no issue tabs
  existed and it only looked at `Issues` (RED). The new code is what's checked below.

## 3. Run it on the copy

```
npm run ma:reconcile -- setup-sheet
```

Expected output, roughly:

```
Set up the master sheet:
- added the Add to MA tab
- … (one line per new tab, then Everything)
- wrote the Add to MA header
- … (froze, bold, Done checkboxes, hid Key, per tab)
- made Everything warn on edits
Moved the Issues tab's rows to their tabs, then deleted Issues:
- Add to MA: N moved
- …
```

## 4. Compare

- [ ] Each tab's "moved" count matches the table in step 2.
- [ ] `Issues` is gone. The tabs read: Summary, Add to MA, Quality changed, Missing link, Possibly
      removed, Not in collection, Awaiting review, Everything.
- [ ] The two sample rows are on their tabs with the same Done, First found, Last found, Fixed and
      Note. The Not in collection row has its add link under **Add**, and no Edit column.
- [ ] Each issue tab shows only unticked, unfixed rows. (Unhide all rows on one tab to see the
      ticked and fixed ones are still there.)
- [ ] Key is hidden on every issue tab. Header is frozen and bold. Done is checkboxes.
- [ ] Each tab has only its own columns (no Issue column). An admin column from `Issues` appears only
      on tabs where one of its rows had a value in it.
- [ ] Everything exists, with its header (Issue, Done, Title, …). It stays empty until the next
      `report` (Step 7) fills it. Typing in a cell on it shows a warning that changes belong on the
      issue tabs; cancel it.
- [ ] Run `npm run ma:reconcile -- setup-sheet` a second time: it prints "The master sheet is already
      set up. Nothing changed."

If anything fails, stop. The real sheet hasn't been touched. Report what you saw.

## 5. The real sheet

1. Set `MA_SHEET_ID` in `.env` back to the real sheet's ID (noted in step 1).
2. `npm run ma:reconcile -- check-google` and confirm the title is the real sheet's.
3. Repeat step 2's notes (counts per kind, two rows), then `npm run ma:reconcile -- setup-sheet`.
4. Spot-check as in step 4, and run it a second time to see "Nothing changed".
5. Keep the copy until Step 7's `report` has run cleanly; it is the recovery path.

## If the move stops part-way

- **"Row N of the Issues tab has no Key"**: nothing was changed. Give that row a Key or delete it,
  and run again.
- **"… Issues rows weren't found on their tabs after the move"**: the issue tabs were written but
  `Issues` was kept. Run `setup-sheet` again: Keys already on a tab aren't added twice, and the output
  shows them as "already there". If it fails again, restore from the copy.
