# Spec for ma-reconciliation-issue-tabs

> This spec captures initial requirements and design rationale. For **current system
> behavior**, see the doc named on the **Work type** line below — a new feature doc for a new
> capability, an existing feature doc for a change, or a `docs/` runbook for a fix.

branch: master (per `.agents/config/conventions.md`, work is committed directly to `master`)
design reference (if any): none
builds on: `_work/shipped/movies-anywhere-reconciliation/` (spec, plan, discovery)
task: [Update lionsgate and Paramount MA movies](https://app.notion.com/p/438038572406808a834cc95d3350c663)
(shared with the original reconciliation work. **Don't close it when this ships**: the admin also
uses it for the data work itself. Add the close-out notes and leave its Status alone.)

**Work type**: change-to movies-anywhere-reconciliation
**Feature doc**: movies-anywhere-reconciliation

<!--
  The reconciliation already finds every issue kind and keeps the master sheet; this changes only
  how the sheet lays the issues out. Matching, the issue rules and the run's merge rules (new,
  still found, fixed, reopened) are unchanged, so the behavior folds into the existing doc's
  sheet rule rather than earning a doc of its own.
-->

## Summary

The master sheet holds every issue on one `Issues` tab, told apart by its Issue column. The kinds
are different jobs done at different times: adding a Movies Anywhere watch option to a movie that
gained it, pasting in a missing link, checking whether a movie really left Movies Anywhere, adding a
movie that was bought but never entered. Mixed together they get in each other's way, and the first
run's long "Possibly removed" and "Missing link" lists (mostly legacy data) bury the handful of
"Add to Movies Anywhere" rows the admin cares about most.

This change gives **each issue kind its own tab** in the master sheet. The admin clicks the tab for
the job at hand and sees only that kind's rows still to do, with only the columns that job needs.
The Summary tab shows how many rows are open on each tab and links to it. An **Everything** tab
lists every row from every kind in one place, for looking back over the history.

Filter views on the single tab were considered and set aside: a filter view has to be picked from
the Data menu every time, the sheet would need one per kind, and every kind would still show every
column, most of them blank. The admin chose tabs on 2026-12-21.

## Functional Requirements

- **One tab per issue kind**, in this order after Summary, each named for its kind:
  - **Add to MA** (Add to Movies Anywhere)
  - **Quality changed**
  - **Missing link**
  - **Possibly removed**
  - **Not in collection** (Not in the collection)
  - **Awaiting review**
  - **Everything**, last (see below)
- Every tab exists from setup on, even while its kind has no rows, so the sheet's layout never
  shifts between runs. Tab names stay fixed; counts live on the Summary tab, not in the names.
- **A row lives on its kind's tab for good.** A row stands for one issue kind on one movie (or one
  export entry), so it never moves between tabs. A movie with two issues (say, Quality changed and
  Missing link) has one row on each tab, as today it has two rows on one tab.
- **Columns per tab.** Each tab keeps only the columns that kind can fill. The Issue column goes,
  since the tab names the kind. Every tab keeps Done, Title, Year, First found, Last found, Fixed
  and Note.
  - **Add to MA:** MA quality, MA link, MA ID, Detail page, Edit.
  - **Quality changed:** Collection quality, MA quality, MA link, MA ID, Detail page, Edit.
  - **Missing link:** MA quality, MA link, MA ID, Detail page, Edit.
  - **Possibly removed:** Collection quality, Stored entry, MA link, Detail page, Edit. There is no
    export entry for these, so MA link is the collection's own stored Movies Anywhere link, when it
    has one, so the admin can check the title on Movies Anywhere in one click. A quality-only entry
    has none, and the cell is blank.
  - **Not in collection:** MA quality, MA link, MA ID, and an **Add** link to `/admin/add` (today
    this sits in the Edit column).
  - **Awaiting review:** MA quality, MA link, MA ID.
- **Each issue tab opens on its to-do rows.** Opening a tab shows only rows not ticked and not
  marked fixed, without choosing a view from a menu. Ticking a row hides it straight away, as today.
  The rest of the tab's rows stay in it as that kind's history.
- **The Everything tab** shows every row from every issue tab, ticked, fixed and to do alike, with an
  Issue column naming its kind and the full column set. It reflects the issue tabs as they stand: a
  row ticked on its issue tab shows ticked here without waiting for a run. It is for reading, not
  working: the admin ticks rows and writes Notes on the issue tabs, and the tool never treats
  anything typed on Everything as a change to a row. It can be sorted and filtered like any tab.
- **Runs update every issue tab** by the existing rules, now within each tab: a new issue adds a row
  to its kind's tab, an issue still found keeps its row and gets its values refreshed, an issue no
  longer found is marked fixed, and a ticked issue still found is reopened (unticked, marked "still
  found", and shown again). The tool still never deletes a row and never changes anything the admin
  typed outside its own columns, on any tab.
- **The admin's arrangement stands on each tab.** Once a tab has its header, the admin can reorder,
  resize, sort or filter it, or add columns of their own, and runs keep all of it, as on the
  `Issues` tab today.
- **The admin's formatting is kept.** Tab colors, fonts, fills, column widths, banding and
  conditional formatting the admin adds to any tab survive every run. The tool writes cell values,
  adds new rows at the bottom of a tab, and never moves an existing row. Formatting meant to reach
  rows a later run adds should be applied to whole columns.
- **Summary tab:** alongside the run's existing counts, one line per issue tab with its number of
  open rows (to do) and a link that opens that tab.
- **Moving the existing sheet.** The master sheet already holds rows on the `Issues` tab. The first
  run (or setup) after this change moves each row to its kind's tab, keeping its Done tick, its
  dates, its Note and any column the admin added. No row is lost or duplicated. The `Issues` tab is
  then removed, so each row has one home. Cell formatting on the old tab is not carried over: the
  admin formats the new tabs after the move.
- The run's chat summary is unchanged in substance: each kind's found and open counts, new rows,
  rows marked fixed and rows reopened. It now names the tab for each kind.
- Matching, review, remembered decisions, which issues are found, and the rule that the
  reconciliation never changes the collection are all unchanged.

## Possible Edge Cases

- **An empty kind.** The Awaiting review tab is usually empty. It shows just its header, and Summary
  shows 0 open.
- **An issue tab the admin renamed or deleted.** The run stops with a plain message naming the
  missing tab and changes no tab, rather than writing the kind's rows elsewhere or losing its
  history. This holds even when the kind has nothing to write this run, since the tab's history is
  gone either way and the admin should know. `setup-sheet` recreates a missing tab, empty, when the
  admin asks.
- **The Everything tab deleted or renamed.** It holds no history of its own, so `setup-sheet`
  rebuilds it; a run stops and says so, like any missing tab.
- **A tool column header the admin renamed** (say, Done to Complete). The tool reads columns by
  header name, so it would no longer find its own column. Setup and runs stop with a message naming
  the missing column, as setup does today.
- **A row the admin moved to the wrong tab** by cut and paste. Rows are matched by their hidden Key,
  which names the kind. A row on the wrong tab should not be treated as a new issue on its right
  tab and left behind as a stale duplicate.
- **The admin's own columns on the old `Issues` tab** (beyond Note) must come along on the move, onto
  every tab that receives rows carrying them.
- **Rows hidden on the old tab** (ticked, hidden by the on-edit script) stay hidden on their new tab,
  and fixed rows stay out of the to-do rows.
- **Not in collection rows** keep their link to the add page after the move, now under Add.
- **A large first batch** (hundreds of Possibly removed rows) stays on its own tab and doesn't crowd
  the others.

## Acceptance Criteria

- The master sheet has a Summary tab, one tab per issue kind and an Everything tab, in the order
  listed above, and every one exists even when its kind has no rows.
- Each issue row is on its kind's tab and no other issue tab, and each issue tab shows only the
  columns listed for its kind.
- Opening any issue tab shows only its rows not ticked and not fixed, without picking a view; ticking
  a row hides it straight away.
- The Everything tab shows every row from every issue tab, with its kind, as the issue tabs stand.
- Possibly removed rows link to the collection's stored Movies Anywhere link, when there is one.
- A run adds, refreshes, marks fixed and reopens rows on each issue tab by the same rules as before,
  and never deletes a row.
- Formatting the admin adds to any tab, including tab colors, survives every run.
- The Summary tab shows each issue tab's open count and links to it.
- After the change, every row that was on the `Issues` tab is on its kind's tab with its Done tick,
  dates, Note and admin-added columns intact, none is lost or duplicated, and the `Issues` tab is
  gone.
- A missing issue tab stops the run with a message naming it, and no tab is changed.
- Which issues the reconciliation finds is unchanged.

## Scenarios (Draft)

Draft BDD scenarios derived from the acceptance criteria using Example Mapping. Each Rule maps
to an acceptance criterion; scenarios use concrete examples. These get verified and refined
after implementation — the feature doc holds the verified version.

### Rule: Each issue kind has its own tab, holding only its rows

```scenario
Scenario: Issues land on their own kinds' tabs
  Given the export lists "Top Gun: Maverick" (2022), which the collection has without a Movies Anywhere watch option
  And "Knives Out" (2019) has a Movies Anywhere watch option and no export row matches it
  When the admin runs the reconciliation
  Then "Top Gun: Maverick (2022)" is on the Add to MA tab
  And "Knives Out (2019)" is on the Possibly removed tab
  And neither appears on any other issue tab
```

```scenario
Scenario: A movie with two issues has a row on each tab
  Given "Dune" (2021) has a Movies Anywhere watch option in HD with no link
  And the export lists "Dune" (2021) in 4K at moviesanywhere.com/movie/dune
  When the admin runs the reconciliation
  Then "Dune (2021)" is on the Quality changed tab, HD in the collection and 4K on Movies Anywhere
  And "Dune (2021)" is on the Missing link tab, offering moviesanywhere.com/movie/dune
```

```scenario
Scenario: A kind with no issues still has its tab
  Given every uncertain match has been answered
  When the admin runs the reconciliation
  Then the Awaiting review tab is there with only its header
  And the Summary tab shows 0 open for Awaiting review
```

### Rule: Each tab shows only the columns its kind needs

```scenario
Scenario: The Add to MA tab has no collection quality
  Given "Top Gun: Maverick (2022)" is on the Add to MA tab
  When the admin opens the Add to MA tab
  Then its columns include MA quality, MA link and Edit
  And it has no Issue, Collection quality or Stored entry column
```

```scenario
Scenario: A Not in collection row links to the add page
  Given "Paw Patrol: The Movie (2021)" is on the Not in collection tab
  When the admin opens the Not in collection tab
  Then the row's Add link goes to /admin/add
  And the tab has no Detail page or Edit column
```

```scenario
Scenario: A possibly removed movie links to its stored Movies Anywhere page
  Given "Knives Out" (2019) has the Movies Anywhere link moviesanywhere.com/movie/knives-out
  And no export row matches it
  When the admin runs the reconciliation
  Then "Knives Out (2019)" is on the Possibly removed tab, linking to moviesanywhere.com/movie/knives-out
  And "Mission: Impossible – Fallout (2018)", stored with a quality and no link, has a blank MA link
```

### Rule: Each issue tab opens on its to-do rows

```scenario
Scenario: Opening a tab shows only what's left to do
  Given the Add to MA tab holds "Top Gun: Maverick (2022)" not ticked
  And "Gladiator II (2024)", ticked on February 3
  And "Sinners (2025)", marked fixed on March 1
  When the admin opens the Add to MA tab
  Then only "Top Gun: Maverick (2022)" is shown
  And "Gladiator II (2024)" and "Sinners (2025)" are still in the tab
```

```scenario
Scenario: Ticking a row on any tab hides it
  Given "Inception (2010)" is shown on the Missing link tab
  When the admin pastes its link into the movie and ticks the row done
  Then the row is hidden straight away
  And it stays on the Missing link tab, ticked
```

### Rule: The Everything tab shows every row of every kind

```scenario
Scenario: Everything holds to-do, ticked and fixed rows together
  Given "Top Gun: Maverick (2022)" is on the Add to MA tab, not ticked
  And "Knives Out (2019)" is on the Possibly removed tab, ticked
  And "Dune (2021)" is on the Quality changed tab, marked fixed on March 1
  When the admin opens the Everything tab
  Then all three rows are shown, each with its Issue
```

```scenario
Scenario: A tick shows on Everything without a run
  Given "Inception (2010)" is on the Missing link tab and on the Everything tab, not ticked
  When the admin ticks it done on the Missing link tab
  Then the Everything tab shows it ticked
```

### Rule: Runs update every issue tab by the existing rules

```scenario
Scenario: A ticked issue still found reopens on its own tab
  Given the admin ticked "Knives Out (2019)" on the Possibly removed tab on January 20
  But its Movies Anywhere watch option is still in the collection
  When the admin runs the reconciliation on March 1 and Knives Out is still not in the export
  Then the row is unticked, marked "still found", and shown again on the Possibly removed tab
  And no row for it appears on any other issue tab
```

```scenario
Scenario: A new issue joins its tab without disturbing the admin's sort
  Given the admin sorted the Add to MA tab by Title
  And the March 1 export adds "Gladiator II" (2024), which the collection has without Movies Anywhere
  When the admin runs the reconciliation on March 1
  Then a row for "Gladiator II (2024)" is added to the Add to MA tab, not ticked
  And every earlier row on the tab keeps its Done tick, dates and Note
```

### Rule: The admin's formatting survives every run

```scenario
Scenario: Tab colors and a highlighted row are kept
  Given the admin colored the Add to MA tab green
  And filled the "Top Gun: Maverick (2022)" row yellow
  When the admin runs the reconciliation on March 1 and it adds "Gladiator II (2024)" to the tab
  Then the Add to MA tab is still green
  And the "Top Gun: Maverick (2022)" row is still yellow
  And "Gladiator II (2024)" is added below the existing rows
```

### Rule: The Summary tab shows each tab's open count

```scenario
Scenario: Summary counts open rows per tab
  Given the Add to MA tab has 42 rows, 3 of them ticked and 1 marked fixed
  When the admin runs the reconciliation
  Then the Summary tab shows 38 open for Add to MA
  And that line links to the Add to MA tab
```

### Rule: The existing sheet's rows move to their tabs intact

```scenario
Scenario: Rows on the old Issues tab move to their kinds' tabs
  Given the Issues tab holds "Top Gun: Maverick (2022)" as "Add to Movies Anywhere", not ticked, first found January 12
  And "Knives Out (2019)" as "Possibly removed", ticked, with the Note "check with Paramount"
  When the admin runs the reconciliation after this change
  Then "Top Gun: Maverick (2022)" is on the Add to MA tab, not ticked, first found January 12
  And "Knives Out (2019)" is on the Possibly removed tab, ticked, with its Note
  And neither row appears twice on the issue tabs
  And the Issues tab is gone
```

```scenario
Scenario: A column the admin added comes along
  Given the admin added a "Checked on" column to the Issues tab
  And "Knives Out (2019)" has "Jan 20" under it
  When the rows move to their kinds' tabs
  Then the Possibly removed tab has a "Checked on" column with "Jan 20" for "Knives Out (2019)"
```

### Rule: A missing tab stops the run instead of losing rows

```scenario
Scenario: A deleted tab stops the run
  Given the admin deleted the Quality changed tab
  When the admin runs the reconciliation
  Then it stops with a message naming the Quality changed tab
  And no other tab is changed
```

## Open Questions

None open. Settled with the admin on 2026-12-21:

- **One tab per issue kind**, chosen over filter views on a single tab.
- **The old `Issues` tab is removed** once every row has moved to its kind's tab.
- **A deleted or renamed issue tab stops the run**, naming the tab, rather than being recreated.
- **Possibly removed rows show the collection's stored Movies Anywhere link**, when there is one.
- **History lives on an Everything tab**, one tab listing every row of every kind, rather than an
  Everything view per tab. How it stays in step with the issue tabs (a formula, or the run writing
  it) is for the plan; the behavior required is that a tick shows there without a run.
- **No tab colors from the tool.** The admin may format the sheet by hand, tab colors included, and
  runs keep it.
- **The Notion task** is the original reconciliation task, kept open after this ships.

## Testing Guidelines

Meaningful tests for the cases below, without going too heavy:

- Splitting a run's issues into tabs: one issue of each kind lands on its own tab and nowhere else;
  a movie with two kinds gets a row on each.
- Each tab's columns: the column list per kind, with no Issue column, and the add-page link under
  Add on Not in collection.
- Possibly removed rows carry the stored link, and a quality-only movie's is blank.
- Merging within a tab keeps the existing rules: new, still found, fixed, reopened, never deleted,
  admin columns and Note kept; new rows go below existing ones and existing rows keep their places.
- Moving the old `Issues` tab: rows split by kind with Done, dates, Note and admin columns intact,
  none lost or duplicated, and running the move a second time changes nothing.
- The Everything tab: every row from every issue tab, each with its kind.
- Summary's open count per tab excludes ticked and fixed rows.
- A missing tab stops the run with a message naming it.
- Hiding on tick on every tab, the Everything tab picking up a tick, and formatting surviving a run
  happen inside Google Sheets and are checked by hand.
