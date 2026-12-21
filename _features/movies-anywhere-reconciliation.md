# Feature: Movies Anywhere Reconciliation

The admin runs a reconciliation report from their own computer that compares an export of the
household's Movies Anywhere account against the collection. The report is one ongoing Google Sheet,
updated by every run, with one row per issue to fix: movies to add to Movies Anywhere, movies whose quality changed, movies possibly removed
from it, movies missing their Movies Anywhere link, and movies in the account but not in the
collection. Each row links to the movie's Movies Anywhere page and to its detail and edit pages on the
site, and has a box to tick once it's fixed. Its To do view hides ticked and fixed rows; the sheet
outside that view keeps every row as history. Match decisions are remembered, so each uncertain
match is reviewed once and the report always shows what is still left to fix. Claude Code runs it
with the `ma-reconcile` skill; the admin's one-time setup is in `docs/movies-anywhere-reconciliation.md`.

**Source**: `_work/shipped/movies-anywhere-reconciliation/spec.md`
**Last verified**: 2026-12-21

---

## Increments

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
  Then "Top Gun: Maverick (2022)" is listed as "Add to Movies Anywhere"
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
  Given "Knives Out" (2019) is in the collection with a Movies Anywhere watch option
  And no row in the Movies Anywhere export matches "Knives Out" (2019)
  When the admin runs the reconciliation
  Then "Knives Out (2019)" is listed as "Possibly removed"
```

```scenario
Scenario: A quality-only legacy entry still counts as on Movies Anywhere
  Given "Mission: Impossible – Fallout" (2018) has a Movies Anywhere watch option with a quality and no link
  And no row in the Movies Anywhere export matches it
  When the admin runs the reconciliation
  Then "Mission: Impossible – Fallout (2018)" is listed as "Possibly removed"
  And its stored entry reads "quality only", while "Knives Out (2019)" reads "link"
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

### Rule: The master sheet's To do view shows current state, and the sheet keeps the history

```scenario
Scenario: An unfixed issue stays in To do
  Given the January 12 run added "Top Gun: Maverick (2022)" as "Add to Movies Anywhere"
  And the admin has neither ticked it nor added a Movies Anywhere watch option
  When the admin runs the reconciliation on March 1 with a newer export
  Then the same row is still in To do, with March 1 as its last found date
  And no second row is added for it
```

```scenario
Scenario: Ticking a row hides it from To do
  Given "Top Gun: Maverick (2022)" is in To do as "Add to Movies Anywhere"
  When the admin adds the Movies Anywhere watch option and ticks the row done
  Then the row is hidden from To do straight away
  And it stays in the sheet, ticked
```

```scenario
Scenario: A fixed issue the admin didn't tick is marked fixed by the next run
  Given the January 12 run added "Dune (2021)" as "Quality changed"
  And the admin updated the quality to 4K but didn't tick the row
  When the admin runs the reconciliation on March 1
  Then the row is marked fixed on March 1 and leaves To do
  And it is still in the sheet
```

```scenario
Scenario: A ticked issue the run still finds is reopened
  Given the admin ticked "Knives Out (2019)" as "Possibly removed" on January 20
  But its Movies Anywhere watch option is still in the collection
  When the admin runs the reconciliation on March 1 and Knives Out is still not in the export
  Then the row is unticked, marked "still found", and back in To do
  And it is visible again, though ticking had hidden it
```

```scenario
Scenario: A new issue joins the existing sheet
  Given the master sheet holds rows from the January 12 run
  And the March 1 export adds "Gladiator II" (2024), which the collection has without Movies Anywhere
  When the admin runs the reconciliation on March 1
  Then a new row for "Gladiator II (2024)" as "Add to Movies Anywhere" is added to the same sheet, not ticked
  And the January rows are still there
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
| A newly ported Paramount title is listed to add | `scripts/ma-reconcile/__tests__/issues.spec.js:L36`, `scripts/ma-reconcile/__tests__/sheet.spec.js:L63` | Covered |
| A movie already on Movies Anywhere is not listed to add | `scripts/ma-reconcile/__tests__/issues.spec.js:L69` | Covered |
| A title that left Movies Anywhere is listed as possibly removed | `scripts/ma-reconcile/__tests__/issues.spec.js:L77` | Covered |
| A quality-only legacy entry still counts as on Movies Anywhere | `scripts/ma-reconcile/__tests__/issues.spec.js:L77` | Covered |
| A missing Movies Anywhere link is offered from the export | `scripts/ma-reconcile/__tests__/issues.spec.js:L163` | Covered |
| A quality difference is flagged | `scripts/ma-reconcile/__tests__/issues.spec.js:L127` | Covered |
| Two editions match one movie | `scripts/ma-reconcile/__tests__/match.spec.js:L82`, `scripts/ma-reconcile/__tests__/issues.spec.js:L224` | Covered |
| One edition leaving does not make the movie possibly removed | `scripts/ma-reconcile/__tests__/issues.spec.js:L230` | Covered |
| An unfixed issue stays in To do | `scripts/ma-reconcile/__tests__/sheet.spec.js:L115` | Covered |
| Ticking a row hides it from To do | — | Ruled out — the hiding is an Apps Script inside Google Sheets (`sheet-on-edit.gs`), checked by hand (plan Step 8) |
| A fixed issue the admin didn't tick is marked fixed by the next run | `scripts/ma-reconcile/__tests__/sheet.spec.js:L133` | Covered |
| A ticked issue the run still finds is reopened | `scripts/ma-reconcile/__tests__/sheet.spec.js:L147`, `scripts/ma-reconcile/__tests__/sheet.spec.js:L323` | Covered |
| A new issue joins the existing sheet | `scripts/ma-reconcile/__tests__/sheet.spec.js:L189` | Covered |
| A stored Movies Anywhere link matches without review | `scripts/ma-reconcile/__tests__/match.spec.js:L41` | Covered |
| A TMDB match is remembered without review | `scripts/ma-reconcile/__tests__/match.spec.js:L67` | Covered |
| A title that fits two movies goes to review | `scripts/ma-reconcile/__tests__/match.spec.js:L127` | Covered |
| The same title decades apart is not a candidate | `scripts/ma-reconcile/__tests__/match.spec.js:L151` | Covered |
| An unanswered question is listed as awaiting review | `scripts/ma-reconcile/__tests__/issues.spec.js:L282` | Covered |
| A movie bought but not yet added is listed | `scripts/ma-reconcile/__tests__/match.spec.js:L139`, `scripts/ma-reconcile/__tests__/issues.spec.js:L249`, `scripts/ma-reconcile/__tests__/sheet.spec.js:L87` | Covered |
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
