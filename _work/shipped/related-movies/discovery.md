# Discovery: Related movies

_Discovery record for the `related-movies` increment, shipped 2026-07-10. Converted from ADR 0004 on
2026-12-16; written after the decision, not by `/explore`._

## Problem framing
- A movie detail page should show the other owned movies in the same franchise (e.g. the owned
  *Toy Story* sequels on *Toy Story*'s page).
- TMDB offers `belongs_to_collection` on movie details and a `/collection/{id}` endpoint, but it does not
  know every movie the household considers part of a franchise (a direct-to-video short, a spin-off TMDB
  never grouped in).
- The admin needs to add a movie to an existing franchise, or create a franchise TMDB has no record of.
- The problem in one sentence: group owned movies into franchises, using TMDB where it is right and the
  admin where it is not.

## Outcomes sought
- Joining a movie to a franchise makes it appear on every franchise member's page, and all of them on
  its page.
- No TMDB call when a public visitor opens a detail page.

## Options considered
- **Fetch TMDB's collection endpoint client-side when a detail page loads.** Exposes the TMDB token to
  every anonymous visitor, breaking the rule that TMDB is used only during admin data entry. It also adds
  a runtime dependency, latency and rate-limit risk to the most-visited page.
- **Store the collection ID on each movie at add/edit time and derive siblings from the in-memory movie
  list.** `src/stores/movies.js` already holds every owned movie, so siblings are a synchronous local
  filter.
- **Superseded: a `movie_related` join table for manual links, with related movies computed by graph
  traversal (BFS).** Built first and abandoned. Linking *Toy Story of Terror* to *Toy Story 4* created
  one edge, so editing *Toy Story 4* showed the link but editing *Toy Story 3* did not. The admin's
  mental model is "add this movie to that franchise", not "link this movie to that movie", and a
  pairwise model cannot represent that without more traversal logic.

## Trade-offs & second-order effects
- One mechanism, one admin-form field and one rendering rule, instead of two mechanisms merged at read
  time.
- A synthetic ID means the admin is never blocked on TMDB's data being complete.
- **Accepted cost:** backfilling `tmdb_collection_id` onto the ~2,000 existing movies needed a one-off
  script (`scripts/backfill-collections.mjs`), one TMDB request per movie. The `movie_related` table had
  to be dropped and its rows recreated as shared collection assignments.

## Direction
- **Chosen:** a movie's related list is every other owned movie sharing its `tmdb_collection_id`. No join
  table, no graph traversal.
- `tmdb_collection_id` and `tmdb_collection_name` are captured from `belongs_to_collection` at add/edit
  time. This needs no extra API call; it is already in the movie-details response `useTmdbSearch.js`
  fetches.
- The admin form has one "Collection" field per movie:
  - When assigned, it shows the collection name read-only, with a clear (×) button that nulls both
    fields.
  - When unassigned, it is a search over every distinct collection already in use (deduplicated by
    `tmdb_collection_id`). Selecting one copies its id and name onto the movie.
  - Typing a name with no match offers "Create '\<name\>'", which assigns a synthetic negative ID. Real
    TMDB collection IDs are always positive, so it cannot collide. The new collection then appears as a
    normal option for other movies to join.
- Because a shared value is symmetric, the data model itself makes every member appear on every other
  member's page.

## Open questions for /spec
- None. Shipped.
