# Movie Collection — Domain Context

## Related Movies

**Related Movies**
Other owned movies shown on a movie's public detail page because they belong to the same franchise. The public heading prefers the specific franchise name (e.g. "The Toy Story Collection") when one is set, falling back to a generic "Related Movies" label otherwise — it never displays a bare, unqualified "Collection" label, since the app itself is already "Movie Collection" (the whole household library) and that word alone would be ambiguous. The admin form's field for assigning this is labeled "Collection" (matching TMDB's own terminology for the concept); that's an admin-only label with clear context, not user-facing prose.

**Franchise (`tmdb_collection_id` / `tmdb_collection_name`)**
The single grouping a movie belongs to. Usually captured automatically at admin add/edit time from TMDB's `belongs_to_collection` field (no extra API call — already present in the movie-details response). Owned siblings sharing the same `tmdb_collection_id` are derived locally from the already-loaded movie list; TMDB's collection-detail endpoint is never called at page-render time. An admin can also assign a movie into any existing franchise directly (searchable in the admin form by name, across every franchise already in use by an owned movie) — this is how a movie TMDB didn't group correctly (e.g. a spin-off short) gets added to the right franchise, since it becomes a sibling of every other member the moment it shares that ID. An admin can also invent a franchise TMDB has no record of at all, which gets a synthetic ID (negative, so it can never collide with a real TMDB collection ID) and becomes a normal joinable option for future movies. Clearing a movie's franchise (the × button in the admin form) removes it from the group entirely.

## Accounts

**Test Account**
The single, permanent Supabase Auth account + `profiles` row used to run automated E2E tests (see `e2e/`). It is a real, functioning account — it can log in and use every feature exactly like a household member — but its profile must never be visible to or discoverable by any other signed-in user. This is a one-time-only construct: the household intentionally maintains exactly one, never expects to need a second, and explicitly rejected a general "service/test account" schema concept in favor of a single hardcoded exclusion.

It is permanently `is_admin = true`, so the same one account covers both regular-user and admin E2E flows (list toggles, requests, and admin add/edit movie tests all run as this one identity). Its `profiles` display name is "E2E Test". Its login lives only in local `.env` (`E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD`); see `docs/testing.md`. Accepted tradeoff: there is no E2E coverage for "a logged-in, non-admin user is denied an admin route" specifically — only the logged-out case is covered (`e2e/router-guards.spec.js`) — since that's an intentionally deferred gap, not an oversight, given the guard's boolean check (`!auth.isAdmin`) doesn't meaningfully differ between the two circumstances.

**Hidden (from `allProfiles`)**
The Test Account's profile is hidden when its id matches the `VITE_TEST_PROFILE_ID` env var, checked once in `fetchAllProfiles()` (`src/stores/auth.js`) — the single source every other feature reads from (profile pages, movie-detail "wants/watched" rows, the requests filter, etc.), so filtering there covers all of them. A single-value var, not a list — there is intentionally only ever one Test Account, so a list shape would misrepresent the domain. Hidden means invisible to every other account but still visible to itself, so the Test Account's own profile page, avatar picker, and lists keep working normally when it's signed in.

## Push Notifications

**Push Subscription**
A browser-generated endpoint + cryptographic keys stored as a JSON blob in the `push_subscriptions` table. Scoped to one user + device pair. Created when the user grants notification permission via the browser prompt. Managed entirely through browser settings — there is no in-app toggle. Stale subscriptions (browser permission revoked) are automatically removed from the table when the Edge Function receives a 404 or 410 response on send.

**VAPID**
A public/private key pair used to authenticate Web Push sends. The public key (`VITE_VAPID_PUBLIC_KEY`) is exposed to the client and embedded in each push subscription. The private key (`VAPID_PRIVATE_KEY`) lives only in the Edge Function environment and is never sent to the browser.

**Notification trigger**
Always initiated server-side via a Supabase DB webhook on `movies INSERT` → the `notify-movie-added` Edge Function. Never client-initiated. This ensures all subscribers are notified regardless of who added the movie or whether the admin's browser is still open.

**Requester**
A user who added a "want" to a movie request (via `request_wants`) before the movie was added to the collection. Requesters receive a personalized notification variant: "Your request [Title] ([Year]) added to the movie collection." All other subscribers receive the standard variant.

**Request notification**
Unlike the movie-added notification (broadcast to all subscribers), this notifies a single hardcoded recipient only — not derived from `is_admin` or any other profile flag. Triggered by a DB webhook on `request_wants INSERT` (not `movie_requests INSERT`) because every request — new or joined — always produces a `request_wants` row: the creator's own initial want is inserted immediately after the `movie_requests` row. The Edge Function counts existing wants for that `request_id` to tell the two cases apart: count of 1 means this want *is* the request's creation ("New Request"), count greater than 1 means someone joined an existing request ("Request Update"). Self-triggered activity (acting user_id matches the hardcoded recipient) is suppressed — the recipient doesn't need a push for their own action.

## Actors

**Actor**
A person credited in a movie's cast, identified by TMDB's person ID (the `id` on each `cast_members` entry). An actor page lives at `/actor/<id>-<name>`. The ID decides which actor it is; the name part is only for reading and is corrected in place when it doesn't match. The page lists every owned movie whose cast includes that ID; requests are not included. Its name and headshot come from the credit on the most recently refreshed movie, so a changed TMDB photo or spelling updates one page rather than splitting the actor across several. A cast member with no ID (a movie with no `tmdb_id`, such as *It*, 1990) shows as a plain card with no link.

**TMDB refresh**
The scheduled re-pull of cast and TMDB rating from TMDB for every movie and request with a `tmdb_id`, done by the `tmdb-refresh` Edge Function. Each item gets a turn about once a month; a small batch runs every hour so the work is spread out. Once a movie or request exists, the refresh owns its cast and rating: the admin form doesn't edit either. An item's *last refreshed* date (`tmdb_refreshed_at`) changes only when a turn succeeds; a failed turn still counts as its turn (`tmdb_refresh_attempted_at`), so one broken item can't hold up the queue. Every run is logged in `tmdb_refresh_runs` for 90 days.

## Movies Anywhere reconciliation

**Movies Anywhere reconciliation**
The admin's check of which owned movies gained or lost Movies Anywhere. It reads the newest export of the household's own Movies Anywhere account (a `<YYYYMMDD>_macatalog` sheet in the admin's Drive), matches each entry to a movie in the collection, and lists the issues to fix: Add to Movies Anywhere, Quality changed, Possibly removed, Missing link, Not in the collection, and Awaiting review. It runs on the admin's computer (`scripts/ma-reconcile/`), driven by Claude Code with the `ma-reconcile` skill, and never changes a movie: every fix happens by hand in the admin form. Each match decision is remembered in `ma_matches`, so an uncertain match is asked about once. An entry can match only one movie, but several entries (editions such as "Step Brothers" and "Step Brothers (Unrated)") can match the same movie, which counts as on Movies Anywhere in its best quality (4K > HD > SD).

**Master sheet**
The one ongoing Google Sheet every reconciliation updates, owned by the admin. Each issue kind has its own tab (Add to MA, Quality changed, Missing link, Possibly removed, Not in collection, Awaiting review) with only the columns its fix needs, and one row per issue, identified by a hidden Key (issue kind plus movie or Content ID), so sorting and filtering never confuse a run. A run adds new issues at the bottom of their tab, refreshes ones still found, marks gone ones fixed, and unticks a ticked row whose issue is still found ("still found"); it never deletes or moves a row. Each issue tab opens on its to-do rows: a run hides its ticked and fixed rows. The `Everything` tab, rewritten by each run, holds every row of every issue tab with its history, and shows each row's tick and Note live from its issue tab. A `Summary` tab holds the latest run's counts, with a link to each issue tab.

**Ignore**
A remembered answer that an export entry is not a movie in the collection and should stop being listed, for example a movie the household owns on Movies Anywhere but doesn't want in the collection. It is stored as an `ma_matches` row with verdict `ignore`. Not the same as a user's Ignored list (`user_movies.ignored`), which hides a movie from that user's browsing.
