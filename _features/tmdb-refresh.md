# Feature: TMDB Refresh

Once a movie or request is in the app, its cast and TMDB rating belong to TMDB. A background job
checks each movie and request against TMDB about once a month and updates the cast and rating
quietly. Admins don't edit either one by hand. Every other field stays the admin's. When TMDB has
a problem, nothing is lost: the item keeps what it had and gets another turn later. Every run is
written to a log the admin can read.

**Source**: `_work/shipped/actor-identity-tmdb-refresh/spec.md`
**Last verified**: 2026-12-18

> Scenarios marked *code-derived* in Test Coverage were read from the implementation and are not in
> the spec. Refine them before relying on them for QA.

---

## Increments

- [ ] Planned: refresh posters, backdrops and trailers through the same job (no spec yet)
- [x] 2026-12-18 — Cast and TMDB rating owned by a scheduled TMDB refresh, with a one-time backfill
  before launch (`_work/shipped/actor-identity-tmdb-refresh/spec.md`)

---

## Behaviors

### Rule: Cast and TMDB rating come from TMDB, not from the admin

```scenario
Scenario: The edit form hides cast and shows the rating read-only
  Given an admin is editing "Ready or Not", which has a TMDB rating of 6.9
  Then they see no cast section and no "Add Cast Member" button
  And they see the TMDB rating 6.9 but cannot change it
  And they can still change the description
```

```scenario
Scenario: Saving an edit never overwrites a refresh
  Given the refresh updated "Ready or Not"'s cast and rating while an admin had its edit form open
  When the admin changes the description to "Family favorite." and saves
  Then the description is "Family favorite."
  And the refreshed cast and rating are kept
```

### Rule: Adding a movie, fulfilling a request or creating a request counts as that item's first refresh

```scenario
Scenario: Adding a movie stores TMDB's cast with person IDs and today's refresh date
  Given an admin is adding "The Lion King" from a TMDB search on 2026-12-16
  And TMDB rates it 6.9
  When they save the movie
  Then each cast member has a TMDB person ID
  And its TMDB rating is 6.9
  And it counts as refreshed on 2026-12-16, so its next turn is about a month later
```

```scenario
Scenario: Creating a request stores cast with person IDs and counts as a refresh
  Given a family member requests "Sinners" from a TMDB search
  When the request is created
  Then Michael B. Jordan is stored with person ID 135651
  And the request counts as refreshed today
```

```scenario
Scenario: Only TMDB's top 10 billed cast are kept, in billing order
  Given TMDB lists 12 cast members for "Ready or Not"
  When a movie is added or refreshed from TMDB
  Then the first 10 are stored, in TMDB's order
  And a cast member with no TMDB headshot is stored with an empty headshot
```

### Rule: The edit page shows when the movie was last refreshed

```scenario
Scenario: A refreshed movie shows its date
  Given "Ready or Not" was last refreshed on 2026-12-15
  When an admin opens its edit page
  Then the TMDB Rating label reads "TMDB Rating (Refreshed Dec 15, 2026)"
```

```scenario
Scenario: A movie that has never been refreshed says so
  Given "It" (1990) has never been refreshed from TMDB
  When an admin opens its edit page
  Then the TMDB Rating label reads "TMDB Rating (Not refreshed yet)"
```

### Rule: Every movie and request with a TMDB ID gets a turn about once a month, longest-waiting first

```scenario
Scenario: The longest-waiting items go first
  Given "Movie A" last had a turn 40 days ago
  And "Movie B" last had a turn 2 days ago
  And "Movie C" last had a turn 31 days ago
  When the next run has room for two items
  Then it refreshes "Movie A" and "Movie C"
  And "Movie B" waits for a later run
```

```scenario
Scenario: An item becomes due 30 days after its last turn
  Given a movie last had a turn exactly 30 days ago
  And a request last had a turn 29 days ago
  When the next run starts
  Then the movie is due
  And the request is not
```

```scenario
Scenario: Items that have never had a turn go first
  Given a request that has never been refreshed
  And a movie that last had a turn 40 days ago
  When the next run has room for one item
  Then it refreshes the request
```

```scenario
Scenario: Items that have waited equally go movies first
  Given a movie and a request both last had a turn 35 days ago
  When the next run has room for one item
  Then it refreshes the movie
```

```scenario
Scenario: The work is spread across a month of hourly runs
  Given 2,065 movies and requests have a TMDB ID
  When an hourly run starts
  Then it refreshes up to 3 items
```

```scenario
Scenario: A very large collection is capped at 50 items a run
  Given 36,721 movies and requests have a TMDB ID
  When an hourly run starts
  Then it refreshes up to 50 items
  And the run log notes that the batch was capped
```

### Rule: A refresh updates cast and rating, and nothing else

```scenario
Scenario: A changed TMDB rating is picked up
  Given "Ready or Not" has a TMDB rating of 6.9 in the collection
  And TMDB now rates it 7.07
  When the refresh reaches "Ready or Not"
  Then its TMDB rating shows 7.1
  And its last refreshed date is today
```

```scenario
Scenario: A cast change on TMDB replaces the stored cast
  Given "Ready or Not" lists Emma Thompson in its stored top 10
  And TMDB's current top 10 no longer includes her
  When the refresh reaches "Ready or Not"
  Then its cast matches TMDB's current top 10, each with a person ID
```

```scenario
Scenario: A reordered cast or a changed character name counts as a change
  Given TMDB has swapped the billing of the first two cast members of "Ready or Not"
  When the refresh reaches "Ready or Not"
  Then the run log counts it as changed
  And its cast is stored in the new order
```

```scenario
Scenario: An item TMDB hasn't changed still gets its refreshed date
  Given "Ready or Not" already matches TMDB's cast and rating
  When the refresh reaches it
  Then the run log does not count it as changed
  And its last refreshed date is today
```

```scenario
Scenario: Admin-owned fields are never overwritten
  Given an admin changed the description of "Borderline" to "Family favorite."
  When the refresh reaches "Borderline"
  Then its description, poster, notes and services are exactly as they were
```

```scenario
Scenario: Long-running requests are refreshed too
  Given a request for an unreleased movie created in May 2026
  And TMDB has since added 3 cast members to its top 10
  When the refresh reaches that request
  Then the request's cast shows the 3 new cast members
```

### Rule: A failed turn changes nothing, is logged, and sends the item to the back of the line

```scenario
Scenario: TMDB returns not found
  Given "Ready or Not" has 10 cast members, a TMDB rating of 6.9, and was last refreshed on 2026-11-20
  And TMDB returns "not found" for "Ready or Not"
  When the refresh reaches "Ready or Not" on 2026-12-20
  Then it still has the same 10 cast members and a rating of 6.9
  And its edit page still shows it was last refreshed on 2026-11-20
  And the run log lists "Ready or Not" as failed with the reason "TMDB 404"
  And it isn't tried again for 30 days
```

```scenario
Scenario: A TMDB server error fails the item the same way
  Given TMDB answers with a server error (500) for "Ready or Not"
  When the refresh reaches it
  Then its cast and rating are unchanged
  And the run log lists it as failed with the reason "TMDB 500"
```

```scenario
Scenario: TMDB unexpectedly returns no cast
  Given "Ready or Not" has 10 cast members
  And TMDB returns an empty cast for it
  When the refresh reaches "Ready or Not"
  Then it still has the same 10 cast members and its rating is unchanged
  And the run log lists it as failed with the reason "empty cast"
```

```scenario
Scenario: A TMDB reply missing its rating or cast list fails the item
  Given TMDB answers for "Ready or Not" without a rating, or without a cast list
  When the refresh reaches it
  Then its cast and rating are unchanged
  And the run log lists it as failed with the reason "unexpected response"
```

### Rule: A rate limit or a refused token stops the run without costing anyone their turn

```scenario
Scenario: A rate limit stops the run early
  Given a run is refreshing "Movie A", "Movie B" and "Movie C"
  And TMDB rate-limits the job while it is refreshing "Movie B"
  Then "Movie A" keeps its update
  And the run stops and is logged as stopped early
  And "Movie B" and "Movie C" are first in line for the next run
```

```scenario
Scenario: TMDB refusing the job's token stops the run and logs why
  Given TMDB answers "Movie A" with 401 (or 403)
  When the refresh reaches "Movie A"
  Then the run stops and is logged as stopped early with the error "TMDB 401"
  And "Movie A" and the rest of the batch keep their place at the front of the line
```

### Rule: Refresh activity is visible in a run log kept for 90 days

```scenario
Scenario: A run is logged
  Given a refresh run checks 3 movies
  And 1 of them changes and 1 fails
  When the run finishes
  Then the run log shows a start and finish time, 3 checked, 1 changed and 1 failed, naming the failure
```

```scenario
Scenario: A run with nothing due is still logged
  Given no movie or request is due
  When the hourly run starts
  Then the run log gets an entry with 0 checked
```

```scenario
Scenario: Old run-log entries are removed
  Given a run-log entry from 100 days ago and one from 60 days ago
  When the daily cleanup runs
  Then the 100-day-old entry is gone
  And the 60-day-old entry is still there
```

```scenario
Scenario: Only admins can read the run log
  Given a family member who is not an admin is signed in
  When they ask for the run log
  Then they see no entries
```

### Rule: Refreshing never sends push notifications

```scenario
Scenario: A refresh that changes a movie does not notify anyone
  Given a family member is subscribed to push notifications
  When the refresh updates the cast of "Ready or Not"
  Then no push notification is sent
```

### Rule: Only the scheduled job, holding the project's secret key, can start a run

```scenario
Scenario: A caller with the project's secret key starts a run
  Given the hourly schedule calls the refresh with the project's secret key
  When the call arrives
  Then a run starts and is logged
```

```scenario
Scenario: Anyone else is turned away before a run starts
  Given a caller sends the public app key, a different secret key, or no key at all
  When the call arrives
  Then it is refused as unauthorized
  And no run-log entry is written
```

---

## Edge Cases

### Rule: Items with no TMDB ID are left alone

```scenario
Scenario: A movie without a TMDB ID is skipped
  Given "It" (1990) has no TMDB movie ID, even though it has never had a turn
  When the refresh runs
  Then "It" is not checked
  And it is not recorded as a failure
  And its edit page shows "Not refreshed yet"
```

### Rule: A confirmed-empty cast is a normal success

```scenario
Scenario: A movie with no cast stays empty without failing
  Given "Flow" has no cast in the collection
  And TMDB lists no cast for "Flow"
  When the refresh reaches "Flow"
  Then it is recorded as refreshed successfully
  And it still has no cast
```

### Rule: Changes made mid-run don't break the run or bring anything back

```scenario
Scenario: A request withdrawn or fulfilled during a run is not brought back
  Given a run has picked the request for "Sinners"
  And the last family member withdraws it before the refresh reaches it
  When the refresh reaches "Sinners"
  Then no request is recreated
  And the run log counts it as checked but neither changed nor failed
```

### Rule: A run that breaks part-way still records how far it got

```scenario
Scenario: A run that dies part-way logs its error
  Given a run has refreshed 2 of 3 items
  When something unexpected stops it before the third
  Then the run log shows a finish time, 2 checked, and the error
```

### Rule: An operator can ask for a bigger batch, still capped at 50

```scenario
Scenario: A manual run asks for a batch size
  Given an operator calls the refresh with the secret key and asks for 20 items
  When the run starts
  Then it refreshes up to 20 of the longest-waiting due items
```

```scenario
Scenario: A requested batch over 50 is capped
  Given an operator asks for 200 items
  When the run starts
  Then it refreshes up to 50
  And the run log notes that the batch was capped
```

```scenario
Scenario: A batch size that isn't a whole number is refused
  Given an operator asks for 2.5 items, or 0
  When the call arrives
  Then it is refused as an invalid request
```

---

## Test Coverage

| Scenario | Test File | Status |
|----------|-----------|--------|
| The edit form hides cast and shows the rating read-only | `e2e/authenticated/admin-movie-form.spec.js:L8` | Covered |
| Saving an edit never overwrites a refresh | `src/lib/__tests__/movies.spec.js:L98` | Covered |
| Adding a movie stores TMDB's cast with person IDs and today's refresh date | `src/lib/__tests__/movies.spec.js:L108` | Covered |
| Creating a request stores cast with person IDs and counts as a refresh | `src/stores/__tests__/requests.spec.js:L21` | Covered |
| Only TMDB's top 10 billed cast are kept, in billing order | `src/lib/__tests__/tmdb.spec.js:L36`, `:L54` | Covered |
| A refreshed movie shows its date | `e2e/authenticated/admin-movie-form.spec.js:L8` | Covered |
| A movie that has never been refreshed says so | — (L8's pattern accepts this label, but Ready or Not is refreshed) | Not covered |
| The longest-waiting items go first | `supabase/functions/tmdb-refresh/queue.test.ts:L34` | Covered |
| An item becomes due 30 days after its last turn | `supabase/functions/tmdb-refresh/queue.test.ts:L44`, `:L82`, `:L89` | Covered |
| Items that have never had a turn go first | `supabase/functions/tmdb-refresh/queue.test.ts:L53` | Covered |
| Items that have waited equally go movies first | `supabase/functions/tmdb-refresh/queue.test.ts:L69`, `:L115` | Covered |
| The work is spread across a month of hourly runs | `supabase/functions/tmdb-refresh/queue.test.ts:L14` | Covered |
| A very large collection is capped at 50 items a run | `supabase/functions/tmdb-refresh/queue.test.ts:L22` | Covered |
| A changed TMDB rating is picked up | `supabase/functions/tmdb-refresh/refresh.test.ts:L56` | Covered |
| A cast change on TMDB replaces the stored cast | `supabase/functions/tmdb-refresh/refresh.test.ts:L69` | Covered |
| A reordered cast or a changed character name counts as a change | `supabase/functions/tmdb-refresh/refresh.test.ts:L159`, `:L172` | Covered |
| An item TMDB hasn't changed still gets its refreshed date | `supabase/functions/tmdb-refresh/refresh.test.ts:L85` | Covered |
| Admin-owned fields are never overwritten | — (checked by hand: `_work/shipped/actor-identity-tmdb-refresh/step7-manual-check.md`) | Not covered |
| Long-running requests are refreshed too | `supabase/functions/tmdb-refresh/queue.test.ts:L53` (picked only) | Not covered |
| TMDB returns not found | `supabase/functions/tmdb-refresh/refresh.test.ts:L97` | Covered |
| A TMDB server error fails the item the same way | `supabase/functions/tmdb-refresh/refresh.test.ts:L109` | Covered |
| TMDB unexpectedly returns no cast | `supabase/functions/tmdb-refresh/refresh.test.ts:L185` | Covered |
| A TMDB reply missing its rating or cast list fails the item | `supabase/functions/tmdb-refresh/refresh.test.ts:L121`, `:L133`, `:L147` | Covered |
| A rate limit stops the run early | `supabase/functions/tmdb-refresh/refresh.test.ts:L211` (item left untouched; stopping the run is not tested) | Not covered |
| TMDB refusing the job's token stops the run and logs why | `supabase/functions/tmdb-refresh/refresh.test.ts:L222`, `:L234` (item left untouched; run log not tested) | Not covered |
| A run is logged | — (checked by hand: step 7 manual check) | Not covered |
| A run with nothing due is still logged | — (checked by hand: `_work/shipped/actor-identity-tmdb-refresh/step9-evidence.md`) | Not covered (code-derived) |
| Old run-log entries are removed | — (checked by hand: step 9 evidence) | Not covered |
| Only admins can read the run log | — | Not covered (code-derived) |
| A refresh that changes a movie does not notify anyone | — (checked by hand: step 7 function logs) | Not covered |
| A caller with the project's secret key starts a run | `supabase/functions/tmdb-refresh/auth.test.ts:L17`, `:L51` | Covered |
| Anyone else is turned away before a run starts | `supabase/functions/tmdb-refresh/auth.test.ts:L21`, `:L25`, `:L31`, `:L37` | Covered |
| A movie without a TMDB ID is skipped | `supabase/functions/tmdb-refresh/queue.test.ts:L60` | Covered |
| A movie with no cast stays empty without failing | `supabase/functions/tmdb-refresh/refresh.test.ts:L197` | Covered |
| A request withdrawn or fulfilled during a run is not brought back | — | Not covered |
| A run that dies part-way logs its error | — | Not covered (code-derived) |
| A manual run asks for a batch size | — | Not covered (code-derived) |
| A requested batch over 50 is capped | — | Not covered (code-derived) |
| A batch size that isn't a whole number is refused | — | Not covered (code-derived) |

---

## Revision Notes

- 2026-12-18: Initial feature doc from the actor-identity-tmdb-refresh spec and implementation.
  Added from the code, beyond the spec: a refused TMDB token stops the run and is logged, the
  50-item cap, the operator's batch-size override, the secret-key check, admin-only access to the
  run log, and logging of runs that die part-way. The one-time backfill is left out of Behaviors
  because it was a one-off launch step, not standing behavior; it is recorded in the spec and in
  `_work/shipped/actor-identity-tmdb-refresh/plan.md`.
