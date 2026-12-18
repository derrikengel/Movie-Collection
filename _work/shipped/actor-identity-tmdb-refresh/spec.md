# Spec for actor-identity-tmdb-refresh

> This spec captures initial requirements and design rationale. For **current system
> behavior**, see the doc named on the **Work type** line below — a new feature doc for a new
> capability, an existing feature doc for a change, or a `docs/` runbook for a fix.

branch: master (project convention: work is committed directly to `master`, no per-increment branch)
design reference (if any): none. The actor page layout stays as it is; only the data behind it changes.

**Work type**: change-to actor-pages
**Feature doc**: actor-pages, tmdb-refresh
<!--
  Two area docs, decided 2026-12-16. Neither exists yet (there is no _features/ directory in this
  project).
  - actor-pages: the capability exists in code (ActorView, shipped as actor-filmography on
    2026-07-07), so this is a change to it. /plan or /feature creates _features/actor-pages.md at
    area level, backfills the existing behavior from code, and folds in this increment's identity
    and address rules.
  - tmdb-refresh: new area. It covers what TMDB owns (cast, TMDB rating), the refresh cadence,
    failure rules, the run log, and the last refreshed date. A later poster/backdrop/trailer
    refresh belongs here too.
-->

## Summary

**Title:** Actor Identity by TMDB Person ID, Kept Current by a Scheduled TMDB Refresh

Actor pages are meant to answer "what else do we own with this actor?" Today they group credits by
headshot, not by person. TMDB changes headshots, so one actor gets split across several pages. Samara
Weaving's page from *Borderline* lists only *Borderline*, even though the collection has *Ready or Not*
and 7 more of her movies. Across all 2,051 movies, 124 actors are split this way, covering 848 credits.
The most-looked-up actors (Brad Pitt, Tom Cruise, Matt Damon, Scarlett Johansson, Margot Robbie) are
hit hardest, and every new movie makes it worse.

This increment identifies each actor by their TMDB person ID. Cast and TMDB rating become data that
TMDB owns: the admin can no longer edit them by hand, and a slow background refresh brings every
movie and request up to date with TMDB about once a month. Before launch, a one-time backfill gives
every existing credit its person ID. Actor page addresses change to an ID-first form such as
`/actor/1372369-samara-weaving`, which stays the same when the name or photo changes.

Picks up `_work/shipped/actor-identity-tmdb-refresh/discovery.md` (2026-12-16), which replaces the direction
in `_work/shipped/actor-filmography/discovery.md`. Source: Notion bug "Actors credits are tied together
by image ID, which changes" (High, Post-launch). The open questions from discovery and from drafting
were settled with the owner on 2026-12-16 (see Decisions).

## Functional Requirements

**Actor identity**
- Every cast credit on a movie or request records the actor's TMDB person ID alongside name,
  character and headshot.
- Two credits belong to the same actor only when they share a TMDB person ID. Name and headshot play
  no part in matching.
- An actor page lists every movie in the collection with a credit for that person ID, whatever name
  spelling or headshot each credit has.
- An actor's current name and headshot come from their credit on the most recently refreshed
  movie. These are what the actor page header shows and what the address's name part follows.

**Actor page addresses**
- Actor page addresses take the form `/actor/<person-id>-<name-slug>`, for example
  `/actor/1372369-samara-weaving`.
- The page is found by the leading person ID alone. The name part is cleaned the same way movie
  slugs are (accents and punctuation stripped, lowercase, hyphens).
- If the name part doesn't match the actor's current name, the visitor is redirected to the
  address with the current name, without leaving a stale entry in browser history.
- Old headshot-based addresses (e.g. `/actor/samara-weaving-abc123`) show the existing actor
  "not found" state. There is no fallback lookup by name.
- An address whose ID matches no credit in the collection shows the same "not found" state.

**Cast and rating owned by TMDB**
- The admin add/edit form no longer shows cast at all. Admins can't add, remove, reorder or
  retype cast members.
- The form shows the TMDB rating as read-only, next to the movie's last refreshed date.
- Adding a movie, or fulfilling a request, still fills in cast (with person IDs) and TMDB rating
  from TMDB when the movie is selected. Creating a request does the same for the request.
- Each movie and request keeps TMDB's top 10 billed cast members. Their order in the list is their
  billing order.
- Every other field (title, description, genres, MPAA rating, poster, backdrop, trailer, disc
  format, notes, services, franchise, keywords, etc.) stays the admin's to edit. The refresh never
  touches them.

**Backfill**
- Before the ID-first actor addresses go live, a one-time backfill runs to completion. It refreshes
  every movie and request that has a TMDB ID, so every credit gets a person ID.
- The backfill applies changes directly (no dry run): existing credits gain person IDs, casts are
  replaced with TMDB's current top 10, and ratings update. Any past hand edits to cast are lost.
- The monthly refresh is switched on only after the backfill finishes.

**Ongoing refresh**
- A scheduled background job refreshes cast and TMDB rating from TMDB for every movie and every
  request that has a TMDB ID. It runs in small batches spread across the month, so that each item is
  refreshed about once a month.
- Each run takes the items whose last turn was longest ago. Items that have never had a turn go
  first.
- Each movie and request records when it was last refreshed successfully. A movie added, a request
  fulfilled or a request created counts as refreshed on that day, so it next comes up about a month
  later.
- The job only updates existing rows and never inserts them. It does not trigger "new movie" push
  notifications.

**Failures**
- If TMDB returns an error (such as "not found"), or returns an empty cast for an item that has one,
  that item's cast and rating stay as they are, the failure is logged, and the item goes to the back
  of the line. Its last refreshed date stays at its last real success, and it's tried again about a
  month later.
- If TMDB rate-limits the job partway through a batch, the run stops early. Items already done keep
  their updates. The item that hit the limit and the rest of the batch haven't had a turn, so they
  stay first in line for the next run. The run is logged as stopped early.
- An item with no TMDB ID (*It* (1990), a TV miniseries) is never refreshed. Its stored cast stays
  as it is, without person IDs, so its cast members don't link to actor pages. This isn't a
  failure.
- An item where TMDB confirms an empty cast that is already empty locally (*Flow*, shorts
  collections) is a normal success.

**Visibility**
- Each job run writes a run-log entry: when it started and finished, how many items it checked,
  how many changed, how many failed, which ones failed, and whether it stopped early because of a
  rate limit.
- Run-log entries are kept for 90 days, then removed automatically.
- The admin edit page shows the movie's "last refreshed from TMDB" date, or that it hasn't been
  refreshed.
- No push notifications are sent about refresh activity.

**Documentation**
- CLAUDE.md no longer says TMDB is used only during admin data entry. It describes the refresh
  job, its secret (TMDB token on the server side) and its schedule, next to the existing Edge
  Functions.
- The schema summary includes the person ID on cast entries, the per-item last refreshed date,
  and the run log.
- CONTEXT.md defines **Actor** (identified by TMDB person ID) and **TMDB refresh**.
- The shipped actor-filmography discovery is marked as superseded by this increment.

## Possible Edge Cases

- **Same name, different people.** Two actors share an exact name. They get separate pages because
  their person IDs differ.
- **Actor renamed on TMDB.** Older addresses with the previous name redirect to the current one once
  a credit with the new name has been refreshed.
- **Credits disagree during the month.** Some of an actor's movies are refreshed and others aren't
  yet, so their credits can carry different headshots or name spellings for up to a month. The actor
  page still lists every movie, and its header uses the most recently refreshed credit. Cast lists on
  movie detail pages may show the older photo until that movie is refreshed. Discovery accepted
  this.
- **An actor drops out of the top 10** after a refresh (e.g. Emma Thompson leaving the top 10 for
  *Beauty and the Beast*). That movie disappears from their actor page. This is expected.
- **An actor's only owned movie loses them** in a refresh. Their page becomes "not found".
- **TMDB rate-limits partway through a batch.** The run stops. The items it didn't reach keep their
  place at the front of the line.
- **A movie that fails on every run** (a deleted TMDB entry returning "not found") goes to the back of
  the line after each failure. It never blocks other items and is retried about monthly. The run log
  is the only place this shows up.
- **A request is fulfilled or withdrawn while a batch is running.** The job must not error or bring
  back a deleted request.
- **The admin saves the edit form while the job refreshes the same movie.** The admin's save must
  not overwrite the freshly refreshed cast or rating with older values, since those fields are no
  longer the admin's.
- **Free-plan limits.** Each run has to stay inside the Edge Function CPU and wall-clock limits.
  With about 70 items a day, the number of runs is far below the monthly invocation allowance.
- **Ratings shift.** Rating sorts and filters reorder as ratings update. This is intended.

## Acceptance Criteria

1. An actor page lists every movie in the collection whose cast includes that TMDB person, whatever
   headshot or name spelling each credit carries.
2. Two different people who share a name never appear on the same actor page.
3. An actor page is reached by an ID-first address. An out-of-date name part redirects to the
   current name, and an old headshot-based address or an unknown ID shows "not found". The page
   header shows the name and headshot from the actor's most recently refreshed credit.
4. The admin form doesn't show cast, and shows the TMDB rating as read-only. Adding a movie,
   fulfilling a request and creating a request all store TMDB's top 10 cast with person IDs, and
   count as that item's refresh.
5. Before the ID-first addresses go live, a one-time backfill gives every credit on every movie and
   request that has a TMDB ID a person ID. Samara Weaving's page then lists all 9 of her owned
   movies, including *Borderline* and *Ready or Not*.
6. A scheduled refresh brings cast and TMDB rating up to date for every movie and request that has
   a TMDB ID about once a month, in small batches, longest-waiting first. It leaves every other
   field alone.
7. When TMDB returns an error or an unexpectedly empty cast, the item's cast and rating are
   unchanged, the failure is logged, and the item goes to the back of the line. A rate limit stops
   the run early without costing the unreached items their turn. Items without a TMDB ID are
   skipped.
8. Every refresh run is recorded in a run log kept for 90 days, and the admin edit page shows each
   movie's last refreshed date.
9. The refresh never sends a push notification.

## Scenarios (Draft)

Draft BDD scenarios derived from the acceptance criteria using Example Mapping. Each Rule maps
to an acceptance criterion; scenarios use concrete examples. These get verified and refined
after implementation — the feature doc holds the verified version.

### Rule: An actor page lists every owned movie featuring that person, regardless of headshot

```scenario
Scenario: Credits with different headshots appear on one actor page
  Given "Borderline" credits Samara Weaving (person 1372369) with headshot A
  And "Ready or Not" credits Samara Weaving (person 1372369) with headshot B
  When a visitor opens Samara Weaving's page from the "Borderline" cast list
  Then the page lists both "Borderline" and "Ready or Not"
```

```scenario
Scenario: A name spelled differently on one credit still counts
  Given one movie credits person 287 as "Brad Pitt"
  And another movie credits person 287 as "Bradley Pitt"
  When a visitor opens person 287's actor page
  Then both movies are listed
```

### Rule: People who share a name are kept apart

```scenario
Scenario: Two actors named the same get separate pages
  Given "Movie A" credits "Chris Evans" as person 16828
  And "Movie B" credits "Chris Evans" as person 1234567
  When a visitor opens the actor page for person 16828
  Then "Movie A" is listed
  And "Movie B" is not listed
```

### Rule: Actor pages are addressed by person ID first and show the latest name and headshot

```scenario
Scenario: Clicking a cast member opens the ID-first address
  Given "Ready or Not" credits Samara Weaving as person 1372369
  When a visitor taps Samara Weaving in the cast list
  Then the address is "/actor/1372369-samara-weaving"
```

```scenario
Scenario: An out-of-date name part redirects to the current name
  Given person 1372369 is currently credited as "Samara Weaving"
  When a visitor opens "/actor/1372369-sam-weaving"
  Then they are redirected to "/actor/1372369-samara-weaving"
  And pressing Back does not return to "/actor/1372369-sam-weaving"
```

```scenario
Scenario: Accents and punctuation are stripped from the name part
  Given person 8691 is credited as "Zoë Saldaña"
  When a visitor taps her in a cast list
  Then the address is "/actor/8691-zoe-saldana"
```

```scenario
Scenario: The header uses the most recently refreshed credit
  Given "Borderline" was refreshed on 2026-11-02 with Samara Weaving's headshot A
  And "Ready or Not" was refreshed on 2026-12-10 with her headshot B
  When a visitor opens "/actor/1372369-samara-weaving"
  Then the page header shows headshot B
```

```scenario
Scenario: An old headshot-based address shows not found
  When a visitor opens "/actor/samara-weaving-abc123"
  Then they see the actor not-found state
```

```scenario
Scenario: An ID that no owned movie credits shows not found
  Given no movie in the collection credits person 9999999
  When a visitor opens "/actor/9999999-nobody"
  Then they see the actor not-found state
```

### Rule: Cast and TMDB rating come from TMDB, not from the admin

```scenario
Scenario: The edit form hides cast and shows the rating read-only
  Given an admin is editing "Ready or Not", which has a TMDB rating of 6.9
  Then they see no cast section
  And they see the TMDB rating 6.9 but cannot change it
  And they can still change the description, notes and disc format
```

```scenario
Scenario: Adding a movie stores cast with person IDs and counts as a refresh
  Given an admin is adding "Sinners" (2025) from a TMDB search on 2026-12-16
  When they save the movie
  Then each of its 10 cast members has a TMDB person ID
  And tapping Michael B. Jordan on its detail page opens "/actor/135651-michael-b-jordan"
  And its edit page shows it was last refreshed from TMDB on 2026-12-16
```

```scenario
Scenario: A new request stores cast with person IDs
  Given a family member requests a movie from a TMDB search
  When the request is created
  Then each cast member on the request has a TMDB person ID
```

### Rule: A one-time backfill fixes the existing collection before launch

```scenario
Scenario: A previously split actor is whole again
  Given the backfill has finished
  When a visitor opens Samara Weaving's page from "Borderline"
  Then all 9 of her owned movies are listed, including "Ready or Not"
```

```scenario
Scenario: Every credit carries a person ID
  Given the backfill has finished
  Then every cast member on every movie and request with a TMDB ID has a person ID
```

### Rule: The refresh brings cast and rating up to date about monthly, longest-waiting first

```scenario
Scenario: A changed TMDB rating is picked up
  Given "Ready or Not" has a TMDB rating of 6.9 in the collection
  And TMDB now rates it 7.1
  When the refresh reaches "Ready or Not"
  Then its TMDB rating shows 7.1
  And its last refreshed date is today
```

```scenario
Scenario: A cast change on TMDB replaces the stored cast
  Given "Beauty and the Beast" lists Emma Thompson in its stored top 10
  And TMDB's current top 10 no longer includes her
  When the refresh reaches "Beauty and the Beast"
  Then its cast matches TMDB's current top 10
  And Emma Thompson's actor page no longer lists "Beauty and the Beast"
```

```scenario
Scenario: Admin-owned fields are never overwritten
  Given an admin changed the description of "Borderline" to "Family favorite."
  When the refresh reaches "Borderline"
  Then its description is still "Family favorite."
```

```scenario
Scenario: The longest-waiting items go first
  Given "Movie A" last had a turn 29 days ago
  And "Movie B" last had a turn 2 days ago
  And "Movie C" last had a turn 31 days ago
  When the next run has room for two items
  Then it refreshes "Movie C" and "Movie A"
  And "Movie B" waits for a later run
```

```scenario
Scenario: Long-running requests are refreshed too
  Given a request for an unreleased movie created in May 2026
  And TMDB has since added 3 cast members to its top 10
  When the refresh reaches that request
  Then the request's cast shows the 3 new cast members
```

### Rule: A failed refresh changes nothing, is logged, and waits its turn again

```scenario
Scenario: TMDB returns not found
  Given "Ready or Not" has 10 cast members, a TMDB rating of 6.9, and was last refreshed on 2026-11-20
  And TMDB returns "not found" for "Ready or Not"
  When the refresh reaches "Ready or Not" on 2026-12-20
  Then it still has the same 10 cast members and a rating of 6.9
  And its edit page still shows it was last refreshed on 2026-11-20
  And the run log records "Ready or Not" as failed
  And it is not tried again until the rest of the collection has had a turn
```

```scenario
Scenario: TMDB unexpectedly returns no cast
  Given "Ready or Not" has 10 cast members
  And TMDB returns an empty cast for it
  When the refresh reaches "Ready or Not"
  Then it still has the same 10 cast members
  And the run log records "Ready or Not" as failed
```

```scenario
Scenario: A rate limit stops the run without costing anyone their turn
  Given a run is refreshing 3 movies: "Movie A", "Movie B" and "Movie C"
  And TMDB rate-limits the job while it is refreshing "Movie B"
  Then "Movie A" keeps its update
  And the run stops and is logged as stopped early
  And "Movie B" and "Movie C" are first in line for the next run
```

```scenario
Scenario: A movie with no cast stays empty without failing
  Given "Flow" has no cast in the collection
  And TMDB lists no cast for "Flow"
  When the refresh reaches "Flow"
  Then it is recorded as refreshed successfully
```

```scenario
Scenario: A movie without a TMDB ID is skipped
  Given "It" (1990) has no TMDB movie ID
  When the refresh runs
  Then "It" is not checked
  And it is not recorded as a failure
  And its edit page shows it has not been refreshed from TMDB
```

### Rule: Refresh activity is visible to the admin

```scenario
Scenario: A run is logged
  Given a refresh run checks 3 movies
  And 1 of them changes and 1 fails
  When the run finishes
  Then the run log shows a start and finish time, 3 checked, 1 changed and 1 failed, naming the failure
```

```scenario
Scenario: Old run-log entries are removed
  Given a run-log entry from 2026-09-01
  When it is 2026-12-16
  Then that entry is no longer in the run log
  And a run-log entry from 2026-10-01 is still there
```

```scenario
Scenario: The edit page shows the last refreshed date
  Given "Ready or Not" was last refreshed on 2026-12-15
  When an admin opens its edit page
  Then they see that it was last refreshed from TMDB on 2026-12-15
```

### Rule: Refreshing never sends push notifications

```scenario
Scenario: A refresh that changes a movie does not notify anyone
  Given a family member is subscribed to push notifications
  When the refresh updates the cast of "Ready or Not"
  Then no push notification is sent
```

## Decisions

Settled with the owner on 2026-12-16, working through the open questions from discovery and drafting.

- **Cadence.** Every item is refreshed about once a month, in small batches spread across the
  month (about 70 items a day). The exact batch size and schedule are left to `/plan`, within the
  free-plan CPU limit. Daily or 15-minute full passes were rejected as more often than needed.
- **Backfill.** It runs to completion once, before the ID-first addresses go live, and the monthly
  schedule is switched on after it. Actor pages are never half-fixed in production, and credits
  without person IDs never reach the new addresses. Letting the monthly schedule do the backfill
  was rejected because it would leave pages split for a month.
- **Run log.** Entries are kept for 90 days, roughly three full passes, and removed automatically.
  Every run is logged, including runs that changed nothing, so it's visible that the job is alive.
- **Repeated failures.** A failure counts as the item's turn: it goes to the back of the line, and
  its last refreshed date stays at its last real success. There's no flag on the edit page.
- ***It* (1990).** Skipped. No TV ID support. Its cast stays as stored, without actor links.
- **Admin form.** The cast section is hidden, and the TMDB rating is shown read-only.
- **Cast size and order.** Top 10, as now. A cast member's position in the list is their billing
  order, with no separate order field.
- **Refreshed date on add.** Adding a movie, fulfilling a request and creating a request each count
  as that item's refresh.
- **Actor name and headshot.** Both come from the credit on the most recently refreshed movie. This
  applies to the actor page header and to the address the name part redirects to.
- **Feature docs.** Two area docs, `actor-pages` and `tmdb-refresh`.
- **Rate limits.** The run stops early. Items it didn't reach keep their place at the front of the
  line.

## Open Questions

- None outstanding.

Out of scope (later follow-up): refreshing posters, backdrops and trailers through the same job.

## Testing Guidelines

Meaningful tests for the cases below, without going too heavy:

- Actor matching: credits with the same person ID but different headshots or name spellings group
  together, and same-name credits with different IDs don't.
- Actor name and headshot: when credits disagree, the most recently refreshed credit wins.
- Actor addresses: ID-first resolution, the name-part redirect (with no history entry), accent and
  punctuation stripping, and the not-found state for old headshot addresses and unknown IDs.
- Admin form: no cast section, a read-only rating, other fields still save, and add, fulfil and
  request flows store person IDs on cast and stamp the last refreshed date (existing admin E2E
  coverage, run as the Test Account).
- Refresh selection: longest-waiting first, a failed item goes to the back of the line, items left
  unreached by a rate limit stay at the front, items without a TMDB ID are skipped.
- Refresh failure rules: an error or an unexpected empty cast leaves data and the last refreshed date
  unchanged and is logged. A confirmed-empty cast that matches local data counts as success.
- Refresh scope: only cast, rating and the last refreshed date change. Admin-owned fields are left
  exactly as they were.
- Run-log retention: entries older than 90 days are removed and newer ones kept.
- One manual check after the backfill: Samara Weaving, Brad Pitt and Tom Cruise each have a single
  actor page listing all their owned movies.
