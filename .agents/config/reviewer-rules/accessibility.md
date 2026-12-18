# Accessibility rules

- Judge every finding against WCAG for how the element is used, and cite the success criterion. Do not
  present a fix as "a project rule"; the project's standard is WCAG.
- Icons are inline SVG strings rendered with `v-html` (PATTERNS.md, Icon Pattern). An icon that is the
  only carrier of its meaning, such as a service logo that alone names the service, needs a text
  alternative (WCAG 1.1.1), as does an icon-only button (4.1.2). An icon that is decorative or repeats
  adjacent text should be `aria-hidden="true"`. Flag the wrong treatment in either direction.
- Prefer native `<dialog>` for modals and the Popover API for non-modal overlays, which bring focus
  handling and light-dismiss for free. Flag custom JS reimplementations.
- Overlays are teleported to `body` (`backdrop-filter` workaround). Check that focus moves into the
  overlay on open and returns to the trigger on close.
- List action buttons are disabled-looking for guests but still tappable (they prompt login). Their
  state must be exposed (`aria-pressed` or equivalent), not conveyed by color alone, since each list has
  its own color ramp.
- Faded watched movies in the grid are a visual-only state; the card should still convey "watched" to
  assistive tech.
- Hover styles sit behind a hover-capable, fine-pointer media query; touch users must not lose access
  to anything hover reveals.
