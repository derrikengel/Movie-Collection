# Spec for movies-anywhere-logo-watch-options

> This spec captures initial requirements and design rationale. For **current system
> behavior**, see the doc named on the **Work type** line below — a new feature doc for a new
> capability, an existing feature doc for a change, or a `docs/` runbook for a fix.

branch: master (per `.agents/config/conventions.md`, work is committed directly to `master`)
design reference (if any): `src/components/detail/MovieServices.vue`, the "Other watch options" button
task: [Incorporate MA logo into movie details somewhere](https://app.notion.com/p/438038572406809f8900db23698f78c0)

**Work type**: change-to watch-options
**Feature doc**: watch-options

<!--
  The watch options area (the "Watch Now" button, the "Other watch options" button and the
  Watch Options modal on a movie detail page) already exists but has no feature doc yet.
  This increment changes that existing capability, so it is change-to, not new-capability.
  The bug fix folded in here changes standing behavior of the same area (when the button
  appears), so it belongs in the same doc rather than making this fix-infra.
  The doc is named at area level, `_features/watch-options.md`; /plan or /feature should
  create it there (thin, covering at least these Rules) and flag the rest of the area for
  /feature's from-code mode to backfill.
-->

## Summary

On a movie detail page, a visitor should be able to tell at a glance that a movie is Movies
Anywhere compatible. Today that is only visible if Movies Anywhere happens to be the movie's
primary service (its icon shows in the "Watch Now" button), or if the visitor opens the Watch
Options modal and scans the list.

This increment does two things:

1. **Shows the Movies Anywhere logo** inside the "Other watch options" button whenever the movie
   is Movies Anywhere compatible.
2. **Fixes when "Other watch options" appears.** Today it only appears when the movie has more
   than one service *with a link*. A movie with a second service that has a quality but no link,
   or a disc, gets no button, so the visitor never learns about it. Example: *Mission: Impossible –
   Fallout* has Apple TV (with a quality and a link) and Fandango (with a quality only), and shows
   no "Other watch options". It should, because the movie has more than one way to watch.

The primary "Watch Now" button and the modal itself behave as they do now.

### Terms

- A **watch option** is any way the household can watch the movie:
  - a service (Fandango, Apple TV, YouTube, Plex, Movies Anywhere) that has a link, a quality, or
    both. A service entry with neither is not a watch option.
  - the movie's disc (DVD, Blu-Ray or 4K Blu-Ray), if it has one.
- A movie is **Movies Anywhere compatible** when Movies Anywhere is one of its watch options.

The logo belongs inside the "Other watch options" button, not beside it as a separate badge.
When a movie has other watch options, it is almost always because it is on Movies Anywhere, so
the two belong together. Movies with other options that aren't on Movies Anywhere show the button
without a logo.

## Functional Requirements

- "Other watch options" appears when the movie has a "Watch Now" service and more than one watch
  option, whether the others are digital or a disc, linked or unlinked.
- "Other watch options" does not appear when the "Watch Now" service is the movie's only watch
  option.
- When there is no "Watch Now" service (no service has a link), the main button already reads
  "Watch Options" and opens the modal; no separate "Other watch options" button appears. Unchanged.
- When a movie is Movies Anywhere compatible, the "Other watch options" button shows the Movies
  Anywhere logo to the left of its text.
- When a movie is not Movies Anywhere compatible, the button looks exactly as it does today.
- The logo is the same Movies Anywhere mark used in the Watch Options modal, in the same colors: a
  white mark on a purple tile. It reads well on the dark blue detail page (revised 2026-12-18, after
  first planning a purple mark on a white tile).
- The logo sits inside the button: clicking or tapping it opens the Watch Options modal, the same
  as clicking the text.
- The logo is sized to sit comfortably with the button text and does not push it onto two lines on a
  narrow phone screen. It is the same 24px size as the "Watch Now" service icon, which makes the button
  a few pixels taller than one without the logo; that is intended (revised 2026-12-18).
- Screen-reader users learn the movie is Movies Anywhere compatible: the logo carries the text
  "Movies Anywhere", or the button's accessible name otherwise includes it.
- The button text stays "Other watch options".

## Design Reference

- Source: existing component `src/components/detail/MovieServices.vue`
- Component name: "Other watch options" button (below the primary "Watch Now" button)
- Key visual constraints:
  - The button is styled as underlined, small, blue text on the dark movie detail page.
  - The logo sits to the left of the text with a small gap, vertically centered.
  - The logo should not be underlined or recolored by the button's hover state.

## Possible Edge Cases

- **Movies Anywhere is the "Watch Now" service.** The "Watch Now" button already shows the Movies
  Anywhere icon. "Other watch options" still shows the logo (resolved).
- **Second service has a quality but no link.** Counts as a watch option, so "Other watch
  options" appears (the bug this increment fixes).
- **One linked service plus a disc.** Two watch options, so "Other watch options" appears.
- **Movies Anywhere listed without a link.** Compatible if it has a quality, so the logo appears.
  With the fix above, the button now also appears in this case.
- **Only Movies Anywhere, with a quality but no link.** No "Watch Now" service, so the main button
  reads "Watch Options" and there is no "Other watch options" button to carry the logo. No logo
  anywhere; not expected in practice (resolved).
- **Service entries with neither a link nor a quality.** These never exist: the admin form only
  saves a service that has a link or a quality, so every saved service is a watch option. The
  modal lists exactly the movie's watch options (resolved).
- **Quality-only services can't be re-saved.** The admin form requires both a quality and a link
  on any service it saves, so a quality-only entry like *Fallout*'s Fandango comes from an old data
  import. Editing that movie in the admin form today would ask for a Fandango link. A cleanup of the
  imported data is planned separately; until then, this increment must handle quality-only services
  correctly.
- **Narrow phones.** Logo plus "Other watch options" must still fit on one line.

## Acceptance Criteria

- "Other watch options" appears whenever the movie has a "Watch Now" service and more than one
  watch option, including when the others are unlinked services or a disc.
- "Other watch options" does not appear when the "Watch Now" service is the only watch option.
- A Movies Anywhere compatible movie shows the Movies Anywhere logo to the left of "Other watch
  options", including when Movies Anywhere is already the "Watch Now" service.
- A movie that is not Movies Anywhere compatible shows "Other watch options" with no logo.
- The logo is part of the button and opens the Watch Options modal.
- The logo is announced to screen-reader users as "Movies Anywhere".

## Scenarios (Draft)

### Rule: "Other watch options" appears when the movie has more than one watch option

```scenario
Scenario: Second service has a quality but no link
  Given "Mission: Impossible – Fallout" is listed on Apple TV in 4K with a link
  And "Mission: Impossible – Fallout" is listed on Fandango in 4K without a link
  When a visitor opens the "Mission: Impossible – Fallout" detail page
  Then the "Watch Now" button points to Apple TV
  And "Other watch options" appears
```

```scenario
Scenario: One linked service plus a disc
  Given "Gladiator" is listed on Apple TV in 4K with a link
  And "Gladiator" is owned on 4K Blu-Ray
  When a visitor opens the "Gladiator" detail page
  Then the "Watch Now" button points to Apple TV
  And "Other watch options" appears
```

```scenario
Scenario: Only one watch option
  Given "Sinners" is listed only on Movies Anywhere in 4K with a link
  And "Sinners" has no disc
  When a visitor opens the "Sinners" detail page
  Then the "Watch Now" button shows the Movies Anywhere icon
  And no "Other watch options" button appears
```

### Rule: A Movies Anywhere compatible movie shows the logo inside "Other watch options"

```scenario
Scenario: Movie available on Fandango and Movies Anywhere
  Given "Inception" is listed on Fandango in 4K with a link
  And "Inception" is listed on Movies Anywhere in 4K with a link
  When a visitor opens the "Inception" detail page
  Then the "Watch Now" button points to Fandango
  And the Movies Anywhere logo appears to the left of "Other watch options"
```

```scenario
Scenario: Movies Anywhere is already the Watch Now service
  Given "Barbie" is listed on Movies Anywhere in 4K with a link
  And "Barbie" is listed on YouTube in HD with a link
  When a visitor opens the "Barbie" detail page
  Then the "Watch Now" button shows the Movies Anywhere icon
  And the Movies Anywhere logo also appears to the left of "Other watch options"
```

```scenario
Scenario: Movies Anywhere listed with a quality but no link
  Given "Arrival" is listed on Apple TV in HD with a link
  And "Arrival" is listed on Movies Anywhere in HD without a link
  When a visitor opens the "Arrival" detail page
  Then "Other watch options" appears
  And the Movies Anywhere logo appears to the left of "Other watch options"
```

### Rule: A movie that is not Movies Anywhere compatible shows no logo

```scenario
Scenario: Movie available on Apple TV and YouTube only
  Given "Dune" is listed on Apple TV in 4K with a link
  And "Dune" is listed on YouTube in HD with a link
  And "Dune" has no Movies Anywhere listing
  When a visitor opens the "Dune" detail page
  Then "Other watch options" appears with no Movies Anywhere logo
```

### Rule: The logo is part of the "Other watch options" button

```scenario
Scenario: Tapping the logo opens Watch Options
  Given "Inception" is Movies Anywhere compatible
  And a visitor is on the "Inception" detail page
  When the visitor taps the Movies Anywhere logo inside "Other watch options"
  Then the Watch Options modal opens
  And it lists Fandango and Movies Anywhere
```

### Rule: Screen-reader users hear that the movie is on Movies Anywhere

```scenario
Scenario: Screen reader announces the logo
  Given "Inception" is Movies Anywhere compatible
  When a screen-reader user moves to the "Other watch options" button on its detail page
  Then they hear "Movies Anywhere" as part of the button
```

## Open Questions

None outstanding.

### Resolved (2026-12-18)

- **Primary is already Movies Anywhere:** the logo still appears in "Other watch options".
- **Compatible but no "Other watch options" button:** not expected to happen in practice. If it
  does, no logo appears anywhere.
- **Placement:** the logo sits inside the "Other watch options" button, to the left of the text.
  Other watch options almost always exist because the movie is on Movies Anywhere, so the logo
  belongs to that button.
- **Unlinked listings:** a Movies Anywhere listing counts if it has a link, a quality, or both. With
  neither, it does not.
- **Wording:** the text stays "Other watch options".
- **Button visibility bug:** "Other watch options" appears whenever the movie has more than one
  watch option, even if the others have no link (found on *Mission: Impossible – Fallout*). Fixed in
  this increment.
- **What counts as a watch option:** a service with a link, a quality, or both, or the movie's disc.
  Digital or physical, linked or unlinked, all count. A service with neither a link nor a quality
  is not a watch option, and the admin form never saves one, so the modal never shows one.

## Testing Guidelines

Meaningful tests for the cases below, without going too heavy:

- Apple TV with a link plus Fandango with only a quality shows "Other watch options" (the
  *Fallout* regression).
- One linked service plus a disc shows "Other watch options".
- A single watch option shows no "Other watch options".
- A Movies Anywhere compatible movie (Movies Anywhere not primary) shows the logo inside
  "Other watch options".
- A movie with no Movies Anywhere listing shows the button without the logo.
- A Movies Anywhere listing with a quality but no link shows the logo.
- The logo has an accessible name of "Movies Anywhere".
- Clicking the logo opens the Watch Options modal.
- A component-level test of `MovieServices.vue` with fixture movies is enough; no E2E needed.
