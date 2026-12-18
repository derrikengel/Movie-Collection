# Discovery: Actor filmography

Superseded by `_work/shipped/actor-identity-tmdb-refresh/`: actor pages now resolve by TMDB person ID, not by
headshot (`profile_path`).

_Discovery record for the `actor-filmography` increment, shipped 2026-07-07. Converted from ADR 0003 on
2026-12-16; written after the decision, not by `/explore`._

## Problem framing
- Clicking a cast member should list every owned movie that actor appears in, so the app has to decide
  when two cast credits are "the same actor".
- `movies.cast_members` (jsonb) stores only `{ name, character, profile_path }` per credit. TMDB's person
  ID is never saved: `useTmdbSearch.js` destructures the `/credits` response and drops `id`.
- The problem in one sentence: identify an actor across ~2,000 movies without a person ID.

## Outcomes sought
- An actor page lists all of that actor's owned movies, and only theirs.
- The actor route resolves from the URL alone, with no click context needed.

## Options considered
- **Match by `profile_path`, falling back to exact `name` when there is no photo.** No schema change.
  `profile_path` is TMDB's image reference for one specific person, so collisions are rare.
- **Match by `name` alone.** Simplest, but two real people can share an exact name (a lead and an extra,
  or common names).
- **Add a `tmdb_person_id` to each cast entry going forward.** Needs a migration and a backfill over
  ~2,000 movies to be reliable. Until every row is migrated the name fallback stays, so it narrows the
  edge case rather than removing it, at real cost.

## Trade-offs & second-order effects
- **Accepted risk:** two different people with the same name, where only one has a TMDB photo, merge
  under the name fallback. Judged unlikely enough in a household collection to accept.

## Direction
- **Chosen:** `profile_path` is the primary identity key. Two credits are the same actor if they share a
  non-null `profile_path`; when `profile_path` is null, match by exact `name`.
- The actor slug encodes both: `slugify(name) + '-' + <profile_path fragment>` when a photo exists
  (e.g. `tom-hanks-abc123`), otherwise just `slugify(name)`. This mirrors how movie slugs combine title
  and year to tell remakes apart.

## Open questions for /spec
- None. Shipped.
