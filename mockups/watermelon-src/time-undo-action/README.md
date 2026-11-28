# Timed Undo Action

- **Entry:** Timed Undo Action (kind `animated-components`, slug `time-undo-action`)
- **Preview:** https://ui.watermelon.sh/animated-components/time-undo-action
- **Registry item:** https://registry.watermelon.sh/r/time-undo-action.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/time-undo-action.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

Only if Undo gets a time limit. D126 is "remove last review" for the last rating of this session, with no timer, so as written it does not match.

## Files

- `components/watermelon/time-undo-action.tsx`

## npm dependencies

- `lucide-react` (no version given)
- `motion` (no version given)
- `react-use-measure` (no version given)

## shadcn registry dependencies

- `utils` → npm `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- None. Every colour is a hardcoded Tailwind palette class or hex value, so nothing follows a theme until it is swapped for tokens.
- `@/lib/utils` must export `cn` (shadcn `utils`).

## Notes

- Red destructive styling (`bg-red-500`), spring and blur animations from `motion`; `react-use-measure` animates the width.
