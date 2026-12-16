# Discovery: Actor identity by TMDB person ID, kept current by a scheduled TMDB refresh

_Discovery input for `/spec`, produced by `/explore` on 2026-12-16. Scope: heavyweight._
_Source: Notion bug "Actors credits are tied together by image ID, which changes" (High, Post-launch).
Supersedes the direction in `_work/shipped/actor-filmography/discovery.md`._

## Problem framing
- **Who is affected:** anyone using actor pages to find "what else do we own with this actor". The
  page layout is worth keeping; the data behind it is wrong.
- **Observed, not assumed.** Clicking Samara Weaving on *Borderline* showed only *Borderline*, though
  the collection has *Ready or Not* and 7 more of her movies. Measured across all 2,051 movies
  (20,361 credits): 124 actor names are split across 2–3 `profile_path` values, covering 848 credits.
  The worst splits are the most-looked-up actors (Brad Pitt 25 movies / 3 paths, Tom Cruise, Matt
  Damon, Scarlett Johansson, Margot Robbie). It gets worse with every movie added.
- **Root cause:** `profile_path` identifies a headshot, not a person. The shipped actor-filmography
  decision assumed it was stable. TMDB's person `id` arrives in the credits response but is dropped
  (`useTmdbSearch.js`), so no credit has one stored.
- **The problem in one sentence:** actor pages group credits by photo, so one actor ends up split
  across several pages and the feature is too inaccurate to use.

## Outcomes sought
- One actor page per person, listing every owned movie they appear in.
- One headshot per actor. **Relaxed during discovery** to "eventually consistent": brief mismatches
  between refreshes are acceptable.
- Correct for all 2,051 existing movies, not only new additions.

## Evidence gathered
- **Backfill is cheap.** Every movie but *It* (1990) has a `tmdb_id`, and so do all 15 requests. Re-fetching
  TMDB credits for 60 random movies matched 598/599 stored credits to exactly one person by name (1
  ambiguous, 0 unmatched). This undercuts the earlier reason for rejecting person IDs.
- **Stored data is already stale.** In the same sample, 23% of stored headshots differ from TMDB's
  current photo. Against TMDB's current top 10: 52/60 casts identical, 2 reordered, 6 with different
  members (8 actors swapped, e.g. Emma Thompson no longer in *Beauty and the Beast*'s top 10), and 19
  character names reworded.
- **The 1%.** 4 movies have no cast, which is correct (*Flow*, shorts collections). *It* (1990) is a TV
  miniseries with no movie `tmdb_id`. Nothing in the data needs hand-typed actors.
- **Requests last a long time.** 12 of 15 are over 3 months old, the median age is ~7 months, and the
  oldest is from 2026-05. Many are for new or unreleased movies, where TMDB data changes most.
- **Free tier fits, with batching.** The org is on the Supabase Free plan, which must stay free.
  Edge Functions get 500k invocations a month, 150 s wall clock and **2 s CPU per request**; `pg_cron`
  is available but not enabled, and `pg_net` is installed. Parsing every movie in one run would likely
  exceed the CPU limit, so the job works in batches.
- Actor slugs are only built when needed (`MovieCast.vue`) and never stored.

## Options considered
**Identity key**
- **TMDB person ID (chosen).** Stable across photo changes, can't merge two people, and the backfill
  is feasible.
- **Name only, plus a manual override list.** No backfill, but people who share a name get merged and
  photos stay inconsistent. Ruled out once the backfill proved cheap.

**Storage shape**
- **A. `id` inside each `cast_members` jsonb entry (chosen).** Smallest change. Fits the "load all
  movies, match on the client" design. Worse at: name and photo are copied onto every credit.
- **B. `people` table plus a movie-cast join table.** One record per person, but it means rewriting
  the data layer and joining ~20k rows on every load. Only worth it for future per-actor features
  (bios, an actor index).
- **C. Hybrid (jsonb with IDs, plus a small `people` table for headshots).** Not needed once brief
  headshot mismatches were accepted.

**Cast editing**
- **Not editable; always from TMDB (chosen).** Free-text cast editing came in with the 2026-04-07
  "add cast" commit, when cast was only displayed. No documented reason to keep it, and the data has
  no case that needs it.
- TMDB person search to add, remove or reorder: not needed.
- Hand-made actors with generated local IDs: rejected, because it brings back a second identity system.

**Keeping data current**
- **Scheduled Edge Function refresh (chosen).** No effort after setup, and its first pass *is* the
  backfill. Worse at: changes happen silently.
- Manual "refresh from TMDB" button: doesn't scale and still needs a separate backfill.

**Field ownership** (form currently allows editing every TMDB field)
- **(a) The job owns cast and rating only (chosen).** Both are not editable in the form; every other
  field stays the admin's.
- (b) Refresh more fields but skip any edited by hand: needs per-field origin tracking.
- (c) A per-movie lock flag.

**Headshot consistency**
- **Accept brief mismatches (chosen).**
- Choose one photo per person when the app renders (from the most recently refreshed credit): fully
  meets the goal at a small cost on app load.
- `people` table: see C.

**Actor URLs**
- **TMDB style, ID first: `/actor/1372369-samara-weaving` (chosen).** Resolved by the leading ID
  only. The name part is cleaned up (accents and punctuation stripped, like `generateSlug`) and
  redirects to the current name if it's out of date.
- Name first (`samara-weaving-1372369`) to match movie slugs: equally workable; not chosen.
- **Old photo-based URLs show not found (chosen)** rather than falling back to the name.

**Requests**
- **The job refreshes `movie_requests` too (chosen)**, because requests often last months. New
  requests also store person IDs when they're created.
- Backfill once and leave alone: rejected after seeing request ages.

## Trade-offs & second-order effects
- **Silent changes, by design.** No dry run: the first pass applies changes directly (~10% of casts
  change, every rating updates, any past hand edits to cast are lost). Visibility comes from a run log
  table plus a per-movie "last refreshed" date on the edit page. No push notifications.
- **The per-movie refresh timestamp does two jobs:** it picks which movies each batch refreshes, and
  it's the "last refreshed" date shown on the edit page.
- **Stable actor URLs** are a side benefit. Under the old scheme plus a refresh job, URLs would have
  changed every time a photo did.
- **No push spam:** `notify-movie-added` fires on INSERT only, and the job only UPDATEs.
- **Ratings move over time.** Rating sorts and filters shift; that's intended.
- **New infrastructure:** enable `pg_cron`, add the TMDB token as a Supabase secret (it's only
  client-side today), and a third Edge Function, alongside the existing push functions.
- **Docs drift:** CLAUDE.md says TMDB is "used only during admin data entry". The actor-filmography
  discovery doc's direction is superseded.
- **Follow-up opened up:** the same job could later refresh posters, backdrops and trailers. Kept out
  of scope.

## Direction
Chosen: store the TMDB person `id` in each `cast_members` entry and identify actors by it. Cast and
rating are owned by TMDB: removed from manual editing and kept current by a batched, scheduled Supabase
Edge Function that refreshes both `movies` and `movie_requests` and whose first pass is the backfill.
Actor URLs become `/actor/<id>-<name>`, resolved by ID. A run log and a "last refreshed" date give
visibility. Carried by: the backfill proved cheap and nearly lossless, the free tier fits with
batching, and one mechanism fixes existing data, keeps it fresh, and adds the rating refresh the
owner wanted.

## Open questions for /spec
- Refresh schedule and batch size (default assumption: hourly batches, a full pass about once a day)
  and the run log's shape and retention.
- Failure rule details: TMDB 404/429/empty cast must leave existing data unchanged and log the
  failure; does a movie that keeps failing get retried or flagged?
- *It* (1990): no movie `tmdb_id` (TMDB lists it as TV). Skip it, or support a TV id via `/tv/{id}`
  credits (same person IDs)?
- Cast in the add/edit form: hidden entirely, or a read-only preview? Rating likewise.
- How many cast members the job keeps (currently the top 10), and whether cast `order` matters
  beyond array position.
- Should adding a movie set the refresh timestamp right away (it's freshly pulled)?
- Updating CLAUDE.md, CONTEXT.md and the superseded actor-filmography discovery doc.
- Later follow-up: posters, backdrops and trailers through the same job.
