# Spec for ignored-search-matches

> This spec captures initial requirements and design rationale. For **current system
> behavior**, see the doc named on the **Work type** line below — a new feature doc for a new
> capability, an existing feature doc for a change, or a `docs/` runbook for a fix.

branch: master (this project commits directly to `master`; see `.agents/config/conventions.md`)
design reference (if any): none. The tile sits in the home page's movie grid, beside `MovieCard`

**Work type**: new-capability
**Feature doc**: `_features/collection-browsing.md`
<!--
  The area is browsing and searching the collection on the home page. It has no feature doc yet,
  so this increment creates it at area level, covering only what this increment establishes. The
  existing search, filter and sort behavior is doc debt, to be backfilled with /feature's
  from-code mode.
-->

## Summary

When a signed-in household member searches the collection, any movies on their Ignored list are
hidden from the results by default. They can forget a movie is ignored, see no match, and decide
they don't own it. This adds one last tile at the end of the search results, such as
"+3 ignored movies", when ignored movies also match the search. Tapping it opens their own Ignored
list with the same search already applied, so they can see the movies there.

## Functional Requirements

- On the home page, when a signed-in member has entered a search and ignored movies are hidden
  (the default), count that member's ignored movies that match the search and the other active
  filters (genre, rating group, year range, runtime range).
- When that count is 1 or more, show a tile as the last item in the grid reading
  "+N ignored movies", or "+1 ignored movie" for one.
- The tile links to the member's own Ignored list (`/user/<their-name>/ignored`) with the same
  search and the same other filters applied. That list should then show exactly the N movies the
  tile counted.
- The tile appears even when nothing else matches. In that case it sits with (or replaces) the
  "No movies match your filters." message, because this is the case the feature is for.
- The tile comes after the last movie in the results. With infinite scroll it appears only once
  every result has loaded, never between pages.
- The tile is visibly not a movie: no poster and a quieter style, but still a clear link, and it
  fits the grid's layout.
- No tile when:
  - nobody is signed in (guests have no Ignored list)
  - no search is entered (filters alone don't show it)
  - ignored movies are already shown (`Ignored: show`), since they're in the grid already
  - none of the member's ignored movies match
- The count stays current: it updates as the search text or filters change, and when the member
  ignores or un-ignores a movie.

## Possible Edge Cases

- The only matches are ignored. The grid has no movies, so the tile must still show (see
  Functional Requirements).
- A watched movie that's also ignored, with Watched set to hide on the home page. The Ignored list
  shows watched movies by default and the link doesn't carry the watched setting, so the movie is
  counted. Watched mode never changes the count.
- The search is whitespace only. That counts as no search, so no tile.
- A sort is applied on the home page. Sort doesn't change the count, and the link doesn't need to
  carry it. The Ignored list keeps its own default sort, "Recently Ignored".
- The member un-ignores a movie in another tab or on its detail page and comes back. The count
  reflects the current Ignored list.
- Search matching is fuzzy, so the count has to use the same matching the home page uses.
  Otherwise the tile could say 3 and the Ignored list show 2.
- Profile data hasn't loaded yet, so the member's name for the URL isn't known. No tile until it
  is, and never a broken link.

## Acceptance Criteria

- A signed-in member who searches on the home page sees a last tile counting their ignored movies
  that match the search and filters, when there are any.
- The tile reads "+1 ignored movie" for one and "+N ignored movies" for more.
- Tapping the tile opens the member's own Ignored list with the same search and filters, showing
  the same movies the tile counted.
- The tile shows even when no unignored movie matches.
- The tile never shows to guests, without a search, when ignored movies are already shown, or when
  no ignored movie matches.
- The tile always comes last, after every result has loaded.

## Scenarios (Draft)

Draft BDD scenarios derived from the acceptance criteria using Example Mapping. Each Rule maps
to an acceptance criterion; scenarios use concrete examples. These get verified and refined
after implementation — the feature doc holds the verified version.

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
  And Derrik has ignored "Cats" (2019)
  When Derrik searches the collection for "cats"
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

### Rule: The tile shows even when nothing else matches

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

## Open Questions

- **Search only, or search and filters?** The request says "the same search keywords". This spec
  also counts and carries the other filters (genre, rating, year, runtime), so the tile's number
  always matches what the Ignored list shows. The other way: count and carry only the search, and
  ignore the filters. Confirm.
- **Home page only?** The actor page and the Watchlist, Watched and Favorites lists also hide
  ignored movies by default. This spec limits the tile to the home page, where the problem was
  seen. Should the actor page get it too?
- **Exact wording.** "+3 ignored movies" as requested. Should the tile add a hint like "View in
  Ignored"?
- **Empty-results layout.** When nothing else matches, should the tile sit under the
  "No movies match your filters." message, or should the message change (for example, "No movies
  match, but 1 ignored movie does")?

## Testing Guidelines

Meaningful tests for the cases below, without going too heavy:

- Unit: counting the member's ignored movies that match a search and filters. Cover some matches,
  none, other members' ignored movies not counted, filters narrowing the count, and whitespace-only
  search. Use the same fuzzy search the home page uses.
- Unit: the wording, singular and plural.
- Unit: the link carries the search and filters and targets the signed-in member's own Ignored
  list.
- E2E (signed-in Test Account): ignore a movie, search for it on the home page, see the tile, tap
  it, land on the Ignored list showing that movie with the search filled in. Un-ignore it
  afterwards to clean up.
- E2E (guest): searching shows no tile.
