# Plan: Movies Anywhere Reconciliation Issue Tabs

**Spec**: `_work/shipped/ma-reconciliation-issue-tabs/spec.md`
**Branch**: master (work is committed directly to `master`, per `.agents/config/conventions.md`)
**Work type**: change-to movies-anywhere-reconciliation
**Feature doc**: movies-anywhere-reconciliation

## Context

The reconciliation tool (`scripts/ma-reconcile/`) merges every issue into one `Issues` tab of the
master Google Sheet, with a "To do" filter view and a `Summary` tab. This change splits the issues
into one tab per issue kind, each opening on its to-do rows with only the columns its job needs,
adds an Everything tab that shows every row with live ticks, gives Possibly removed rows the
collection's stored Movies Anywhere link, and moves the rows already on the `Issues` tab to their
new tabs. Matching and which issues are found are unchanged. The unit of work is the tool's pure
modules (tested with Vitest), then the Google glue in `google.js` and `index.js` (checked by hand
against the sheet), then the Apps Script and docs.

---

## Key Decisions

- **Supersedes the shipped plan's "To do filter view"** (`_work/shipped/movies-anywhere-reconciliation/plan.md`,
  Key Decisions). There are no filter views any more. "Opens on its to-do rows" is done by **hiding
  rows**: each run hides every row that is ticked or fixed and shows every other row, on every
  issue tab; the on-edit Apps Script still hides a row the moment it is ticked. A filter view per
  tab would need picking from the Data menu every time, which is the problem the spec set out to
  fix. `fitTodoView` and the `TODO_VIEW` setup go.
- **Tab layout lives in `sheet.js`** as one list, `ISSUE_TABS`, in tab order: `{ kind, tab, columns }`,
  where `kind` is the issue kind as `issues.js` names it ("Add to Movies Anywhere", "Not in the
  collection", …) and `tab` the tab name ("Add to MA", "Not in collection", …). Every tab's columns
  are, in order: Done, Title, Year, then the kind's own columns from the spec, then First found,
  Last found, Fixed, Note, Key. Key is on every issue tab, hidden, because merging is by Key. The
  `ISSUE_KINDS` list in `index.js` is replaced by this one.
- **Keys don't change.** A Key is still `<issue kind>|<movie id or content id>`, with the full kind
  name, so the rows moved off the `Issues` tab keep their identity, and a row's Key says which tab
  it belongs on.
- **Not in collection's add link** is a column called **Add**. No other tab has an Add column, and
  Not in collection has no Edit or Detail page column.
- **Possibly removed's MA link** is the movie's stored Movies Anywhere link (`movie.maUrl` from
  `readMovies`), set in `issues.js`. A quality-only movie's is blank. No new query.
- **The Everything tab is written by each run, with live Done and Note.** A sheet formula that
  stacks the issue tabs can't carry the links (reading a `HYPERLINK` cell through a formula gives
  only its label), so the run writes Everything itself: every row of every issue tab, in tab order,
  with an Issue column (the tab name), the full tool column set, and links as `HYPERLINK` formulas.
  Done and Note are formulas that look the row's Key up on its issue tab, finding the Key, Done and
  Note columns there by header name (`MATCH` on row 1), so a tick or a Note shows on Everything at
  once and the admin's column order on the issue tab doesn't matter. Each formula carries its Key as
  a literal, not a cell reference, so sorting Everything never breaks it. Done gets checkbox
  validation so it reads as a tick; a formula checkbox can't be clicked. Everything gets a
  warning-only protected range, so typing on it warns that changes belong on the issue tabs.
  Everything is the tool's own tab: each run clears and rewrites it, so its column order and any
  row-level formatting don't survive a run (whole-column formatting does). Admin-added columns on
  issue tabs don't appear on it. This narrows the spec's "formatting survives on any tab" for
  Everything only; `/feature update` records it.
- **Issue tabs keep row positions.** The existing merge already keeps rows in place and appends new
  ones; it now runs per tab. Writing values (`USER_ENTERED`) never touches formatting, so the
  admin's fills, colors, banding and conditional formats stay with their rows.
- **Moving the `Issues` tab is done by `setup-sheet`, not `report`.** `report` stops with a message
  ("run setup-sheet to move them") while an `Issues` tab exists. `setup-sheet` creates the missing
  tabs, splits the `Issues` rows by Key onto their tabs (merging by Key with anything already there,
  so a second attempt duplicates nothing), reads every tab back to check each moved Key is present,
  and only then deletes the `Issues` tab. A row on `Issues` with no Key (one the admin typed) stops
  the move, naming its row number, rather than being lost. Admin-added columns go onto a tab only
  if one of its moved rows has a value in them.
- **Back up before the move.** The master sheet is real data. Before Step 6's manual check, the admin
  makes a copy in Drive (File → Make a copy); the copy is the recovery path if the move goes wrong.
- **Missing tabs stop `report`** before it writes anything, naming every missing issue tab and
  Everything (by expected name, so a renamed tab reads as missing). `setup-sheet` recreates a missing
  tab empty. A row whose Key belongs to a different tab also stops `report`, naming the row's title,
  the tab it's on and the tab it belongs on.
- **Summary** keeps its run lines and gains a Tab column: one row per issue tab with a
  `HYPERLINK("#gid=<tab's sheetId>", "<tab name>")`, found this run, and open (not ticked, not
  fixed). The sheetIds come from the spreadsheet's tab list.
- **Tab order** is set only when `setup-sheet` creates a tab: Summary first, the issue tabs in
  `ISSUE_TABS` order, Everything last. Tabs the admin later reorders are left alone.
- **The Apps Script** (`sheet-on-edit.gs`) hides a ticked row on any tab whose name is one of the six
  issue tab names, instead of only `Issues`. The admin re-pastes it once.
- **Commands**: tests are `npm test` (Vitest; it already runs `scripts/**/__tests__/*.spec.js`); the
  tool is `npm run ma:reconcile -- <setup-sheet | match | decide | report>`. Run both from PowerShell
  on Windows. Tests stay beside the existing ones in `scripts/ma-reconcile/__tests__/`.

---

## Steps

Each step is designed to be completed independently in its own context window.
The step heading contains a ready-to-use prompt you can paste into a new session.

---

### Step 1 — Possibly removed rows carry the stored link

> **Prompt**: Implement Step 1 of `_work/shipped/ma-reconciliation-issue-tabs/plan.md`. In
> `scripts/ma-reconcile/issues.js`, a Possibly removed issue currently has `maUrl: null`; give it the
> movie's stored Movies Anywhere link (`movie.maUrl`), which stays null for a quality-only movie.
> Write the test first in `scripts/ma-reconcile/__tests__/issues.spec.js`, using the file's existing
> `movie`/`row` helpers, run `npm test` from PowerShell and see it fail, then make it pass.

**What to build**: one change in `issuesForMovie` in `scripts/ma-reconcile/issues.js`.

**Test first**:
- In `issues.spec.js`: Knives Out (2019) with `maUrl: 'https://moviesanywhere.com/movie/knives-out'`
  and no matched entry gives a Possibly removed issue whose `maUrl` is that link; Mission:
  Impossible – Fallout with a quality and no link gives one whose `maUrl` is null.
- `npm test` → RED on the first expectation.

**Validation**:
- [Automated]: `npm test` passes, including the existing issues tests.

---

### Step 2 — One column layout per issue tab

> **Prompt**: Implement Step 2 of `_work/shipped/ma-reconciliation-issue-tabs/plan.md`. In
> `scripts/ma-reconcile/sheet.js`, add `ISSUE_TABS` (tab order: Add to MA, Quality changed, Missing
> link, Possibly removed, Not in collection, Awaiting review), each `{ kind, tab, columns }` with
> the columns the plan's "Tab layout" Key Decision and the spec's "Columns per tab" list give. Make
> `mergeSheet` work on one tab: it takes that tab's existing rows and only that kind's issues, and
> writes only that tab's columns (no Issue column; Not in collection's add-page link under Add).
> Make `gridFromRows` order columns as the tab's header, then the tab's missing tool columns, then
> any other key a row carries. All existing merge rules (new, still found, fixed, reopened, never
> delete, admin columns kept, same issues twice changes nothing) must hold per tab. Update
> `scripts/ma-reconcile/__tests__/sheet.spec.js` test-first, one behavior at a time, with `npm test`
> from PowerShell. Don't touch `google.js` or `index.js` yet (`index.js` may stop working until
> Step 7; say so in the commit).

**What to build**: `ISSUE_TABS` and a tab-aware `mergeSheet` / `gridFromRows` / `issueValues` in
`scripts/ma-reconcile/sheet.js`. Drop `SHEET_COLUMNS` (or keep it only as the Everything column set
for Step 5). Export a helper that gives a kind's tab, for Steps 3 to 7.

**Test first** (one red-green cycle each):
- Merging Top Gun into an empty Add to MA tab gives a row with exactly the Add to MA columns: no
  Issue, Collection quality or Stored entry.
- Merging Paw Patrol into an empty Not in collection tab puts `/admin/add` under Add, with no Edit
  or Detail page column.
- Merging Knives Out into Possibly removed carries its stored MA link (as a `HYPERLINK` once
  gridded) and Stored entry.
- Adapt the existing mergeSheet tests (still found, fixed, reopened, ticked and gone, admin column
  kept, twice is a no-op) to per-tab rows; they should pass with no change to their rules.
- `gridFromRows` keeps the admin's header order on a tab and appends only that tab's missing tool
  columns.

**Validation**:
- [Automated]: `npm test` passes.

---

### Step 3 — Split the old Issues rows onto their tabs

> **Prompt**: Implement Step 3 of `_work/shipped/ma-reconciliation-issue-tabs/plan.md`. Add a pure function
> to `scripts/ma-reconcile/sheet.js` that takes the rows read from the old `Issues` tab (as
> `rowsFromGrid` gives them) and the rows already on each issue tab, and returns each tab's rows
> after the move, as the plan's "Moving the Issues tab" Key Decision describes: each row goes to the
> tab its Key names, keeping Done, dates, Note and admin columns; the Issue column is dropped; Not
> in the collection's Edit link becomes Add; a Key already on its tab isn't added twice; an admin
> column is kept only on a tab where a moved row has a value in it; a row with no Key throws an
> error naming its sheet row number. Write each test first in
> `scripts/ma-reconcile/__tests__/sheet.spec.js` and run `npm test` from PowerShell.

**What to build**: one pure function (e.g. `splitIssuesRows`) in `sheet.js`.

**Test first** (one cycle each):
- Top Gun (Add to Movies Anywhere, unticked, first found 2027-01-12) and Knives Out (Possibly
  removed, ticked, Note "check with Paramount") land on Add to MA and Possibly removed with those
  values, and no Issue column.
- A Not in the collection row's `/admin/add` link moves from Edit to Add.
- A "Checked on" column with "Jan 20" on Knives Out goes onto Possibly removed only.
- Splitting when the tab already holds Top Gun's Key leaves one Top Gun row.
- A row with no Key throws, naming its row number.

**Validation**:
- [Automated]: `npm test` passes.

---

### Step 4 — Which rows show, and rows on the wrong tab

> **Prompt**: Implement Step 4 of `_work/shipped/ma-reconciliation-issue-tabs/plan.md`. In
> `scripts/ma-reconcile/sheet.js`, replace `openRowRanges` with a pure function that, for one tab's
> rows in sheet order, gives the runs of sheet rows to hide (ticked or fixed) and to show (neither),
> as row indexes below the header, end exclusive. Add a second pure function that lists the rows on
> a tab whose Key names a different kind, with the tab they belong on. Write each test first in
> `scripts/ma-reconcile/__tests__/sheet.spec.js` (replacing the `openRowRanges` tests) and run
> `npm test` from PowerShell.

**What to build**: `rowVisibility(rows)` → `{ hide: [{ start, end }], show: [...] }` and
`misplacedRows(tab, rows)` in `sheet.js`; remove `openRowRanges`.

**Test first** (one cycle each):
- Rows Top Gun (open), Gladiator II (ticked), Sinners (fixed, unticked), Barbie (open) give show
  {1,2} and {4,5}, hide {2,4}.
- A reopened row (unticked, Fixed cleared by the merge) is in show.
- On Add to MA, a row keyed `Quality changed|dune` is listed as belonging on Quality changed; rows
  keyed for Add to MA are not listed.

**Validation**:
- [Automated]: `npm test` passes.

---

### Step 5 — Everything and Summary grids

> **Prompt**: Implement Step 5 of `_work/shipped/ma-reconciliation-issue-tabs/plan.md`. Add two pure
> functions to `scripts/ma-reconcile/sheet.js`. `everythingGrid(tabs)` takes each issue tab's name
> and rows (after the merge, in `ISSUE_TABS` order) and returns the Everything grid: a header with
> Issue first and the full tool column set, then every row of every tab with the tab name as Issue,
> links as `HYPERLINK` formulas, and Done and Note as formulas that look the row's Key (as a quoted
> literal, quotes doubled) up on its tab, finding the Key, Done and Note columns there by `MATCH`
> on the tab's row 1, as the plan's "Everything tab" Key Decision describes. `summaryGrid` takes the
> run date, export name, the issues found, each tab's rows and each tab's sheetId, and returns the
> Summary grid with a `HYPERLINK("#gid=…")` per tab, found this run, and open (not ticked, not
> fixed), followed by new, fixed and reopened counts. Write each test first in
> `scripts/ma-reconcile/__tests__/sheet.spec.js` and run `npm test` from PowerShell.

**What to build**: `everythingGrid` and `summaryGrid` in `sheet.js`.

**Test first** (one cycle each):
- Top Gun open on Add to MA, Knives Out ticked on Possibly removed, Dune fixed on Quality changed:
  Everything has three rows with Issue "Add to MA", "Possibly removed", "Quality changed", and Dune's
  Fixed date.
- Top Gun's Done cell is a formula naming the tab `'Add to MA'` and the literal Key
  `"Add to Movies Anywhere|top-gun"`; a Key holding a `"` is doubled. Assert the pieces that make it
  live (tab, Key, header lookup of Done), not the whole formula string.
- Summary: Add to MA with 42 rows, 3 ticked and 1 fixed, shows 38 open and a link to `#gid=<its id>`;
  an empty Awaiting review shows 0.

**Validation**:
- [Automated]: `npm test` passes.

---

### Step 6 — `setup-sheet` builds the tabs and moves the Issues rows

> **Prompt**: Implement Step 6 of `_work/shipped/ma-reconciliation-issue-tabs/plan.md`. Rework `setupSheet`
> in `scripts/ma-reconcile/google.js` so that, idempotently: it creates any missing tab (Summary, the
> six issue tabs from `ISSUE_TABS`, Everything) at its place in that order; on each issue tab writes
> the header if the tab is empty, freezes and bolds it, makes Done checkboxes and hides Key (as it
> does for `Issues` today); gives Everything checkbox validation on Done and a warning-only
> protected range; and, if an `Issues` tab exists, moves its rows with Step 3's function, writes
> each tab, reads each back to confirm every moved Key is there, applies Step 4's visibility to
> each tab, and only then deletes `Issues`. Remove the "To do" filter view code and `fitTodoView`.
> Then do the manual check below with the admin: they copy the master sheet in Drive first.

**What to build**: `setupSheet` in `google.js` reworked around `ISSUE_TABS`; small helpers for
`addSheet` with an index, `deleteSheet`, `addProtectedRange` (warningOnly) and hiding row ranges
(`updateDimensionProperties` with `hiddenByUser`, as `showRows` does); `index.js`'s `setup-sheet`
prints the moves (rows per tab).

**Test first**:
- The moving logic is tested in Step 3. Define the manual check before running: on the admin's copy
  of the master sheet (point `MA_SHEET_ID` at the copy for the first run), note the `Issues` tab's
  row count per Issue kind and two rows' Done, dates and Note. Before the change, `setup-sheet`
  reports nothing to do (RED: no issue tabs exist).

**Validation**:
- [Manual]: on the copy, `npm run ma:reconcile -- setup-sheet` lists the tabs created and rows moved
  per tab; the counts match what was noted; the two rows kept Done, dates and Note; `Issues` is
  gone; each tab shows only unticked, unfixed rows; Key is hidden; Everything exists. Running it a
  second time changes nothing.
- [Manual]: then point `MA_SHEET_ID` back at the real sheet and run it there; spot-check the same
  way.

---

### Step 7 — `report` writes every tab

> **Prompt**: Implement Step 7 of `_work/shipped/ma-reconciliation-issue-tabs/plan.md`. Rework the `report`
> command in `scripts/ma-reconcile/index.js`: before writing anything, stop with a message if an
> `Issues` tab still exists (run `setup-sheet`), if any issue tab or Everything is missing (name
> them all), or if `misplacedRows` finds a row on the wrong tab (name it). Then, per issue tab in
> `ISSUE_TABS` order: read it, merge that kind's issues, write it, clear what the old grid left
> below, and apply `rowVisibility`. Then clear and write Everything from `everythingGrid`, and write
> Summary from `summaryGrid`. The chat output names each tab with its found and open counts. Remove
> `ISSUE_KINDS`, `fitTodoView` and the `openRowRanges` import. Then run the reconciliation for real
> with the admin (the `ma-reconcile` skill describes the flow) and do the manual checks below.

**What to build**: `report` in `index.js`; any `google.js` helper it needs to read all tabs with
their sheetIds and to hide or show row ranges on a named tab (generalize `showRows`).

**Test first**:
- The merge, visibility, Everything and Summary logic is tested in Steps 2–5. Define the manual
  check first: pick one open row on Add to MA, tick one row on Missing link, and delete nothing.
  Before the change, `report` fails or writes to `Issues` (RED).

**Validation**:
- [Automated]: `npm test` passes.
- [Manual]: after `report`, each issue tab shows only its open rows; Summary's open counts match
  each tab and its links open the tabs; Everything lists every row with its Issue, the ticked
  Missing link row shows ticked there, and typing on Everything warns.
- [Manual]: tick a row on Add to MA, then look at Everything without running: it shows ticked.
- [Manual]: rename the Awaiting review tab and run `report`: it stops naming Awaiting review and
  nothing changes; rename it back.
- [Manual]: color one tab and fill one row, run `report` again: both are kept, and the run asks no
  new review questions.

---

### Step 8 — Apps Script and docs

> **Prompt**: Implement Step 8 of `_work/shipped/ma-reconciliation-issue-tabs/plan.md`. Change
> `scripts/ma-reconcile/sheet-on-edit.gs` to hide a ticked row on any of the six issue tabs (names
> as in `ISSUE_TABS` in `sheet.js`), not just `Issues`; ask the admin to re-paste it (Extensions →
> Apps Script) and tick a row on two different tabs. Then update the docs to the tabs: the "Working
> the sheet" and "What the next run does" sections of `docs/movies-anywhere-reconciliation.md`
> (one tab per kind, each opening on its to-do rows; Everything for history; formatting is kept,
> apply it to whole columns; don't rename tool headers or tabs; Possibly removed's MA link is the
> stored one), the `report` section of `.claude/skills/ma-reconcile/SKILL.md` (tab names in the
> summary, run `setup-sheet` if `report` asks; drop "opens on To do"), and the Master sheet entry in
> `CONTEXT.md`.

**What to build**: `sheet-on-edit.gs`; `docs/movies-anywhere-reconciliation.md`;
`.claude/skills/ma-reconcile/SKILL.md`; `CONTEXT.md`.

**Test first**:
- Manual check defined first: before re-pasting, ticking a row on Missing link doesn't hide it (RED,
  the old script checks for `Issues`).

**Validation**:
- [Manual]: after re-pasting, ticking a row on Add to MA and on Missing link hides each straight
  away; ticking on Summary or Everything hides nothing.
- [Manual]: the runbook, skill and glossary mention no `Issues` tab, To do view or filter view.

---

### Final — Record the durable behavior *(a spell you cast, not an implement-step)*

> **Prompt**: Run `/feature update movies-anywhere-reconciliation`. Fold **only** the user- or
> operator-observable behavior changes from this work into the existing capability doc — do not
> create a new feature doc. That means: one tab per issue kind with its own columns, each opening on
> its to-do rows; the Everything tab with live ticks (and that it is rewritten by each run, so only
> whole-column formatting sticks there); Possibly removed showing the stored link; formatting kept
> on issue tabs; a missing tab or a row on the wrong tab stopping the run; Summary's open count per
> tab. Rework the "To do view" rule and its scenarios to match. Leave the one-time move of the
> `Issues` tab in the shipped spec; it is point-in-time and must not appear as a Rule. Add a
> revision note dated today describing what changed.
>
> **Validation**: The capability doc describes current behavior with no transition-style ("goes
> from… to…") Rules; no new feature doc was added.

---

## File Summary

| Action | File |
|--------|------|
| Modify | `scripts/ma-reconcile/issues.js` |
| Modify | `scripts/ma-reconcile/sheet.js` |
| Modify | `scripts/ma-reconcile/google.js` |
| Modify | `scripts/ma-reconcile/index.js` |
| Modify | `scripts/ma-reconcile/sheet-on-edit.gs` |
| Modify | `scripts/ma-reconcile/__tests__/issues.spec.js` |
| Modify | `scripts/ma-reconcile/__tests__/sheet.spec.js` |
| Modify | `docs/movies-anywhere-reconciliation.md` |
| Modify | `.claude/skills/ma-reconcile/SKILL.md` |
| Modify | `CONTEXT.md` |
| Update | `_features/movies-anywhere-reconciliation.md` (fold observable behavior only; **no new file**) |
