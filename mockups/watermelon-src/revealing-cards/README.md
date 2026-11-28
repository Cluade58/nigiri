# Revealing Cards

- **Entry:** Revealing Cards (kind `animated-components`, slug `revealing-cards`)
- **Preview:** https://ui.watermelon.sh/animated-components/revealing-cards
- **Registry item:** https://registry.watermelon.sh/r/revealing-cards.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/revealing-cards.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

No flashcard, flip-card or quiz entry exists. This swipe stack is the closest; reference only, since Nigiri rates with buttons and nothing should depend on a drag.

## Files

- `components/watermelon/revealing-cards.tsx`

## npm dependencies

- `framer-motion` (no version given)

## shadcn registry dependencies

- None.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- None. Every colour is a hardcoded Tailwind palette class or hex value, so nothing follows a theme until it is swapped for tokens.

## Notes

- Imports `framer-motion`, not `motion`: a second animation package if both are installed.
- Wrapped in `min-h-screen`.
