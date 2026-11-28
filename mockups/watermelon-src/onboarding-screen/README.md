# Onboarding Screen

- **Entry:** Onboarding Screen (kind `animated-components`, slug `onboarding-screen`)
- **Preview:** https://ui.watermelon.sh/animated-components/onboarding-screen
- **Registry item:** https://registry.watermelon.sh/r/onboarding-screen.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/onboarding-screen.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

The onboarding's two-column desktop layout (D122): step bar and form on the left, a preview panel on the right that hides below `md`.

## Files

- `components/watermelon/onboarding-screen.tsx`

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

- Emerald step bar, uppercase field labels, `react-icons` badge icon.
