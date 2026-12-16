# Discovery: User profile URLs

_Discovery record for the `user-profile-urls` increment, shipped 2026-05-15. Converted from ADR 0001 on
2026-12-16; written after the decision, not by `/explore`._

## Problem framing
- Profile routes (`/user/:name`) need a URL parameter that identifies which user's profile to show.
- Profile URLs get shared within the household, so they should be readable.
- The problem in one sentence: choose a stable, shareable identifier for a user in a URL.

## Outcomes sought
- Readable, shareable profile URLs (e.g. `/user/derrik-engel`, not `/user/a3f2...`).
- No schema change for a 4-account app.

## Options considered
- **Supabase UUID.** Stable even if the name changes, but unreadable and unpleasant to share.
- **Slug derived from `display_name` at runtime.** Readable and needs no column. Breaks old links if a
  display name changes.

## Trade-offs & second-order effects
- Collision risk is negligible: there are only 4 manually created accounts, and an admin controls
  display names, so a collision can be avoided by hand.
- Renaming a user changes their URL and breaks old links. Acceptable for a small, known user base.

## Direction
- **Chosen:** derive the slug from `display_name` at runtime
  (`display_name.toLowerCase().replace(/\s+/g, '-')`). No slug column is stored.
- If the app ever grows past this household, adding a slug column to `profiles` is a straightforward
  migration.

## Open questions for /spec
- None. Shipped.
