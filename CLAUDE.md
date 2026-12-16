# Movie Collection App — Claude Code Context

## What This Project Is
A mobile-first PWA for browsing, searching, and filtering a household movie collection (~2,000 titles, a few added each month). 4 family members have accounts with personal lists. The public can browse without an account. Only admins can add/edit movies.

**Production URL:** movies.derrikengel.com
**Hosting:** Cloudflare Pages

---

## Code Style

- **Indentation:** 4 spaces (tab key converts to spaces)
- **Vue files:** `<script>` and `<style>` block contents are indented one level
- **CSS properties:** Alphabetized within each rule block
- **CSS and JS formatting:** Single space between property/key and value — never column-aligned
- **JavaScript:** Single quotes
- **Line length:** Soft limit 110 characters, hard limit 120
- **CSS Units:** Prefer REM units, but use what's most sensible situationally

---

## Tech Stack
| Concern | Choice |
|---|---|
| Framework | Vue 3 (Composition API), no TypeScript |
| Build tool | Vite |
| State management | Pinia |
| Routing | Vue Router (HTML5 history mode) |
| Styling | CSS Modules with `module="s"` on all components |
| Database + Auth | Supabase (Postgres + Supabase Auth) |
| Movie data API | TMDB (free, used only during admin data entry) |
| Fuzzy search | Fuse.js (client-side, searches `title` + `search_keywords`) |
| PWA tooling | vite-plugin-pwa (`injectManifest` strategy, custom `src/sw.js` with Workbox precache + Web Push) |
| YouTube player | @vue-youtube/core (muted autoplay background video) |
| Hosting | Cloudflare Pages |
| Testing | Vitest (unit), Playwright (E2E), Deno test (Edge Functions). See `docs/testing.md` |

---

## Styling Rules
- **Always use CSS Modules** with `<style module="s">` — classes accessed as `s.className`
- **camelCase class names** (not kebab-case) — required for JS property access
- **CSS custom properties** for all design tokens — defined in `src/assets/global.css`
- **Container queries** for component-level responsive layout (not media queries inside components)
- **Media queries** only for global layout concerns (showing/hiding desktop vs mobile nav)
- **Vendor prefixes only when no standard exists** — avoid `-webkit-` etc. unless absolutely necessary
- **All colors in oklch format** — use relative color syntax for opacity variants: `oklch(from var(--blue-950) l c h / 0.5)`

### Design Tokens (from global.css)

```css
/* Primitive color scales — blue/red/green/yellow/purple, steps 50–950 */
/* e.g. --blue-950 (page bg), --blue-200 (body text), --yellow-400 (accent) */
/* Built from shared --l-* (lightness) and --c-* (chroma) scales + per-hue --*-h values */

/* List-specific color ramps (full 50–950 scale) */
--color-watched-*    /* green */
--color-watchlist-*  /* purple */
--color-favorite-*   /* yellow */
--color-ignored-*    /* red */

/* List context pattern — utility classes set --color-list-* to the active ramp */
/* .list-watched / .list-watchlist / .list-favorite / .list-ignored */
/* Components use --color-list-400, --color-list-700, etc. for context-aware coloring */

/* Frosted glass */
--color-bg-frosted              /* blue-800 at 85% opacity */
--color-bg-frosted-subtle       /* blue-950 at 50% opacity */
--color-divider-frosted         /* blue-400 at 10% opacity */
--color-bg-frosted-selected     /* blue-400 at 20% opacity */
--color-bg-frosted-unselected   /* blue-950 at 20% opacity */
--color-frosted-input           /* blue-950 at 50% opacity */
--color-frosted-input-focus     /* blue-950 at 75% opacity */
--bg-frosted-xs/sm/md/lg/xl/2xl/3xl/4xl/5xl/6xl  /* blur() scale */

/* Utility */

/* Service brand tokens (utility classes on container elements) */
/* .svc-fandango / .svc-movies-anywhere / .svc-apple-tv / .svc-youtube / .svc-plex */
/* Each sets --brand-fg, --brand-bg, --btn-bg, --btn-fg */

/* Spacing: --size-0-5, --size-1 through --size-24 (0.25rem base) */
/* Radius: --radius-xs(2px) --radius-sm(4px) --radius-md(6px) --radius-lg(8px) --radius-xl(12px) --radius-2xl(16px) --radius-3xl(24px) --radius-4xl(32px) --radius-full */
/* Typography: --font-sans (futura-pt), --text-2xs through --text-9xl, --font-weight-*, --leading-*, --tracking-* */
/* Layout: --content-width(64rem), --content-padding (responsive: 20px→32px→48px→64px), --tab-bar-height(64px) */
/* Shadows: --shadow-2xs/xs/sm/md/lg/xl/2xl, --text-shadow-2xs/xs/sm/md/lg */
/* Transitions: --transition-fast(150ms), --transition-normal(250ms), --transition-slow(500ms) */
```

---

## Project File Structure
```
src/
├── assets/
│   └── global.css              # CSS layers: reset, tokens, base, utilities, components
├── components/
│   ├── detail/
│   │   ├── MovieActionBar.vue  # action buttons (watched/watchlist/favorite/ignore)
│   │   ├── MovieCast.vue       # cast list
│   │   ├── MovieCommunity.vue  # shows which family members watched/favorited a movie
│   │   ├── MovieHero.vue       # hero banner: YouTube > backdrop > blurred poster
│   │   ├── MovieRequestBar.vue # want-toggle + admin "Add to Collection" (request detail pages)
│   │   └── MovieServices.vue   # streaming services modal
│   ├── filters/
│   │   ├── FilterOptionList.vue   # multi-select option list
│   │   ├── FilterRangeSlider.vue  # dual-handle range slider
│   │   ├── NarrowFilterPanel.vue  # mobile filter
│   │   └── ToggleSwitch.vue       # toggle for watched/ignored modes
│   ├── grid/
│   │   ├── MovieCard.vue       # individual movie card
│   │   └── MovieGrid.vue       # paginated grid (infinite scroll, filter integration)
│   ├── navigation/
│   │   ├── AppHeader.vue       # header with search, sort, filter UI, nav links
│   │   └── NarrowTabBar.vue    # mobile bottom tab bar (hidden on desktop)
│   ├── profile/
│   │   ├── ProfileListCard.vue # list preview card (used in ProfileView)
│   │   └── UserAvatar.vue      # renders a user's chosen avatar
│   ├── requests/
│   │   ├── AddRequest.vue      # popover: TMDB search + submit a movie request
│   │   └── RequestCard.vue     # request grid card (poster, wanters, request/requested toggle)
│   ├── ConfirmDialog.vue       # promise-based confirmation modal (scaffolded, not active yet)
│   └── ToastStack.vue          # renders active toasts
├── composables/
│   ├── useConfirm.js           # wraps confirm store with a promisified request() call
│   ├── useDualSlider.js        # dual-handle range slider logic
│   ├── useListCounts.js        # watchlist + favorites counts from userMovies
│   ├── useMovieActions.js      # list action toggles with toast feedback
│   ├── useMovieForm.js         # admin form state
│   ├── useMovieSubmit.js       # admin form submission (add/edit)
│   ├── usePageTitle.js         # dynamic <title> updates
│   ├── usePushNotifications.js # permission flow, VAPID subscribe/unsubscribe, persists to push_subscriptions
│   ├── useResolvedActor.js     # resolves :actorSlug → canonical actor (by TMDB profile_path) + filmography
│   ├── useResolvedUser.js      # resolves :name route param → profile, notFound state
│   └── useTmdbSearch.js        # TMDB search + selection logic
├── lib/
│   ├── datetime.js             # date utilities (e.g. releaseYear)
│   ├── filterOptions.js        # filter/sort option constants (mpaaGroupOptions, sortOptions, etc.)
│   ├── icons.js                # service icon SVGs keyed by service name
│   ├── movies.js               # movie utility functions
│   ├── supabase.js             # Supabase client (uses VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY)
│   └── tmdb.js                 # TMDB API helpers
├── router/
│   └── index.js                # Vue Router with auth guards + initialized flag
├── stores/
│   ├── auth.js                 # user, profile, allProfiles, isAdmin, displayName; cascades post-login fetches
│   ├── confirm.js              # promise-based confirmation dialog state
│   ├── filters.js              # filter + sort state, filteredMovies, URL sync
│   ├── movies.js               # fetchMovies(), movies[], loading, Fuse.js search index
│   ├── navContext.js           # source list tracking for back navigation
│   ├── requestFilters.js       # filter/sort state for RequestsView (by user, search, sort)
│   ├── requests.js             # movie_requests + request_wants: addRequest, toggleWant, removeRequest
│   ├── toast.js                # toast queue (max 3 visible, auto-dismiss after 3s)
│   └── userMovies.js           # user list store: optimistic upserts + rollback
├── test/
│   └── mockSupabase.js         # shared Supabase client mock for unit tests (queueResponse)
└── views/
    ├── ActorView.vue           # filmography page for :actorSlug (public)
    ├── HomeView.vue            # main browse/search/filter page
    ├── LoginView.vue           # login form
    ├── MovieDetailView.vue     # movie or request detail (route.meta.isRequest branches behavior)
    ├── ProfileView.vue         # user dashboard: list previews, avatar picker, sign out
    ├── RequestsView.vue        # grid of pending movie requests, filterable by user
    ├── StyleGuideView.vue      # color palette reference (requiresAdmin)
    ├── admin/
    │   └── MovieFormView.vue   # combined Add + Edit form (mode detected by route param)
    └── lists/
        ├── FavoritesView.vue
        ├── IgnoredView.vue
        ├── WatchedView.vue
        └── WatchlistView.vue
```

Tests sit outside this tree as well: unit tests in `__tests__/` folders next to the code they cover
(e.g. `src/lib/__tests__/movies.spec.js`), Playwright specs in `e2e/` (signed-in flows in
`e2e/authenticated/`), and Edge Function tests as `*.test.ts` beside each function. Runbook:
`docs/testing.md`.

---

## Routes
```
/                      → HomeView (public)
/login                 → LoginView (public)
/actor/:actorSlug      → ActorView (public, filmography page)
/:slug                 → MovieDetailView (public, e.g. /speak-no-evil-2024)
/user/:name            → ProfileView (requiresAuth)
/user/:name/watchlist  → WatchlistView (requiresAuth)
/user/:name/watched    → WatchedView (requiresAuth)
/user/:name/favorites  → FavoritesView (requiresAuth)
/user/:name/ignored    → IgnoredView (requiresAuth)
/styleguide            → StyleGuideView (requiresAdmin)
/admin/add             → MovieFormView (requiresAdmin; accepts ?requestId= to fulfill a request)
/admin/edit/:slug      → MovieFormView (requiresAdmin)
/requests              → RequestsView (requiresAuth)
/requests/:slug        → MovieDetailView, isRequest route meta (requiresAuth, e.g. /requests/sinners-2025)
```

---

## Key Architecture Decisions

### Data Flow
- On app init: single Supabase query fetches all `movies` + joined `movie_services`. Stored in Pinia. Fuse.js index built from this data.
- On login: `auth.init()` cascades to fetch `user_movies`, `allProfiles`, and `movie_requests` (+ joined `request_wants`) for the authenticated session.
- User list toggles (watchlist/watched/favorite/ignored): optimistic local update first, then Supabase upsert. Rollback on failure.
- Request toggles (`toggleWant`): optimistic; removing the last want deletes the `movie_requests` row.
- Admin add/edit: TMDB API calls in the form. On submit, write to Supabase, update local store without full refetch. Fulfilling a request (`?requestId=`) also deletes the request row.
- New movie / request activity trigger Supabase DB webhooks → Edge Functions → Web Push (see Edge Functions section below).
- No localStorage caching. Fresh fetch each session.

### Authentication
- 4 manually-created Supabase accounts. No public sign-up.
- `is_admin` flag on `profiles` table determines admin access.
- RLS policies enforce access at the database level (public read on movies, admin-only writes, user-scoped user_movies).

### CSS Modules + `backdrop-filter` Gotcha
**Critical:** Elements using `backdrop-filter` create a new stacking context that traps `position: fixed` children. Always use `<Teleport to="body">` for modals and overlays that need to escape their parent. This affects:
- Filter panel in `AppHeader.vue` / `NarrowFilterPanel.vue`
- Services modal in `MovieServices.vue`
- Any future modals/overlays

### MovieHero Background Tiers
1. Trailer exists → muted autoplaying YouTube via `@vue-youtube/core` (requires `app.use(createManager())` in main.js)
2. No trailer → backdrop image from TMDB
3. Neither → poster scaled up + heavily blurred as abstract color fill

### Bottom Bar on Movie Detail
- Sticky bottom bar with 5 slots: Watched · Watchlist · Play (center, elevated, amber) · Favorite · Ignore
- Play button opens a modal showing all streaming service links + disc format
- List buttons: active for logged-in users, greyed + tap-to-login-prompt for guests
- Both the bottom bar AND the mobile tab bar are visible on mobile detail pages — detail bar sits above tab bar

---

## Environment Variables

### Client (`.env.local` + Cloudflare Pages)
```
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_TMDB_TOKEN
VITE_VAPID_PUBLIC_KEY
VITE_TEST_PROFILE_ID    # the Test Account's profiles.id, hidden from other users (CONTEXT.md, Accounts)
```

### E2E only (local `.env`, never in Cloudflare or the repo)
```
E2E_TEST_EMAIL
E2E_TEST_PASSWORD
```

### Supabase Edge Functions only (set via `supabase secrets`, not client-visible)
```
SUPABASE_SERVICE_ROLE_KEY
VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY
VAPID_SUBJECT
MY_USER_ID          # recipient of notify-request-activity pushes
```

---

## Database Schema Summary

### `movies`
`id, tmdb_id, title, slug, search_keywords, release_date (date), runtime_minutes, description, genres (text[]), mpaa_rating, tmdb_rating, poster_path, backdrop_path, trailer_youtube_id, disc_format, notes, acquired_at, cast_members (jsonb)`

### `movie_services`
`id, movie_id, service, quality, url`
Services: `fandango_at_home`, `apple_tv`, `youtube`, `plex`, `movies_anywhere`

### `user_movies`
`id, user_id, movie_id, watchlist, watched, favorite, ignored, updated_at, watchlist_added_at, watched_at, favorited_at, ignored_at`

### `profiles`
`id, display_name, is_admin, avatar`

### `push_subscriptions`
`id, user_id, subscription (jsonb), created_at`

### `movie_requests`
`id, tmdb_id, slug, title, release_date, runtime_minutes, description, genres, mpaa_rating, tmdb_rating, poster_path, backdrop_path, trailer_youtube_id, cast_members (jsonb), created_at`
A pending request for a movie not yet in the collection. Deleted once every want is withdrawn, or once an admin fulfills it (adds the movie and removes the request).

### `request_wants`
`id, request_id, user_id, created_at`
One row per user wanting a given request. `movie_requests` always has ≥1 want — the last one removed deletes the request.

---

## Supabase Edge Functions (`supabase/functions/`)
Both use VAPID Web Push (`web-push` library) against rows in `push_subscriptions`, and delete subscriptions that come back 404/410.

- **`notify-movie-added`** — triggered by a DB webhook on `movies` INSERT. Cross-references `movie_requests`/`request_wants` by `tmdb_id` to personalize the push ("Your Requested Movie Added" vs "New Movie Added") and fans out to all subscriptions.
- **`notify-request-activity`** — triggered by a DB webhook on `request_wants` INSERT. Sends only to the hardcoded `MY_USER_ID` recipient, skips self-triggered notifications, and distinguishes "New Request" vs "Request Update" (someone joined an existing want).

See `_work/shipped/push-notifications/discovery.md` for the design rationale.

Testable logic goes in a plain sibling module (e.g. `notify-request-activity/message.ts`) that
`index.ts` imports, with a `*.test.ts` beside it, because `index.ts` reads secrets and calls
`Deno.serve` as soon as it loads. Changing a function in the repo does not deploy it.

---

## TMDB Integration
- Search: `GET /3/search/movie`
- On select, parallel fetch: `/movie/{id}`, `/movie/{id}/release_dates` (MPAA cert), `/movie/{id}/videos` (trailer)
- Store only the path (e.g. `/abc123.jpg`), construct URLs at render time:
  - Poster: `https://image.tmdb.org/t/p/w300{poster_path}`
  - Backdrop: `https://image.tmdb.org/t/p/w1280{backdrop_path}`
  - YouTube: `https://img.youtube.com/vi/{id}/...`

---

## Filtering & Sorting (filters.js store)
- **Genre:** multi-select, AND logic
- **MPAA:** grouped (Family=G/PG, Teens=PG-13/TV-14, Mature=R/NC-17/TV-MA, Unrated=NR/null)
- **Year, Runtime, TMDB Rating:** min/max number inputs with dynamic bounds
- **Watched:** fade (default) / show / hide
- **Ignored:** hide (default) / show
- **Sort:** acquired-desc (default), acquired-asc, title-asc, title-desc, year-desc, year-asc, rating-desc, rating-asc
- All filter state syncs to URL query params bidirectionally
- `visibleMovies` computed = filteredMovies with watched-hide applied
- `isWatchedFaded(movie)` returns true when watchedMode=fade and movie is watched
- `setBase(movies)` — restricts the filter pool to a subset; `MovieGrid` calls this on mount with its `movies` prop (used by list views to scope filtering to e.g. only favorited movies)
- `setDefaults(options)` — lets individual views override initial filter state on mount

---

## What's Built
- ✅ Supabase project, tables, RLS policies, 4 user accounts
- ✅ Cloudflare Pages + dev subdomain, production domain live
- ✅ Vue 3 + Vite + Pinia + Vue Router scaffolded
- ✅ All stores: auth, movies, userMovies, filters, requests, requestFilters, toast, navContext, confirm
- ✅ App.vue with frosted glass header + desktop nav
- ✅ AppHeader.vue with embedded filter UI, search, sort, nav links
- ✅ NarrowTabBar.vue (mobile bottom nav, hidden on desktop)
- ✅ HomeView with filter UI + movie grid (faded watched movies)
- ✅ MovieGrid.vue (infinite scroll, filter integration via setBase)
- ✅ MovieHero.vue (YouTube autoplay > backdrop > blurred poster)
- ✅ MovieDetailView.vue with sticky action bar + services modal (movie mode) or MovieRequestBar (request mode)
- ✅ ActorView.vue (filmography by actor, matched via TMDB profile_path)
- ✅ MovieFormView.vue (combined Add + Edit, TMDB search + auto-populate, fulfills requests via `?requestId=`)
- ✅ ProfileView.vue (user dashboard: list previews, avatar picker, sign out)
- ✅ WatchlistView, WatchedView, FavoritesView, IgnoredView (functional with filtering, infinite scroll, empty states)
- ✅ RequestsView.vue + AddRequest.vue + RequestCard.vue (request a movie, see who else wants it)
- ✅ LoginView.vue
- ✅ Toast notification system (ToastStack + toast store)
- ✅ StyleGuideView (color palette reference for admins)
- ✅ PWA manifest + custom service worker (`vite-plugin-pwa` injectManifest + `src/sw.js`, installable)
- ✅ Push notifications (Supabase Edge Functions + VAPID) — new movie added, request fulfilled, request activity
- ✅ Test harness: Vitest, Playwright with a signed-in Test Account, Deno tests for Edge Functions
  (`docs/testing.md`). Coverage is thin so far: one example per layer

## What's Not Built Yet
- ⬜ Loading states, error handling, empty states (polish pass)

---

## Known Issues / Things to Watch For
1. **`backdrop-filter` + `position: fixed`** — always use `<Teleport to="body">` for overlays
2. **`@vue-youtube/core` requires `app.use(createManager())`** in `main.js` — already done, but don't remove it
3. **CSS Modules active-class on RouterLink** — Vue Router's `:active-class` prop accepts a string, but with CSS Modules the hashed class name must be passed dynamically. Pattern: `:active-class="s.navLinkActive"`
4. **Reactive badge values in computed arrays** — don't snapshot `.value` inside a computed object literal. Either inline the filter expression directly or use the ref itself and access `.value` in the template.

---

## Agent workflow

This project uses the cantrip toolkit (`.claude/skills/`, configured in `.agents/config/`).

- **Glossary:** `CONTEXT.md`. Use its terms for domain concepts.
- **Decisions:** each increment's `discovery.md`, archived under `_work/shipped/<slug>/`. Read the ones
  for the area you're changing and flag any contradiction. No ADRs; don't create `docs/adr/`.
- **Task board:** the Notion database **Movie Site**
  (https://app.notion.com/p/cfc038572406838db498816180514a19), not GitHub Issues.
