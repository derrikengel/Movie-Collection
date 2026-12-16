# Discovery: Push notifications

_Discovery record for the `push-notifications` increment, shipped 2026-06-09. Converted from ADR 0002 on
2026-12-16; written after the decision, not by `/explore`._

## Problem framing
- Family members want to know when a new movie is added to the collection.
- The solution must be free.
- The problem in one sentence: deliver a reliable "new movie added" notification at no cost.

## Outcomes sought
- A notification arrives every time a movie is inserted, whatever happens to the admin's browser after
  the write.
- No new hosting, billing accounts or paid services.

## Options considered
- **DB webhook → Supabase Edge Function, sending Web Push via VAPID (`web-push`).** Fires on the database
  write itself. Free within the hobby tier and deploys alongside the existing database.
- **Client-side trigger from the admin form after submission.** Simple, but delivery is tied to the UI
  flow: if the tab closes or the network drops after the write, the notification is silently skipped.
- **Third-party push service (OneSignal, Firebase Cloud Messaging, etc.).** Adds account management, API
  rate limits and possible cost, with no benefit for 4 users.

## Trade-offs & second-order effects
- VAPID keys are generated once and cannot be rotated without re-subscribing every user.
- iOS Safari support is limited: no notification actions, and basic notifications only work on iOS 16.4+
  when the app is installed as a PWA.
- The Edge Function must be redeployed with the Supabase CLI whenever it changes.
- Browser permission is the only opt-out; there is no in-app toggle. When permission is revoked, the stale
  subscription is deleted on the next failed send.

## Direction
- **Chosen:** a Supabase database webhook on `movies` INSERT triggers an Edge Function that sends Web Push
  directly over VAPID. Pushes are never triggered from the client.
- Notification payload:
  - **title:** "[Title] (Year) added to the movie collection", or "Your request…" for requesters
  - **icon:** TMDB poster (`w300`)
  - **image:** TMDB backdrop (`w1280`), falling back to the poster when there is no backdrop
  - **actions:** "View Details" (opens the movie detail page) and "Watch Now" (opens the primary
    streaming service URL; omitted when the movie has no services). Uses the same service priority as
    `MovieServices.vue`.

## Open questions for /spec
- None. Shipped.
