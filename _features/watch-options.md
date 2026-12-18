# Feature: Watch Options

On a movie's page, a visitor sees how the household can watch it. A "Watch Now" button goes straight to
the best streaming service, "Other watch options" opens a list of every way to watch it (other services
and the disc), and the Movies Anywhere logo marks the movies that are on Movies Anywhere.

**Source**: `_work/shipped/movies-anywhere-logo-watch-options/spec.md` (the "Other watch options"
button and the Movies Anywhere logo); how "Watch Now" picks its service and what the list shows derived
from implementation (2026-12-18)
**Last verified**: 2026-12-18

> Rules marked *code-derived* in Test Coverage were read from the implementation and have not been
> specified. Refine them before relying on them for QA.

---

## Increments

- [x] 2026-12-18 — Movies Anywhere logo and watch option count
  (`_work/shipped/movies-anywhere-logo-watch-options/spec.md`)

---

## Behaviors

A **watch option** is a service the movie is listed on with a link, a quality, or both, or the movie's
disc. A movie is **Movies Anywhere compatible** when Movies Anywhere is one of its watch options.

### Rule: "Watch Now" goes to the linked service with the best quality

```scenario
Scenario: Higher quality wins over the preferred service
  Given "Barbie" is listed on Movies Anywhere in 4K with a link
  And "Barbie" is listed on YouTube in HD with a link
  When a visitor opens the "Barbie" detail page
  Then the "Watch Now" button goes to Movies Anywhere
```

```scenario
Scenario: Equal quality falls back to the household's preferred order
  Given "Inception" is listed on Fandango in 4K with a link
  And "Inception" is listed on Movies Anywhere in 4K with a link
  When a visitor opens the "Inception" detail page
  Then the "Watch Now" button goes to Fandango
```

The preferred order is Fandango, Movies Anywhere, Apple TV, YouTube.

```scenario
Scenario: A service without a link is never the Watch Now service
  Given "Mission: Impossible – Fallout" is listed on Apple TV in 4K with a link
  And "Mission: Impossible – Fallout" is listed on Fandango in 4K without a link
  When a visitor opens the "Mission: Impossible – Fallout" detail page
  Then the "Watch Now" button goes to Apple TV
```

```scenario
Scenario: Screen readers hear which service Watch Now opens
  Given "Mission: Impossible – Fallout" has Apple TV as its Watch Now service
  When a screen-reader user moves to the "Watch Now" button
  Then they hear "Apple TV" as part of it
```

### Rule: With no linked service, the main button opens the list instead

```scenario
Scenario: Only unlinked services and a disc
  Given "Heat" is listed on Fandango in HD without a link
  And "Heat" is owned on 4K Blu-Ray
  When a visitor opens the "Heat" detail page
  Then the main button reads "Watch Options" and opens the Watch Options list
  And no "Other watch options" button appears
```

### Rule: "Other watch options" appears when the movie has more than one watch option

```scenario
Scenario: Second service has a quality but no link
  Given "Mission: Impossible – Fallout" is listed on Apple TV in 4K with a link
  And "Mission: Impossible – Fallout" is listed on Fandango in 4K without a link
  When a visitor opens the "Mission: Impossible – Fallout" detail page
  Then "Other watch options" appears
```

```scenario
Scenario: One linked service plus a disc
  Given "Gladiator" is listed on Apple TV in 4K with a link
  And "Gladiator" is owned on 4K Blu-Ray
  When a visitor opens the "Gladiator" detail page
  Then "Other watch options" appears
```

```scenario
Scenario: Only one watch option
  Given "Sinners" is listed only on Movies Anywhere in 4K with a link
  And "Sinners" has no disc
  When a visitor opens the "Sinners" detail page
  Then no "Other watch options" button appears
```

### Rule: A Movies Anywhere compatible movie shows the logo inside "Other watch options"

The logo is a white Movies Anywhere mark on a purple tile, to the left of the button's text, at the
same size as the "Watch Now" icon.

```scenario
Scenario: Movie available on Fandango and Movies Anywhere
  Given "Inception" is listed on Fandango in 4K with a link
  And "Inception" is listed on Movies Anywhere in 4K with a link
  When a visitor opens the "Inception" detail page
  Then the Movies Anywhere logo appears to the left of "Other watch options"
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
  Then the Movies Anywhere logo appears to the left of "Other watch options"
```

```scenario
Scenario: Movie not on Movies Anywhere
  Given "Dune" is listed on Apple TV in 4K with a link
  And "Dune" is listed on YouTube in HD with a link
  When a visitor opens the "Dune" detail page
  Then "Other watch options" appears with no Movies Anywhere logo
```

```scenario
Scenario: Tapping the logo opens Watch Options
  Given a visitor is on the "Inception" detail page
  When the visitor taps the Movies Anywhere logo inside "Other watch options"
  Then the Watch Options list opens
```

```scenario
Scenario: Screen reader announces the logo
  Given "Inception" is Movies Anywhere compatible
  When a screen-reader user moves to the "Other watch options" button
  Then they hear "Movies Anywhere Other watch options"
```

### Rule: The Watch Options list shows every way to watch the movie

```scenario
Scenario: Services and the disc are listed
  Given "Gladiator" is listed on Apple TV in 4K with a link
  And "Gladiator" is owned on 4K Blu-Ray
  When a visitor opens the Watch Options list
  Then it lists Apple TV with "4K" and a "Watch Now" link
  And it lists Blu-Ray with "4K"
```

```scenario
Scenario: A service without a link is listed but not linked
  Given "Mission: Impossible – Fallout" is listed on Fandango in 4K without a link
  When a visitor opens the Watch Options list
  Then it lists Fandango with "4K" and no "Watch Now" link
```

Disc formats are shown as Blu-Ray 4K (4K Blu-Ray), Blu-Ray HD (Blu-Ray) and DVD SD (DVD).

### Rule: The Watch Options list works from the keyboard and with a screen reader

```scenario
Scenario: Opening moves focus into the list
  Given a visitor is on the "Mission: Impossible – Fallout" detail page
  When they open "Other watch options"
  Then focus moves to the list's Close button
  And a screen reader announces a dialog named "Watch Options"
```

```scenario
Scenario: Closing returns focus to the button that opened it
  Given the Watch Options list is open from "Other watch options"
  When the visitor presses Close
  Then the list closes
  And focus returns to "Other watch options"
```

```scenario
Scenario: Escape or tapping outside closes the list
  Given the Watch Options list is open
  When the visitor presses Escape or taps outside the list
  Then the list closes
```

---

## Edge Cases

### Rule: A movie with nothing to watch shows no watch buttons

```scenario
Scenario: No services and no disc
  Given "Overlord" has no services and no disc
  When a visitor opens the "Overlord" detail page
  Then no "Watch Now", "Watch Options" or "Other watch options" button appears
```

### Rule: A Movies Anywhere listing with neither a link nor a quality does not count

The admin form never saves such a listing, but old imported data could hold one.

```scenario
Scenario: Empty Movies Anywhere listing
  Given "Tenet" is listed on Apple TV in 4K with a link
  And "Tenet" is owned on Blu-Ray
  And "Tenet" has a Movies Anywhere listing with neither a link nor a quality
  When a visitor opens the "Tenet" detail page
  Then "Other watch options" appears with no Movies Anywhere logo
```

### Rule: Compatible but no "Other watch options" means no logo

```scenario
Scenario: Only Movies Anywhere, without a link
  Given a movie is listed only on Movies Anywhere in HD without a link
  When a visitor opens its detail page
  Then the main button reads "Watch Options"
  And no Movies Anywhere logo appears on the page
```

---

## Test Coverage

Test file: `src/components/detail/__tests__/MovieServices.spec.js`.

| Scenario | Test File | Status |
|----------|-----------|--------|
| Higher quality wins over the preferred service | `MovieServices.spec.js:L259` | Covered |
| Equal quality falls back to the household's preferred order | — | Not covered (code-derived) |
| A service without a link is never the Watch Now service | `MovieServices.spec.js:L166` | Covered |
| Screen readers hear which service Watch Now opens | `MovieServices.spec.js:L198` | Covered |
| Only unlinked services and a disc | `MovieServices.spec.js:L188` | Covered |
| Second service has a quality but no link | `MovieServices.spec.js:L166` | Covered |
| One linked service plus a disc | `MovieServices.spec.js:L174` | Covered |
| Only one watch option | `MovieServices.spec.js:L182` | Covered |
| Movie available on Fandango and Movies Anywhere | `MovieServices.spec.js:L246` | Covered |
| Movies Anywhere is already the Watch Now service | `MovieServices.spec.js:L259` | Covered |
| Movies Anywhere listed with a quality but no link | `MovieServices.spec.js:L266` | Covered |
| Movie not on Movies Anywhere | `MovieServices.spec.js:L272` | Covered |
| Tapping the logo opens Watch Options | `MovieServices.spec.js:L288` | Covered |
| Screen reader announces the logo | `MovieServices.spec.js:L252` | Covered |
| Services and the disc are listed | — | Not covered (code-derived) |
| A service without a link is listed but not linked | — | Not covered (code-derived) |
| Opening moves focus into the list | `MovieServices.spec.js:L205`, `:L213` | Covered |
| Closing returns focus to the button that opened it | `MovieServices.spec.js:L222`, `:L232` | Covered |
| Escape or tapping outside closes the list | — | Not covered (code-derived) |
| No services and no disc | — | Not covered (code-derived) |
| Empty Movies Anywhere listing | `MovieServices.spec.js:L280` | Covered |
| Only Movies Anywhere, without a link | — | Not covered |

The component tests run in jsdom, which has no Popover API: they replace opening and closing with
stand-ins, so the focus and close rows prove the component's own handling, not the browser's. Escape
and tap-outside closing come from the browser's popover and were checked by hand in Chromium on
2026-12-18.

---

## Revision Notes

- 2026-12-18: Initial feature doc, created at area level from the movies-anywhere-logo-watch-options
  spec and implementation. How "Watch Now" picks its service, the list's contents, and hiding the
  buttons when there is nothing to watch predate that increment; they were filled in from the code and
  are marked code-derived. Departures from the spec, decided during the increment: the logo is a white
  mark on a purple tile (the spec first said purple on white), and it is the same size as the "Watch
  Now" icon, which makes the button a few pixels taller.
