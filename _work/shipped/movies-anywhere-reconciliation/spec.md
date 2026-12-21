# Spec for movies-anywhere-reconciliation

> This spec captures initial requirements and design rationale. For **current system
> behavior**, see the doc named on the **Work type** line below — a new feature doc for a new
> capability, an existing feature doc for a change, or a `docs/` runbook for a fix.

branch: master (per `.agents/config/conventions.md`, work is committed directly to `master`)
design reference (if any): none
discovery: `_work/shipped/movies-anywhere-reconciliation/discovery.md`
task: [Update lionsgate and Paramount MA movies](https://app.notion.com/p/438038572406808a834cc95d3350c663)

**Work type**: new-capability
**Feature doc**: movies-anywhere-reconciliation

<!--
  The project has no tool today that compares the collection against an outside source, so this
  is a new area of behavior, not a change to watch-options. watch-options describes what a
  visitor sees on a movie page; this describes an admin tool that tells the admin which movies'
  watch options to fix. The fixes themselves still happen in the existing admin form.
  The area and the increment share a name here because the capability is exactly "reconcile the
  collection against Movies Anywhere". If the tool later covers other services, rename the doc
  to the broader area (e.g. service-reconciliation).
-->

## Summary

Studios like Paramount and Lionsgate add titles to Movies Anywhere in monthly batches, and titles
sometimes leave when they change studios. The admin can't currently tell which owned movies gained
or lost Movies Anywhere since the data was last entered, so watch options drift out of date.

This adds a **reconciliation report** the admin runs on demand from their own computer. It reads a
Movies Anywhere export (a spreadsheet of every movie in the household's own Movies Anywhere account)
and compares it against the collection. The report is one ongoing **Google Sheet**, updated by every
run, with one row per issue to fix: movies **to add** to Movies Anywhere, movies whose **quality
changed**, movies **possibly removed** from it, movies missing their Movies Anywhere **link**, and
movies in the account but **not in the collection**. Each row has the movie's title and year, its
Movies Anywhere link and ID, and links to its detail page and edit page on the site, where the admin
makes the change by hand and then ticks the row done.

The report reflects the collection's **current state**, not what changed since the last run: anything
not yet fixed shows up again next time. The admin can spread content entry over weeks without keeping
a separate checklist.

To keep runs fast and quiet, every match between an export row and a movie is **remembered**. Most
rows match automatically. The few that are truly uncertain go to a **review step**: Claude Code lays
out each candidate with its evidence and a suggested answer, the admin says yes or no, and the answer
is remembered so the same question is never asked twice. Adding a movie through the admin form gains
no new step.

## Functional Requirements

- The admin runs the reconciliation from their own computer, pointing it at a Movies Anywhere export
  file. Nothing runs on a schedule, and no page on the site changes.
- **Remembered matches.** The tool keeps a list of decisions, each linking one export row (by its
  Movies Anywhere identity) to either a movie in the collection or to **ignore** (a movie in the
  account the admin has chosen to keep out of the collection). Each decision records how it was
  reached (automatic or reviewed) and when.
  The decisions live in the project's database, readable and writable only by an admin.
- **Editions.** Several export rows can match one movie: the household may own more than one edition
  of a movie (Step Brothers theatrical in 4K and unrated in HD), but the collection doesn't track
  versions yet and lists the movie once. Each edition's row is matched to that one movie, not
  ignored. A movie counts as on Movies Anywhere while **any** of its editions is in the export. One
  export row matches at most one movie. Each remembered match keeps the edition's own title and
  quality, so the planned "Version Owned" feature
  ([task](https://app.notion.com/p/32b03857240680a8b5f7eca489016d03)) can build on it later. That
  feature keeps one movie and one detail page: the main version's watch options stay the movie's
  own, and other versions (each with its own watch options) appear lower on the page. When it ships,
  each remembered edition match is assigned to one of the movie's versions and compared against that
  version's watch options, so the movie stays the unit this report matches to.
- **Matching order** for an export row:
  1. A remembered decision, if one exists, is used as is.
  2. Otherwise, a movie whose stored Movies Anywhere link points to the same title.
  3. Otherwise, a movie with the same TMDB identity, found by looking the export row's title and year
     up on TMDB.
  4. Otherwise, a close title match on the collection (similar title, year within 2, similar runtime).
     Years are often 1 apart between Movies Anywhere and the collection, and occasionally 2: a year 1
     apart can still be a confident match, a year 2 apart always goes to review.
- **Confident** matches (steps 2–3, and step 4 when it is unambiguous) are remembered automatically.
  **Uncertain** matches go to review instead.
- **Not in the collection.** The export lists only movies the household owns, and the admin adds a
  purchase within minutes, so an export row that matches no movie should be rare. It means one of:
  a movie left out of the collection on purpose, a purchase not yet added, or a movie the tool failed
  to match. It is **not** remembered: it is listed as "Not in the collection" and tried again on
  every run, so a movie added later matches automatically and joins the reconciliation (it can drift
  like any other movie). A row drops off the list only by matching a movie or by the admin marking it
  **ignore**, which stays until the admin undoes it. The list is a safety net, so nothing in the
  account goes unaccounted for.
- **Review.** For each uncertain row, Claude Code shows the export title and year, the candidate
  movie(s) with their year and runtime, the evidence for and against, and a suggested answer. The
  admin answers: this movie, ignore, or skip. Answers are remembered; skipped rows come back next run.
- **The report is one ongoing Google Sheet**, the master list, updated by every run rather than
  replaced. It can be sorted, filtered and formatted for easy reading. The admin works down it:
  click a link, fix the movie in the admin form, tick the row done, move on.
- **Two views of the same rows:**
  - **To do** (the default): only rows still needing an update, meaning not ticked and still found
    by the latest run. Ticking a row hides it from this view.
  - **Everything:** every row, including ones ticked done and ones the tool found fixed.
- **How a run updates the sheet.** A row stands for one issue on one movie (or on one export row,
  for "Not in the collection"):
  - A new issue adds a row, not ticked.
  - An issue still found keeps its row; its values are refreshed (e.g. a new quality).
  - An issue no longer found is marked **fixed** on the run's date, so it leaves To do even if the
    admin never ticked it. It stays in Everything.
  - An issue the admin ticked but the latest run still finds is **reopened**: unticked and back in
    To do, marked "still found", because the fix didn't take.
  - The tool never deletes a row and never changes anything the admin typed outside its own columns.
- **Running it.** The admin runs the reconciliation through Claude Code: Claude Code runs the tool
  and asks the review questions in chat. The tool reads the newest export straight from the admin's
  Google Drive and updates the master sheet itself, through a Google service account, so no large
  data passes through the chat.
- **One row per issue**, with these columns:
  - **Issue** (one of the kinds below), so the admin can filter or sort by it
  - **Title** and **Year**
  - **Collection quality** and **Movies Anywhere quality**, side by side
  - **Movies Anywhere link** and **Movies Anywhere ID** (the export's Content ID)
  - **Detail page** link on the live site (`/<slug>`)
  - **Edit** link on the live site (`/admin/edit/<slug>`), or the add page (`/admin/add`) for a movie
    not in the collection
  - **Done**, a checkbox the admin ticks
  - **First found** and **Last found** (run dates), and **Fixed** (the run date the tool stopped
    finding the issue), so Everything shows the history
  - A cell is left blank when the item has no value for it (a "Possibly removed" movie has no
    export row; a "Not in the collection" movie has no detail page).
- **Issue kinds:**
  - **Add to Movies Anywhere:** a movie in the collection matched to an export row, with no Movies
    Anywhere watch option.
  - **Quality changed:** a movie on both whose stored Movies Anywhere quality differs from the
    export's (HD vs 4K). This matters beyond tidiness: "Watch Now" picks the best-quality service.
  - **Possibly removed:** a movie with a Movies Anywhere watch option that no export row matches.
  - **Missing link:** a movie on both with no stored Movies Anywhere link; the export's link is in
    the row.
  - **Not in the collection:** an export row that matches no movie and isn't ignored.
  - **Awaiting review:** an uncertain row skipped in review, so nothing is silently dropped.
  - For a movie with several editions, quality and link come from its best-quality edition.
- A summary at the top or on its own tab gives the latest export's date, read from the export's file
  name (Movies Anywhere names the file by the date it was created), and how many rows were matched
  automatically, matched from memory, ignored, and left for review, plus how many issues the run
  added, fixed and reopened.
- **Review comes first.** Uncertain matches are asked in the Claude Code chat, one at a time, before
  the sheet is updated, so the sheet holds only settled results.
- **Undoing a decision.** The admin can see which remembered decision produced a report item. To
  undo a wrong one, the admin asks Claude Code to remove it, and the next run matches that row
  afresh. The tool has no undo feature of its own.
- The tool only **reads** movies and their watch options. It never changes a movie or a watch option;
  the admin makes every change in the existing admin form.
- The keys the tool needs on the admin's computer are kept out of the repository.
- Running the report twice on the same export with nothing changed gives the same report, and asks no
  review questions the second time.

## Possible Edge Cases

- **Two different movies with one title** in the account (two "101 Dalmatians" rows: 1961 animated
  and 1996 live action), only one of which is in the collection. The other is listed as "Not in
  the collection" until the admin adds it or ignores it.
- **One owned movie with two editions in the export** (Step Brothers theatrical 4K and unrated HD).
  Both rows match the one movie. If one edition later leaves Movies Anywhere, the movie is still on
  it and is not listed as possibly removed.
- **Edition titles** that differ from the collection's title ("Step Brothers (Unrated)") must still
  reach the right movie, through TMDB or review.
- **Account size vs collection.** The roughly 1,616 export rows are all owned movies, against about
  1,448 movies marked Movies Anywhere in the collection. The difference should be mostly extra
  editions (which match movies already in the collection) and movies missing their Movies Anywhere
  watch option (which land under "Add to Movies Anywhere"). The "Not in the collection" list should
  stay short.
- **Movies kept out of the collection on purpose** (e.g. a free promotional title). The admin marks
  them ignore once and they stop appearing.
- **A movie added after it was listed** as not in the collection. The next run matches it, so it is
  never reported as possibly removed.
- **Legacy watch options.** Many Movies Anywhere entries came from an old import and may be wrong
  (about 1,448 movies marked Movies Anywhere, only 239 with a link). The first run's "possibly
  removed" list will be long and mostly old data errors rather than real removals.
- **Quality-only entries** (a Movies Anywhere watch option with a quality but no link) still count as
  a Movies Anywhere watch option, the same rule as the movie detail page.
- **Movies without a TMDB identity** (e.g. *It*, 1990) can only match by link or close title.
- **Title differences** between Movies Anywhere and the collection: punctuation, "The" prefixes,
  subtitles ("Mission: Impossible – Fallout" vs "Mission Impossible Fallout"), and release years
  that differ by 1 (common) or 2 (rare).
- **A remembered match whose movie was deleted** from the collection. The decision must not break
  the run; the row is treated as unknown again.
- **An export missing expected columns**, or an empty file. The run stops with a plain message rather
  than reporting every owned movie as possibly removed.
- **A TMDB lookup failing** part-way (rate limit, network). Affected rows go to review or wait for the
  next run; they are never ignored automatically.

## Acceptance Criteria

- The report is one ongoing Google Sheet, updated by every run, with one row per issue and the
  columns listed under Functional Requirements. The admin can sort, filter and tick rows off.
- Its default To do view shows only rows not ticked and still found; ticking a row hides it there.
  The Everything view shows all rows, including done and fixed ones.
- A run adds new issues, marks issues it no longer finds as fixed, and reopens ticked issues it
  still finds. It never deletes a row.
- Running the reconciliation on an export lists every owned movie that is on Movies Anywhere but has
  no Movies Anywhere watch option, as "Add to Movies Anywhere".
- It lists every owned movie with a Movies Anywhere watch option that no export row matches, as
  "Possibly removed".
- It lists owned movies on both whose quality differs as "Quality changed", and those with no
  Movies Anywhere link as "Missing link".
- Every row about a movie in the collection links to its detail page and its edit page.
- The To do view reflects current state: an issue the admin hasn't fixed stays in it after the next
  run, and an issue the admin has fixed leaves it.
- Every match decision, automatic or reviewed, is remembered and reused on later runs.
- Only uncertain matches reach review, and each one is asked once.
- It lists every movie in the account that matches no movie in the collection and isn't ignored,
  as "Not in the collection", until the admin adds it or ignores it.
- A remembered decision can be seen and undone.
- The reconciliation never changes a movie or its watch options.
- Adding a movie through the admin form is unchanged.

## Scenarios (Draft)

Draft BDD scenarios derived from the acceptance criteria using Example Mapping. Each Rule maps
to an acceptance criterion; scenarios use concrete examples. These get verified and refined
after implementation — the feature doc holds the verified version.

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

### Rule: The master sheet's To do view shows current state, and Everything keeps the history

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
  Then the row is no longer in To do
  And it is in Everything, ticked
```

```scenario
Scenario: A fixed issue the admin didn't tick is marked fixed by the next run
  Given the January 12 run added "Dune (2021)" as "Quality changed"
  And the admin updated the quality to 4K but didn't tick the row
  When the admin runs the reconciliation on March 1
  Then the row is marked fixed on March 1 and leaves To do
  And it is still in Everything
```

```scenario
Scenario: A ticked issue the run still finds is reopened
  Given the admin ticked "Knives Out (2019)" as "Possibly removed" on January 20
  But its Movies Anywhere watch option is still in the collection
  When the admin runs the reconciliation on March 1 and Knives Out is still not in the export
  Then the row is unticked, marked "still found", and back in To do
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
Scenario: Two candidate editions go to review
  Given "101 Dalmatians" (1996) is in the collection
  And the export lists "101 Dalmatians" (1961) and "101 Dalmatians" (1996)
  And TMDB can't settle which row is the movie in the collection
  When the admin runs the reconciliation
  Then the admin is asked about the uncertain row with both candidates, their years and runtimes
  And a suggested answer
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

### Rule: A bad export stops the run instead of producing a misleading report

```scenario
Scenario: An empty export is refused
  Given the admin points the reconciliation at an export file with no title rows
  When the admin runs the reconciliation
  Then it stops with a message that the export has no titles
  And no movie is listed as possibly removed
```

## Open Questions

None open. Answered by the plan (2026-12-21): the decisions table and its key, the confidence thresholds,
hiding a row on tick (a small Apps Script the admin pastes in once), and first-run noise (a
"Stored entry" column to filter by). See `plan.md`, Key Decisions.

Settled on 2026-12-21:

- **The report is one ongoing Google Sheet** that every run updates, one row per issue, with Issue,
  Title, Year, both qualities, Movies Anywhere link and ID, detail page link, edit link, a Done
  checkbox and found/fixed dates. Quality changes are their own issue kind, not a low-priority
  extra.
- **To do is the default view** (not ticked, still found); **Everything** shows all rows. A run
  marks issues it no longer finds as fixed and reopens ticked issues it still finds.
- **A ticked row the next run still finds is reopened** (unticked, marked "still found"). Confirmed
  by the admin.
- **Claude Code runs it** and asks uncertain matches in chat. **The tool reaches Google through a
  service account**, reading the export from Drive and updating the master sheet itself: the
  export (about 540 KB) and the sheet are too large to carry through the chat with the Google
  connectors on every run. The admin chose this over downloading the export by hand each run.

Settled on 2026-12-20:

- **Editions:** several export rows can match one movie, because the household sometimes owns more
  than one edition and the collection doesn't track versions yet. A movie is on Movies Anywhere
  while any edition is; quality and link come from the best edition. One row never matches more
  than one movie.
- **Local keys:** the tool reads its keys from the local `.env`, which is git-ignored. The admin
  creates a dedicated Supabase secret key for it (not the `default` key that `tmdb-refresh` and the
  hourly job use), so it can be revoked alone. It is stored without a `VITE_` prefix, so Vite never
  puts it in the site's bundle. The tool reuses the Supabase URL and TMDB token already in `.env`.
- A wrong remembered match is undone by asking Claude Code to remove it. The tool gets no undo
  feature of its own; the report shows which saved match produced each item, so the wrong one is
  easy to name.
- **The export lists only the household's own Movies Anywhere account.** A row that matches no
  movie should be rare, since purchases are added within minutes: a movie left out on purpose, or a
  failed match. It is listed under "Not in the collection" and tried again every run, never set
  aside automatically. Only the admin's ignore removes a row from the list.
- The export's date comes from its file name, which Movies Anywhere sets automatically.
- The Notion task link is confirmed.

Out of scope: an admin upload page on the site (possible later upgrade), and checking Fandango at
Home, Apple TV and YouTube, which the report can only hint at.

## Testing Guidelines

Meaningful tests for the cases below, without going too heavy:

- Matching order with a small fixed export and collection: link match, TMDB match (TMDB answer
  stubbed), close title match, and a clear non-match listed as not in the collection.
- Report sections: one movie each for add, possibly removed, not in the collection, missing link,
  quality difference, and one movie on both that appears nowhere.
- Two editions of one movie both match it; dropping one edition doesn't make it possibly removed.
- Quality-only Movies Anywhere entries count as on Movies Anywhere.
- Remembered decisions: a reviewed "ignore" suppresses the question next run, a skipped row comes
  back, and a decision whose movie was deleted is treated as unknown.
- A row listed as not in the collection matches a movie added after it was listed; an ignored row
  is not listed.
- Same export twice leaves the sheet unchanged and asks no review questions.
- Sheet updates: a new issue adds a row; an issue still found keeps its row; an issue no longer
  found is marked fixed; a ticked issue still found is reopened; no row is ever deleted.
- An empty export, or one missing its title column, stops the run with a message.
- The decisions table refuses reads and writes from anyone but an admin.
