# Feature: Movies Anywhere Reconciliation

The admin runs a reconciliation report from their own computer that compares an export of the
household's Movies Anywhere account against the collection. The report is one ongoing Google Sheet,
updated by every run, with one row per issue to fix and one tab per kind of issue: Add to MA, Quality
changed, Missing link, Possibly removed, Not in collection and Awaiting review. Each tab shows only
the columns its job needs and opens on the rows still to do; a row has a box to tick once it's fixed,
and ticked and fixed rows stay on the tab, hidden, as history. An Everything tab lists every row of
every kind, and the Summary tab shows each tab's open count with a link to it. Match decisions are
remembered, so each uncertain match is reviewed once and the report always shows what is still left
to fix. Claude Code runs it with the `ma-reconcile` skill; the admin's one-time setup is in
`docs/movies-anywhere-reconciliation.md`.

**Source**: `_work/shipped/movies-anywhere-reconciliation/spec.md`,
`_work/shipped/ma-reconciliation-issue-tabs/spec.md`
**Last verified**: 2026-12-21

---

## Increments

- [x] 2026-12-21 — One tab per issue kind in the master sheet (`_work/shipped/ma-reconciliation-issue-tabs/spec.md`)
- [x] 2026-12-21 — Movies Anywhere reconciliation report (`_work/shipped/movies-anywhere-reconciliation/spec.md`)
- [ ] Admin upload page on the site (no spec yet)
- [ ] Reconcile other services: Fandango at Home, Apple TV, YouTube (no spec yet)

---

## Behaviors

### Rule: Owned movies on Movies Anywhere without a Movies Anywhere watch option are listed to add

```scenario
Scenario: A newly ported Paramount title is listed to add
  Given "Top Gun: Maverick" (2022) is in the collection with watch options on Apple TV and YouTube only
  And the Movies Anywhere export lists "Top Gun: Maverick" (2022)
  When the admin runs the reconciliation
  Then "Top Gun: Maverick (2022)" is on the Add to MA tab
  And it links to /admin/edit/top-gun-maverick-2022
```

```scenario
Scenario: A movie already on Movies Anywhere is not listed to add
  Given "Barbie" (2023) is in the collection with a Movies Anywhere watch option in 4K with a link
  And the Movies Anywhere export lists "Barbie" (2023) in 4K
  When the admin runs the reconciliation
  Then "Barbie (2023)" is not in the report
```

### Rule: Owned movies with a Movies Anywhere watch option missing from the export are listed as possibly removed

```scenario
Scenario: A title that left Movies Anywhere is listed as possibly removed
  Given "Knives Out" (2019) has a Movies Anywhere watch option linking to moviesanywhere.com/movie/knives-out
  And no row in the Movies Anywhere export matches "Knives Out" (2019)
  When the admin runs the reconciliation
  Then "Knives Out (2019)" is on the Possibly removed tab
  And its MA link is the stored moviesanywhere.com/movie/knives-out, so the admin can check it in one click
```

```scenario
Scenario: A quality-only legacy entry still counts as on Movies Anywhere
  Given "Mission: Impossible – Fallout" (2018) has a Movies Anywhere watch option with a quality and no link
  And no row in the Movies Anywhere export matches it
  When the admin runs the reconciliation
  Then "Mission: Impossible – Fallout (2018)" is listed as "Possibly removed"
  And its stored entry reads "quality only", while "Knives Out (2019)" reads "link"
  And its MA link is blank
```

### Rule: Movies on both with a different quality or a missing link are listed

```scenario
Scenario: A missing Movies Anywhere link is offered from the export
  Given "Inception" (2010) has a Movies Anywhere watch option in 4K with no link
  And the export lists "Inception" (2010) in 4K at moviesanywhere.com/movie/inception
  When the admin runs the reconciliation
  Then "Inception (2010)" is listed as "Missing link"
  And the report offers moviesanywhere.com/movie/inception
```

```scenario
Scenario: A quality difference is flagged
  Given "Dune" (2021) has a Movies Anywhere watch option in HD
  And the export lists "Dune" (2021) in 4K
  When the admin runs the reconciliation
  Then "Dune (2021)" is listed as "Quality changed", HD in the collection and 4K on Movies Anywhere
```

### Rule: A movie with several editions is on Movies Anywhere while any edition is

```scenario
Scenario: Two editions match one movie
  Given "Step Brothers" (2008) is in the collection once, with a Movies Anywhere watch option in 4K
  And the export lists "Step Brothers" in 4K and "Step Brothers (Unrated)" in HD
  When the admin runs the reconciliation
  Then both export rows are matched to "Step Brothers" (2008)
  And "Step Brothers (2008)" is not in the report
```

```scenario
Scenario: One edition leaving does not make the movie possibly removed
  Given both "Step Brothers" export rows are remembered as matching "Step Brothers" (2008)
  And a newer export lists only "Step Brothers (Unrated)" in HD
  When the admin runs the reconciliation on the newer export
  Then "Step Brothers (2008)" is not listed as "Possibly removed"
  And it is listed as "Quality changed", 4K in the collection and HD on Movies Anywhere
```

### Rule: Each issue kind has its own tab, holding only its rows and the columns its job needs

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
Scenario: The Add to MA tab has only its own columns
  Given "Top Gun: Maverick (2022)" is on the Add to MA tab
  When the admin opens the Add to MA tab
  Then its columns are Done, Title, Year, MA quality, MA link, MA ID, Detail page, Edit,
    First found, Last found, Fixed and Note
  And it has no Issue, Collection quality or Stored entry column
```

```scenario
Scenario: A Not in collection row links to the add page under Add
  Given "Paw Patrol: The Movie (2021)" is on the Not in collection tab
  When the admin opens the Not in collection tab
  Then the row's Add link goes to /admin/add
  And the tab has no Detail page or Edit column
```

```scenario
Scenario: A kind with no issues still has its tab
  Given every uncertain match has been answered
  When the admin runs the reconciliation
  Then the Awaiting review tab is there with only its header
  And the Summary tab shows 0 open for Awaiting review
```

### Rule: Each issue tab opens on its to-do rows, and keeps the rest as history

```scenario
Scenario: Opening a tab shows only what's left to do
  Given the Add to MA tab holds "Top Gun: Maverick (2022)" not ticked
  And "Gladiator II (2024)", ticked on February 3
  And "Sinners (2025)", marked fixed on March 1
  When the admin runs the reconciliation and opens the Add to MA tab
  Then only "Top Gun: Maverick (2022)" is shown
  And "Gladiator II (2024)" and "Sinners (2025)" are still in the tab, hidden
```

```scenario
Scenario: Ticking a row on any issue tab hides it
  Given "Inception (2010)" is shown on the Missing link tab
  When the admin pastes its link into the movie and ticks the row done
  Then the row is hidden straight away
  And it stays on the Missing link tab, ticked
```

```scenario
Scenario: Editing Everything hides nothing and warns
  Given the admin is on the Everything tab
  When the admin types in a cell
  Then no row is hidden
  And the sheet warns that changes belong on the issue tabs
```

### Rule: Runs update every issue tab, and never delete or move a row

```scenario
Scenario: An unfixed issue stays to do
  Given the January 12 run added "Top Gun: Maverick (2022)" to the Add to MA tab
  And the admin has neither ticked it nor added a Movies Anywhere watch option
  When the admin runs the reconciliation on March 1 with a newer export
  Then the same row is still to do on the Add to MA tab, with March 1 as its last found date
  And no second row is added for it
```

```scenario
Scenario: A fixed issue the admin didn't tick is marked fixed by the next run
  Given the January 12 run added "Dune (2021)" to the Quality changed tab
  And the admin updated the quality to 4K but didn't tick the row
  When the admin runs the reconciliation on March 1
  Then the row is marked fixed on March 1 and hidden
  And it is still on the Quality changed tab
```

```scenario
Scenario: A ticked issue the run still finds is reopened on its own tab
  Given the admin ticked "Knives Out (2019)" on the Possibly removed tab on January 20
  But its Movies Anywhere watch option is still in the collection
  When the admin runs the reconciliation on March 1 and Knives Out is still not in the export
  Then the row is unticked, marked "still found", and shown again on the Possibly removed tab
  And no row for it appears on any other issue tab
```

```scenario
Scenario: A new issue joins its tab below the existing rows
  Given the Add to MA tab holds rows from the January 12 run, one with "checked" in a column the admin added
  And the March 1 export adds "Gladiator II" (2024), which the collection has without Movies Anywhere
  When the admin runs the reconciliation on March 1
  Then a row for "Gladiator II (2024)" is added below the existing rows, not ticked
  And every earlier row keeps its place, its Done tick, dates, Note and the admin's "checked"
```

```scenario
Scenario: The admin's formatting is kept on an issue tab
  Given the admin colored the Add to MA tab green
  And filled the "Top Gun: Maverick (2022)" row yellow
  When the admin runs the reconciliation on March 1 and it adds "Gladiator II (2024)" to the tab
  Then the Add to MA tab is still green
  And the "Top Gun: Maverick (2022)" row is still yellow
```

### Rule: The Everything tab shows every row of every kind, as the issue tabs stand

```scenario
Scenario: Everything holds to-do, ticked and fixed rows together
  Given "Top Gun: Maverick (2022)" is on the Add to MA tab, not ticked
  And "Knives Out (2019)" is on the Possibly removed tab, ticked
  And "Dune (2021)" is on the Quality changed tab, marked fixed on March 1
  When the admin runs the reconciliation and opens the Everything tab
  Then all three rows are shown, with Issue "Add to MA", "Possibly removed" and "Quality changed"
```

```scenario
Scenario: A tick shows on Everything without a run
  Given "Inception (2010)" is on the Missing link tab and on the Everything tab, not ticked
  When the admin ticks it done on the Missing link tab
  Then the Everything tab shows it ticked
```

```scenario
Scenario: Everything is rewritten by each run
  Given the admin sorted the Everything tab by Title and filled one of its rows yellow
  When the admin runs the reconciliation
  Then the Everything tab lists the rows in tab order again
  And the yellow fill is gone, while formatting applied to a whole column is kept
```

### Rule: The Summary tab shows each tab's open count and links to it

```scenario
Scenario: Summary counts open rows per tab
  Given the Add to MA tab has 42 rows, 3 of them ticked and 1 marked fixed
  When the admin runs the reconciliation
  Then the Summary tab shows 38 open for Add to MA
  And that line links to the Add to MA tab
```

### Rule: Confident matches are remembered automatically; only uncertain ones reach review

```scenario
Scenario: A stored Movies Anywhere link matches without review
  Given "Inception" (2010) has the Movies Anywhere link moviesanywhere.com/movie/inception
  And the export lists that link
  When the admin runs the reconciliation
  Then the export row is matched to "Inception" (2010) without a review question
  And the match is remembered
```

```scenario
Scenario: A TMDB match is remembered without review
  Given "Sinners" (2025) is in the collection with no Movies Anywhere link
  And the export lists "Sinners" (2025)
  And TMDB finds the same movie for that title and year
  When the admin runs the reconciliation
  Then the export row is matched to "Sinners" (2025) without a review question
```

```scenario
Scenario: A title that fits two movies goes to review
  Given Disney's "Pinocchio" (2022, 105 minutes) and del Toro's "Pinocchio" (2022, 114 minutes) are both in the collection
  And the export lists "Pinocchio" (2022, 110 minutes)
  And TMDB can't settle which movie it is
  When the admin runs the reconciliation
  Then the admin is asked about it with both candidates, their years and runtimes
  And a suggested answer
```

```scenario
Scenario: The same title decades apart is not a candidate
  Given "101 Dalmatians" (1996, 103 minutes) is in the collection without a TMDB id
  And the export lists "101 Dalmatians" (1961, 79 minutes) and "101 Dalmatians" (1996, 103 minutes)
  When the admin runs the reconciliation
  Then the 1996 row is matched to "101 Dalmatians" (1996) without a review question
  And the 1961 row is listed as "Not in the collection"
```

```scenario
Scenario: An unanswered question is listed as awaiting review
  Given the export row "Halloween" (2018) is waiting for the admin's answer
  When the report is written
  Then "Halloween (2018)" is listed as "Awaiting review"
```

### Rule: Movies in the account but not in the collection are listed until added or ignored

```scenario
Scenario: A movie bought but not yet added is listed
  Given no movie in the collection resembles "Paw Patrol: The Movie" (2021)
  And the export lists "Paw Patrol: The Movie" (2021) in HD
  When the admin runs the reconciliation
  Then no review question is asked about it
  And "Paw Patrol: The Movie (2021)" is listed as "Not in the collection", with HD as its Movies Anywhere quality
  And it links to /admin/add
```

```scenario
Scenario: A movie added after being listed is matched on the next run
  Given the January 12 run listed "Paw Patrol: The Movie (2021)" as "Not in the collection"
  And on February 3 the admin adds "Paw Patrol: The Movie" (2021) with a Movies Anywhere watch option
  When the admin runs the reconciliation on March 1
  Then the export row is matched to "Paw Patrol: The Movie" (2021)
  And it is listed as neither "Not in the collection" nor "Possibly removed"
```

```scenario
Scenario: A movie kept out of the collection on purpose stops appearing
  Given the export lists "Pets United" (2020), which the admin doesn't want in the collection
  And the admin marks it ignore
  When the admin runs the reconciliation again
  Then "Pets United (2020)" is not listed as "Not in the collection"
```

### Rule: Every decision is remembered, so each question is asked once

```scenario
Scenario: A reviewed answer is reused on the next run
  Given the admin answered "ignore" for the export row "101 Dalmatians" (1961)
  When the admin runs the reconciliation again with the same or a newer export
  Then no review question is asked about "101 Dalmatians" (1961)
```

```scenario
Scenario: A skipped question comes back
  Given the admin skipped the review question for "Halloween" (2018)
  When the admin runs the reconciliation again
  Then the admin is asked about "Halloween" (2018) again
```

```scenario
Scenario: A second run on the same export asks nothing new
  Given the admin has run the reconciliation on the December 19 export and answered every question
  When the admin runs it again on the same export
  Then the report is the same
  And no review questions are asked
```

### Rule: A remembered decision can be seen and undone

```scenario
Scenario: A wrong match is undone
  Given the export row "Halloween" (1978) is remembered as matching "Halloween" (2018)
  When the admin asks Claude Code to remove that match and runs the reconciliation again
  Then the export row "Halloween" (1978) is matched afresh
```

### Rule: The reconciliation never changes the collection

```scenario
Scenario: Running the report changes no movie
  Given "Top Gun: Maverick" (2022) has watch options on Apple TV and YouTube
  When the admin runs the reconciliation and it lists the movie as "Add to Movies Anywhere"
  Then "Top Gun: Maverick" (2022) still has watch options on Apple TV and YouTube only
```

---

## Edge Cases

### Rule: A bad export stops the run instead of producing a misleading report

```scenario
Scenario: An empty export is refused
  Given the admin points the reconciliation at an export file with no title rows
  When the admin runs the reconciliation
  Then it stops with a message that the export has no titles
  And no movie is listed as possibly removed
```

```scenario
Scenario: An export without a Content ID column is refused
  Given the export has columns for title, runtime, year, quality and link, but none for Content ID
  When the admin runs the reconciliation
  Then it stops with a message naming the missing Content ID column
```

```scenario
Scenario: A row with no Content ID is refused
  Given the export's "Paper Moon" (1973) row has a blank Content ID
  When the admin runs the reconciliation
  Then it stops with a message naming "Paper Moon"
```

```scenario
Scenario: A Content ID listed twice is refused
  Given the export lists "Paper Moon" and "Night Train" under the same Content ID
  When the admin runs the reconciliation
  Then it stops with a message naming that Content ID
```

### Rule: A missing tab or a misplaced row stops the report before it writes anything

```scenario
Scenario: A renamed tab stops the run
  Given the admin renamed the Quality changed tab to "Quality"
  When the admin runs the report
  Then it stops with a message naming the Quality changed tab
  And no tab is changed, Summary's last run included
```

```scenario
Scenario: The sheet setup recreates a missing tab empty
  Given the admin deleted the Everything tab
  When the admin runs the sheet setup
  Then an empty Everything tab is added after the issue tabs
  And the order the admin gave the other tabs is left alone
```

```scenario
Scenario: A row pasted onto the wrong tab stops the run
  Given the admin cut "Dune (2021)" from the Quality changed tab and pasted it onto the Add to MA tab
  When the admin runs the report
  Then it stops with a message naming "Dune", the Add to MA tab and the Quality changed tab it belongs on
  And no tab is changed
```

### Rule: A TMDB problem never turns into a silent wrong answer

```scenario
Scenario: A refused TMDB token stops the run
  Given TMDB refuses the tool's token
  When the admin runs the reconciliation on an export with "Paper Moon" and "Night Train"
  Then it stops at the first lookup with a message that TMDB refused the token
  And it does not look up "Night Train"
```

```scenario
Scenario: A failed lookup sends that entry to review
  Given TMDB fails to answer for "Paw Patrol: The Movie" (2021) but answers for "Sinners" (2025)
  When the admin runs the reconciliation
  Then "Paw Patrol: The Movie" (2021) goes to review instead of being listed as not in the collection
  And "Sinners" (2025) is still matched by TMDB
```

### Rule: Years one apart are trusted, two apart are asked

```scenario
Scenario: A close title one year apart matches
  Given "Mission: Impossible – Fallout" (2018, 147 minutes) is in the collection
  And the export lists "Mission: Impossible - Fallout" (2019, 150 minutes)
  When the admin runs the reconciliation
  Then the export row is matched to it without a review question
```

```scenario
Scenario: The same title two years apart goes to review
  Given "Mission: Impossible – Fallout" (2018) is in the collection
  And the export lists "Mission: Impossible – Fallout" (2020)
  When the admin runs the reconciliation
  Then the admin is asked about it, with the 2018 movie as the candidate
```

```scenario
Scenario: A title match with no runtime goes to review
  Given "Mission: Impossible – Fallout" (2018) is in the collection
  And the export lists it for 2018 with no runtime
  When the admin runs the reconciliation
  Then the admin is asked about it
```

### Rule: A Movies Anywhere link still matches with extra characters on the end

```scenario
Scenario: A link with a trailing slash or tracking code matches
  Given "Paper Moon" (1973) has the Movies Anywhere link moviesanywhere.com/movie/paper-moon-1973
  And the export lists moviesanywhere.com/movie/paper-moon-1973/
  When the admin runs the reconciliation
  Then the export row is matched to "Paper Moon" (1973) by its link
```

---

## Test Coverage

| Scenario | Test File | Status |
|----------|-----------|--------|
| A newly ported Paramount title is listed to add | `scripts/ma-reconcile/__tests__/issues.spec.js:L36`, `scripts/ma-reconcile/__tests__/sheet.spec.js:L96` | Covered |
| A movie already on Movies Anywhere is not listed to add | `scripts/ma-reconcile/__tests__/issues.spec.js:L69` | Covered |
| A title that left Movies Anywhere is listed as possibly removed | `scripts/ma-reconcile/__tests__/issues.spec.js:L77`, `scripts/ma-reconcile/__tests__/sheet.spec.js:L136` | Covered |
| A quality-only legacy entry still counts as on Movies Anywhere | `scripts/ma-reconcile/__tests__/issues.spec.js:L77` | Covered |
| A missing Movies Anywhere link is offered from the export | `scripts/ma-reconcile/__tests__/issues.spec.js:L163` | Covered |
| A quality difference is flagged | `scripts/ma-reconcile/__tests__/issues.spec.js:L127` | Covered |
| Two editions match one movie | `scripts/ma-reconcile/__tests__/match.spec.js:L82`, `scripts/ma-reconcile/__tests__/issues.spec.js:L224` | Covered |
| One edition leaving does not make the movie possibly removed | `scripts/ma-reconcile/__tests__/issues.spec.js:L230` | Covered |
| Issues land on their own kinds' tabs | `scripts/ma-reconcile/__tests__/sheet.spec.js:L154` | Covered |
| The Add to MA tab has only its own columns | `scripts/ma-reconcile/__tests__/sheet.spec.js:L96` | Covered |
| A Not in collection row links to the add page under Add | `scripts/ma-reconcile/__tests__/sheet.spec.js:L117` | Covered |
| A kind with no issues still has its tab | `scripts/ma-reconcile/__tests__/sheet.spec.js:L637`, `scripts/ma-reconcile/__tests__/sheet.spec.js:L660` | Covered |
| Opening a tab shows only what's left to do | `scripts/ma-reconcile/__tests__/sheet.spec.js:L379` | Covered |
| Ticking a row on any issue tab hides it | — | Ruled out — the hiding is an Apps Script inside Google Sheets (`sheet-on-edit.gs`), checked by hand (spec, Testing Guidelines) |
| Editing Everything hides nothing and warns | — | Not covered |
| An unfixed issue stays to do | `scripts/ma-reconcile/__tests__/sheet.spec.js:L161` | Covered |
| A fixed issue the admin didn't tick is marked fixed by the next run | `scripts/ma-reconcile/__tests__/sheet.spec.js:L179`, `scripts/ma-reconcile/__tests__/sheet.spec.js:L379` | Covered |
| A ticked issue the run still finds is reopened on its own tab | `scripts/ma-reconcile/__tests__/sheet.spec.js:L193`, `scripts/ma-reconcile/__tests__/sheet.spec.js:L394` | Covered |
| A new issue joins its tab below the existing rows | `scripts/ma-reconcile/__tests__/sheet.spec.js:L235` | Covered |
| The admin's formatting is kept on an issue tab | — | Ruled out — formatting surviving a run happens inside Google Sheets, checked by hand (spec, Testing Guidelines) |
| Everything holds to-do, ticked and fixed rows together | `scripts/ma-reconcile/__tests__/sheet.spec.js:L561` | Covered |
| A tick shows on Everything without a run | — | Ruled out — the tick showing happens inside Google Sheets, checked by hand (spec, Testing Guidelines); the lookup formula itself is asserted at `scripts/ma-reconcile/__tests__/sheet.spec.js:L577` |
| Everything is rewritten by each run | — | Not covered |
| Summary counts open rows per tab | `scripts/ma-reconcile/__tests__/sheet.spec.js:L625` | Covered |
| A stored Movies Anywhere link matches without review | `scripts/ma-reconcile/__tests__/match.spec.js:L41` | Covered |
| A TMDB match is remembered without review | `scripts/ma-reconcile/__tests__/match.spec.js:L67` | Covered |
| A title that fits two movies goes to review | `scripts/ma-reconcile/__tests__/match.spec.js:L127` | Covered |
| The same title decades apart is not a candidate | `scripts/ma-reconcile/__tests__/match.spec.js:L151` | Covered |
| An unanswered question is listed as awaiting review | `scripts/ma-reconcile/__tests__/issues.spec.js:L282` | Covered |
| A movie bought but not yet added is listed | `scripts/ma-reconcile/__tests__/match.spec.js:L139`, `scripts/ma-reconcile/__tests__/issues.spec.js:L249`, `scripts/ma-reconcile/__tests__/sheet.spec.js:L117` | Covered |
| A movie added after being listed is matched on the next run | — | Not covered |
| A movie kept out of the collection on purpose stops appearing | `scripts/ma-reconcile/__tests__/match.spec.js:L169`, `scripts/ma-reconcile/__tests__/issues.spec.js:L275` | Covered |
| A reviewed answer is reused on the next run | `scripts/ma-reconcile/__tests__/match.spec.js:L169` | Covered |
| A skipped question comes back | — | Not covered |
| A second run on the same export asks nothing new | — | Not covered |
| A wrong match is undone | — | Not covered |
| Running the report changes no movie | — | Not covered |
| An empty export is refused | `scripts/ma-reconcile/__tests__/export.spec.js:L65` | Covered |
| An export without a Content ID column is refused | `scripts/ma-reconcile/__tests__/export.spec.js:L69` | Covered |
| A row with no Content ID is refused | `scripts/ma-reconcile/__tests__/export.spec.js:L85` | Covered |
| A Content ID listed twice is refused | `scripts/ma-reconcile/__tests__/export.spec.js:L91` | Covered |
| A refused TMDB token stops the run | `scripts/ma-reconcile/__tests__/match.spec.js:L216` | Covered |
| A failed lookup sends that entry to review | `scripts/ma-reconcile/__tests__/match.spec.js:L194` | Covered |
| A close title one year apart matches | `scripts/ma-reconcile/__tests__/match.spec.js:L101` | Covered |
| The same title two years apart goes to review | `scripts/ma-reconcile/__tests__/match.spec.js:L109` | Covered |
| A title match with no runtime goes to review | `scripts/ma-reconcile/__tests__/match.spec.js:L118` | Covered |
| A link with a trailing slash or tracking code matches | `scripts/ma-reconcile/__tests__/export.spec.js:L76`, `scripts/ma-reconcile/__tests__/match.spec.js:L41` | Covered |
| A renamed tab stops the run | — | Not covered |
| The sheet setup recreates a missing tab empty | `scripts/ma-reconcile/__tests__/sheet.spec.js:L672` | Covered |
| A row pasted onto the wrong tab stops the run | `scripts/ma-reconcile/__tests__/sheet.spec.js:L412` | Covered |

<!-- Status vocabulary. Each status is a claim about what is proved, not a stage in a process.
     - Covered: a test asserts this scenario, and its last run passed.
     - Test failing: a test asserts this scenario, and its last run did not pass.
     - Not covered: the scenario is specified, and nothing asserts it.
     - Not covered (code-derived): the rule was inferred by reading the code, never specified.
     - Ruled out — <reason>: a decision that this scenario cannot be proved here. -->

---

## Revision Notes

- 2026-12-19: Draft scenarios from initial spec
- 2026-12-20: The export is the household's own account; unmatched movies are listed as not in the
  collection until added or ignored
- 2026-12-20: Several editions of one movie all match that movie
- 2026-12-21: The report is a spreadsheet with one row per issue; quality changes are their own issue
- 2026-12-21: The report is one ongoing Google Sheet with To do and Everything views
- 2026-12-21: Verified against the implementation. There is no Everything view: the sheet outside To do
  keeps the history. "101 Dalmatians" now shows that a title decades apart isn't a candidate; the
  two-candidate review example is "Pinocchio". Added Awaiting review, the export and TMDB refusals, the
  year window and link matching, and the coverage table
- 2026-12-21: One tab per issue kind (Add to MA, Quality changed, Missing link, Possibly removed, Not in
  collection, Awaiting review), each opening on its to-do rows by hiding ticked and fixed rows, in place of
  the single Issues tab and its To do view. Added the Everything tab (rewritten by each run, with live
  Done and Note), Summary's open count and link per tab, Possibly removed's stored MA link, and the stops
  for a missing tab or a row on the wrong tab
