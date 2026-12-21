# Feature: Collection Browsing

Anyone can browse and search the household's movie collection on the home page, with filters and
sort. A signed-in household member's ignored movies are hidden by default. When a search also
matches some of those ignored movies, the last tile in the results says how many there are and
opens the member's Ignored list with the same search.

> This doc currently covers only the ignored-matches tile. Existing search, filter and sort
> behavior is undocumented; backfill it with `/feature`'s from-code mode.

**Source**: `_work/shipped/ignored-search-matches/spec.md`
**Last verified**: 2026-12-21

---

## Increments

- [x] 2026-12-21 — Ignored movies tile in search results (`_work/shipped/ignored-search-matches/spec.md`)
- [ ] Backfill existing search, filter and sort behavior (no spec yet)

---

## Behaviors

### Rule: A search lists how many of the member's ignored movies also match

```scenario
Scenario: Some matches are ignored
  Given Derrik is signed in
  And the collection has "Saw", "Saw II", "Saw III" and "Saw IV"
  And Derrik has ignored "Saw II", "Saw III" and "Saw IV"
  When Derrik searches the collection for "saw"
  Then the results show "Saw"
  And the last tile reads "+3 ignored movies"
```

```scenario
Scenario: One match is ignored
  Given Derrik is signed in
  And the collection has "Saw", "Saw II", "Saw III" and "Saw IV"
  And Derrik has ignored only "Saw II"
  When Derrik searches the collection for "saw"
  Then the last tile reads "+1 ignored movie"
```

```scenario
Scenario: The other active filters narrow the count too
  Given Derrik is signed in
  And Derrik has ignored "Saw II" (rated R) and "Seesaw Sam" (rated PG)
  And the Mature rating filter is on
  When Derrik searches the collection for "saw"
  Then the last tile reads "+1 ignored movie"
```

### Rule: When only ignored movies match, the tile replaces the "no match" message

```scenario
Scenario: Every match is ignored
  Given Derrik is signed in
  And "Cats" (2019) is the only movie matching "cats"
  And Derrik has ignored "Cats"
  When Derrik searches the collection for "cats"
  Then Derrik sees a tile reading "1 ignored movie", with no plus, as the only result
  And Derrik does not see the "No movies match your filters." message
```

### Rule: The tile opens the member's own Ignored list with the same search

```scenario
Scenario: Following the tile to the Ignored list
  Given Derrik is signed in
  And Derrik has ignored "Saw II", "Saw III" and "Saw IV"
  And Derrik has searched the collection for "saw"
  When Derrik taps "+3 ignored movies"
  Then Derrik is on Derrik's Ignored list
  And the search reads "saw"
  And the list shows "Saw II", "Saw III" and "Saw IV"
```

```scenario
Scenario: Filters carry over to the Ignored list
  Given Derrik is signed in
  And Derrik has searched the collection for "saw" with the Mature rating filter on
  When Derrik taps the ignored movies tile
  Then Derrik's Ignored list has the search "saw" and the Mature rating filter on
```

### Rule: The tile only shows when ignored matches are hidden from a signed-in member's search

```scenario
Scenario: A guest searches
  Given nobody is signed in
  When a guest searches the collection for "saw"
  Then no ignored movies tile shows
```

```scenario
Scenario: No search entered
  Given Derrik is signed in
  And Derrik has ignored 40 movies
  When Derrik browses the collection with only the Horror genre filter on
  Then no ignored movies tile shows
```

```scenario
Scenario: Ignored movies are already shown
  Given Derrik is signed in
  And Derrik has ignored "Saw II"
  And Derrik has set Ignored to show
  When Derrik searches the collection for "saw"
  Then "Saw II" appears in the results
  And no ignored movies tile shows
```

```scenario
Scenario: No ignored movie matches
  Given Derrik is signed in
  And none of Derrik's ignored movies match "toy story"
  When Derrik searches the collection for "toy story"
  Then no ignored movies tile shows
```

```scenario
Scenario: Another member's ignored movies don't count
  Given Derrik is signed in
  And Jen has ignored "Saw II" but Derrik has not
  When Derrik searches the collection for "saw"
  Then "Saw II" appears in the results
  And no ignored movies tile shows
```

### Rule: The tile appears only on the home page

```scenario
Scenario: Searching a list or an actor's films
  Given Derrik is signed in
  And Derrik has ignored "Saw II" and has it on Derrik's Watchlist
  When Derrik searches Derrik's Watchlist for "saw"
  Then no ignored movies tile shows
  And searching an actor's films for "saw" shows no ignored movies tile either
```

### Rule: The tile comes last, after every result

```scenario
Scenario: A long result list loads in pages
  Given Derrik is signed in
  And 150 unignored movies and 2 ignored movies match "the"
  When Derrik searches the collection for "the"
  Then the ignored movies tile does not show after the first 100 movies
  And after scrolling to the end, the tile reading "+2 ignored movies" follows the 150th movie
```

### Rule: The count keeps up with changes

```scenario
Scenario: Un-ignoring a movie updates the count
  Given Derrik is signed in
  And Derrik has searched for "saw" and sees "+3 ignored movies"
  When Derrik un-ignores "Saw II" and returns to the search
  Then "Saw II" appears in the results
  And the last tile reads "+2 ignored movies"
```

---

## Edge Cases

### Rule: The count matches the Ignored list, whatever the home page's watched setting

```scenario
Scenario: A watched, ignored movie still counts when watched movies are hidden
  Given Derrik is signed in
  And Derrik has ignored "Saw II" and "Saw III"
  And Derrik has also watched "Saw II"
  And Derrik has set Watched to hide
  When Derrik searches the collection for "saw"
  Then the last tile reads "+2 ignored movies"
```

---

## Test Coverage

| Scenario | Test File | Status |
|----------|-----------|--------|
| Some matches are ignored | `src/stores/__tests__/filters.spec.js:L46`, `src/components/grid/__tests__/IgnoredMatchesCard.spec.js:L24` | Covered |
| One match is ignored | `src/stores/__tests__/filters.spec.js:L77`, `src/components/grid/__tests__/IgnoredMatchesCard.spec.js:L30` | Covered |
| The other active filters narrow the count too | `src/stores/__tests__/filters.spec.js:L105` | Covered |
| Every match is ignored | `e2e/authenticated/ignored-search-matches.spec.js:L49`, `src/components/grid/__tests__/IgnoredMatchesCard.spec.js:L36` | Covered |
| Following the tile to the Ignored list | `e2e/authenticated/ignored-search-matches.spec.js:L49` | Covered |
| Filters carry over to the Ignored list | `src/stores/__tests__/filters.spec.js:L144`, `src/components/grid/__tests__/IgnoredMatchesCard.spec.js:L42` | Covered |
| A guest searches | `e2e/ignored-search-matches.spec.js:L6`, `src/stores/__tests__/filters.spec.js:L93` | Covered |
| No search entered | `src/stores/__tests__/filters.spec.js:L56` | Covered |
| Ignored movies are already shown | `src/stores/__tests__/filters.spec.js:L66` | Covered |
| No ignored movie matches | — | Not covered |
| Another member's ignored movies don't count | `src/stores/__tests__/filters.spec.js:L77` | Covered |
| Searching a list or an actor's films | — | Not covered |
| A long result list loads in pages | — | Not covered |
| Un-ignoring a movie updates the count | — | Not covered |
| A watched, ignored movie still counts when watched movies are hidden | `src/stores/__tests__/filters.spec.js:L119` | Covered |

The unit tests prove the count and the tile's wording separately; the E2E test proves them together
for one movie. "Searching a list or an actor's films" was checked by hand on 2026-12-21 (the
Watchlist and an actor page showed no tile), but no automated test asserts it.

---

## Revision Notes

- 2026-12-21: Draft scenarios from initial spec
- 2026-12-21: Verified against the implementation. "Every match is ignored" now has the tile replace
  the "No movies match" message and drop its plus, a change made in review. "One match is ignored"
  uses a search with other results, since a lone match is the no-plus case. Added "Searching a list or
  an actor's films" and the watched-and-ignored edge case. Filled in test coverage and removed the
  Draft banner.
