# Code rules

Conventions are in `.agents/config/conventions.md` § Implementation rules. Review-specific additions:

- Supabase calls destructure `{ data, error }` and handle `error`. Optimistic updates must roll back on
  failure. (PATTERNS.md)
- Admin UI is gated both in the router guard and with `v-if="auth.isAdmin"`, and the matching table
  write must be admin-only in RLS. A client-side check alone is a finding.
- Secrets: only `VITE_*` variables reach the client. `SUPABASE_SERVICE_ROLE_KEY` and
  `VAPID_PRIVATE_KEY` belong only in Edge Functions. Any service-role key in `src/` is a Blocker.
- Profiles are read from `auth.allProfiles`, never queried directly, so the Test Account stays hidden.
- `RouterLink` active class must be passed as `:active-class="s.someClass"` (CSS Modules hashing).
- Do not snapshot `.value` inside a computed object literal (reactive badge bug, CLAUDE.md Known
  Issues 4).
- TMDB image paths are stored bare (`/abc.jpg`) and turned into URLs at render time.
- Domain wording follows `CONTEXT.md` (e.g. never a bare user-facing "Collection" label for related
  movies).
