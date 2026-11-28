# Subscription Calendar

- **Entry:** Subscription Calendar (kind `animated-components`, slug `subscription-calendar`)
- **Preview:** https://ui.watermelon.sh/animated-components/subscription-calendar
- **Registry item:** https://registry.watermelon.sh/r/subscription-calendar.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/subscription-calendar.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

The nearest thing to a month view of days studied. There is no standalone heatmap or contribution grid; Nigiri's own StudyHeatmap already covers that, so this is a month-view reference only.

## Files

- `components/watermelon/subscription-calendar.tsx`

## npm dependencies

- `lucide-react` (no version given)
- `motion` (no version given)
- `react-icons` (no version given)

## shadcn registry dependencies

- None.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- None. Every colour is a hardcoded Tailwind palette class or hex value, so nothing follows a theme until it is swapped for tokens.

## Notes

- Hardcoded `zinc-*`, `orange` (`#fa6a2e`) and purple colours, plus hex values.
- Uses an `xs:` breakpoint, which default Tailwind does not have.
- Includes add, search, download and summary overlays that are not needed.
- No registry deps (it does not use `cn`).
