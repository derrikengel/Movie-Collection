# Accessibility rules

- Icons are inline SVG strings rendered with `v-html`. Decorative icons need `aria-hidden="true"`, and an
  icon-only button needs `aria-label`. (PATTERNS.md, Icon Pattern)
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
