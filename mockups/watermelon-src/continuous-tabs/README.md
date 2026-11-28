# Continuous Tabs

- **Entry:** Continuous Tabs (kind `animated-components`, slug `continuous-tabs`)
- **Preview:** https://ui.watermelon.sh/animated-components/continuous-tabs
- **Registry item:** https://registry.watermelon.sh/r/continuous-tabs.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/continuous-tabs.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

An alternative 7 / 30 / 90 switch to Tabs 1, with a sliding dark pill (dark-for-chosen matches D39's ink, not accent).

## Files

- `components/watermelon/continuous-tabs.tsx`

## npm dependencies

- `motion` (no version given)

## shadcn registry dependencies

- None.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- None. Every colour is a hardcoded Tailwind palette class or hex value, so nothing follows a theme until it is swapped for tokens.

## Notes

- Renders nothing on the first frame (waits for `requestAnimationFrame`).
- Plain `<button>`s with no `aria-pressed` / `aria-selected`.
- Hardcoded hex colours and a gradient track. (ButtonGroup 12 was also checked but has no selected state, so it is not a segmented control.)
