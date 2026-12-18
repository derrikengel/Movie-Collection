# Feature: Actor Pages

A visitor taps a cast member on a movie's page and sees every movie in the collection that actor
appears in. Each actor has one page, whatever headshot or name spelling TMDB gave them on a
particular movie. The page works like the other movie listings: it can be searched, filtered and
sorted, and it opens sorted by how high the actor is billed.

**Source**: `_work/shipped/actor-identity-tmdb-refresh/spec.md` (identity and addresses);
`_work/shipped/actor-filmography/discovery.md` (original page, shipped without a spec); page layout
and listing behavior derived from implementation (2026-12-18)
**Last verified**: 2026-12-18

> Rules marked *code-derived* in Test Coverage were read from the implementation and have not been
> specified or tested. Refine them before relying on them for QA.

---

## Increments

- [x] 2026-12-18 — Actor identity by TMDB person ID
  (`_work/shipped/actor-identity-tmdb-refresh/spec.md`)
- [x] 2026-07-07 — Actor filmography (`_work/shipped/actor-filmography/discovery.md`, superseded)

---

## Behaviors

### Rule: An actor page lists every owned movie featuring that person, whatever headshot or spelling each credit has

```scenario
Scenario: Credits with different headshots appear on one actor page
  Given "Borderline" credits Samara Weaving (person 1372369) with headshot A
  And "Ready or Not" credits Samara Weaving (person 1372369) with headshot B
  When a visitor opens Samara Weaving's page from the "Borderline" cast list
  Then the page lists both "Borderline" and "Ready or Not"
```

```scenario
Scenario: A name spelled differently on one credit still counts
  Given one movie credits person 287 as "Brad Pitt"
  And another movie credits person 287 as "Bradley Pitt"
  When a visitor opens person 287's actor page
  Then both movies are listed
```

```scenario
Scenario: Requests are not listed on an actor page
  Given a pending request for "Sinners" credits Michael B. Jordan (person 135651)
  And no movie in the collection credits person 135651
  When a visitor opens "/actor/135651-michael-b-jordan"
  Then they are sent to the home page
```

### Rule: People who share a name are kept apart

```scenario
Scenario: Two actors with the same name get separate pages
  Given "Movie A" credits "Chris Evans" as person 16828
  And "Movie B" credits "Chris Evans" as person 1234567
  When a visitor opens the actor page for person 16828
  Then "Movie A" is listed
  And "Movie B" is not listed
```

### Rule: Cast members link to their actor page by an address that leads with their person ID

```scenario
Scenario: Tapping a cast member opens the ID-first address
  Given "Ready or Not" credits Samara Weaving as person 1372369
  When a visitor taps Samara Weaving in the Top Cast row
  Then the address is "/actor/1372369-samara-weaving"
```

```scenario
Scenario: Accents and punctuation are cleaned out of the name part
  Given person 8691 is credited as "Zoë Saldaña"
  And person 135651 is credited as "Michael B. Jordan"
  When a visitor taps each of them in a cast list
  Then the addresses are "/actor/8691-zoe-saldana" and "/actor/135651-michael-b-jordan"
```

```scenario
Scenario: Letters with no separable accent are spelled out rather than dropped
  Given person 7 is credited as "Ørjan Łukasz"
  When a visitor taps them in a cast list
  Then the address is "/actor/7-orjan-lukasz"
```

```scenario
Scenario: A name with nothing readable in Latin letters gives a bare-ID address
  Given person 7 is credited as "周杰倫"
  When a visitor taps them in a cast list
  Then the address is "/actor/7"
```

### Rule: The page is found by the person ID alone, and an out-of-date name part is corrected in place

```scenario
Scenario: An out-of-date name part redirects to the current name
  Given person 1372369 is currently credited as "Samara Weaving"
  When a visitor opens "/actor/1372369-sam-weaving"
  Then the address becomes "/actor/1372369-samara-weaving"
  And the page lists "Ready or Not" and "Borderline"
  And pressing Back leaves the actor page instead of returning to "/actor/1372369-sam-weaving"
```

```scenario
Scenario: A bare-ID address is filled in with the name
  Given person 1372369 is currently credited as "Samara Weaving"
  When a visitor opens "/actor/1372369"
  Then the address becomes "/actor/1372369-samara-weaving"
```

```scenario
Scenario: A cast link carrying an older name opens the page once, at the current address
  Given "Borderline" has not been refreshed and credits person 1372369 as "Sam Weaving"
  And a later-refreshed movie credits her as "Samara Weaving"
  When a visitor taps her card in the "Borderline" cast list
  Then the page opens at "/actor/1372369-samara-weaving" without first showing "/actor/1372369-sam-weaving"
  And pressing Back returns to "Borderline"
```

### Rule: An address that matches no owned movie sends the visitor home

```scenario
Scenario: An old headshot-based address sends the visitor home
  When a visitor opens "/actor/samara-weaving-abc123"
  Then they are sent to the home page
```

```scenario
Scenario: An ID that no owned movie credits sends the visitor home
  Given no movie in the collection credits person 9999999
  When a visitor opens "/actor/9999999-nobody"
  Then they are sent to the home page
```

### Rule: The page header shows the actor's name and headshot from their most recently refreshed credit

```scenario
Scenario: The header uses the most recently refreshed credit
  Given "Borderline" was refreshed from TMDB on 2026-11-02 with Samara Weaving's headshot A
  And "Ready or Not" was refreshed on 2026-12-10 with her headshot B
  When a visitor opens "/actor/1372369-samara-weaving"
  Then the page header shows headshot B
```

```scenario
Scenario: A refreshed credit beats a never-refreshed one
  Given "Movie A" has never been refreshed and credits person 287 as "Bradley Pitt"
  And "Movie B" was refreshed on 2026-12-10 and credits person 287 as "Brad Pitt"
  When a visitor opens person 287's actor page
  Then the header reads "Brad Pitt"
  And the browser tab reads "Brad Pitt | Movie Collection"
```

```scenario
Scenario: An actor with no headshot gets a silhouette
  Given person 1372369's most recently refreshed credit has no headshot
  When a visitor opens "/actor/1372369-samara-weaving"
  Then the header shows a silhouette in place of a photo
```

### Rule: The page is a movie listing scoped to that actor, sorted by billing

```scenario
Scenario: Movies open sorted by how high the actor is billed
  Given person 287 is billed 4th in "Movie A" and 1st in "Movie B"
  When a visitor opens person 287's actor page
  Then the sort shows "Top Billing"
  And "Movie B" is listed before "Movie A"
```

```scenario
Scenario: The header counts the actor's movies
  Given 9 movies in the collection credit Samara Weaving
  When a visitor opens her actor page
  Then the header reads "9 Samara Weaving"
```

```scenario
Scenario: Search and filters apply only to the actor's movies
  Given 9 movies credit person 287, 2 of them rated R and the rest PG-13
  When a visitor on their page filters to the Mature MPAA group
  Then only those 2 movies are listed
  And the search box reads "Search movies"
```

```scenario
Scenario: Ignored movies are shown by default
  Given a signed-in family member has ignored "Borderline"
  When they open Samara Weaving's actor page
  Then "Borderline" is listed
```

### Rule: Cast members without a TMDB person ID are shown but not linked

```scenario
Scenario: A cast member on a movie with no TMDB ID is a plain card
  Given "It" (1990) has no TMDB movie ID, so its cast members have no person ID
  When a visitor views its Top Cast row
  Then each cast card shows the actor's name and character
  And tapping it does not open an actor page
```

```scenario
Scenario: A cast member with no headshot shows a silhouette in the cast row
  Given a cast member on "Ready or Not" has no headshot
  When a visitor views its Top Cast row
  Then that card shows a silhouette in place of a photo
```

---

## Edge Cases

### Rule: Cast changes from the TMDB refresh flow through to actor pages

```scenario
Scenario: An actor who drops out of a movie's top 10 loses that movie from their page
  Given "Beauty and the Beast" credited Emma Thompson in its top 10
  And the TMDB refresh replaced its cast with a top 10 that leaves her out
  When a visitor opens Emma Thompson's actor page
  Then "Beauty and the Beast" is not listed
```

```scenario
Scenario: An actor whose only owned movie loses them no longer has a page
  Given person 555 was credited only on "Movie A"
  And the TMDB refresh replaced "Movie A"'s cast with one that leaves them out
  When a visitor opens "/actor/555-someone"
  Then they are sent to the home page
```

```scenario
Scenario: A renamed actor's old address follows the new name once a credit is refreshed
  Given person 287 was credited as "Bradley Pitt" on every movie
  And the refresh has since updated one of them to "Brad Pitt"
  When a visitor opens "/actor/287-bradley-pitt"
  Then the address becomes "/actor/287-brad-pitt"
```

### Rule: Old addresses that happen to start with digits are read as an ID

```scenario
Scenario: An old address for a name starting with digits is read as a person ID
  When a visitor opens the old headshot address "/actor/50-cent-abc123"
  Then it is looked up as person 50
  And the visitor sees person 50's page if an owned movie credits them, or is sent home if not
```

---

## Test Coverage

| Scenario | Test File | Status |
|----------|-----------|--------|
| Credits with different headshots appear on one actor page | `src/lib/__tests__/actors.spec.js:L5` | Covered |
| A name spelled differently on one credit still counts | `src/lib/__tests__/actors.spec.js:L5` | Covered |
| Requests are not listed on an actor page | — | Not covered (code-derived) |
| Two actors with the same name get separate pages | `src/lib/__tests__/actors.spec.js:L28` | Covered |
| Tapping a cast member opens the ID-first address | `src/lib/__tests__/movies.spec.js:L20` | Covered |
| Accents and punctuation are cleaned out of the name part | `src/lib/__tests__/movies.spec.js:L24`, `:L28` | Covered |
| Letters with no separable accent are spelled out rather than dropped | `src/lib/__tests__/movies.spec.js:L32` | Covered |
| A name with nothing readable in Latin letters gives a bare-ID address | `src/lib/__tests__/movies.spec.js:L36` | Covered |
| An out-of-date name part redirects to the current name | `e2e/actor-pages.spec.js:L7` | Covered |
| A bare-ID address is filled in with the name | `src/lib/__tests__/actors.spec.js:L164` | Covered |
| A cast link carrying an older name opens the page once, at the current address | `e2e/actor-pages.spec.js:L29`, `src/lib/__tests__/actors.spec.js:L156` | Covered |
| An old headshot-based address sends the visitor home | `e2e/actor-pages.spec.js:L23` | Covered |
| An ID that no owned movie credits sends the visitor home | `src/lib/__tests__/actors.spec.js:L127` (lookup only) | Not covered |
| The header uses the most recently refreshed credit | `src/lib/__tests__/actors.spec.js:L47` | Covered |
| A refreshed credit beats a never-refreshed one | `src/lib/__tests__/actors.spec.js:L79`, `:L103` | Covered |
| An actor with no headshot gets a silhouette | — | Not covered (code-derived) |
| Movies open sorted by how high the actor is billed | — | Not covered (code-derived) |
| The header counts the actor's movies | — | Not covered (code-derived) |
| Search and filters apply only to the actor's movies | — | Not covered (code-derived) |
| Ignored movies are shown by default | — | Not covered (code-derived) |
| A cast member on a movie with no TMDB ID is a plain card | — | Not covered |
| A cast member with no headshot shows a silhouette in the cast row | — | Not covered (code-derived) |
| An actor who drops out of a movie's top 10 loses that movie from their page | — | Not covered |
| An actor whose only owned movie loses them no longer has a page | — | Not covered |
| A renamed actor's old address follows the new name once a credit is refreshed | — | Not covered |
| An old address for a name starting with digits is read as a person ID | `src/lib/__tests__/movies.spec.js:L55` | Covered |

---

## Revision Notes

- 2026-12-18: Initial feature doc, created at area level from the actor-identity-tmdb-refresh spec
  and implementation. The listing, header and cast-card rules that predate that increment were
  filled in from the code and are marked code-derived. Where the spec said an unknown or old
  address shows an actor "not found" state, the code and E2E test send the visitor to the home
  page; the doc follows the code.
- 2026-12-18: A cast link carrying an older name now opens the actor page once, at the current
  address, instead of opening the outdated address and then reloading the page at the corrected one.
  Added that scenario; the bare-ID scenario is now covered.
