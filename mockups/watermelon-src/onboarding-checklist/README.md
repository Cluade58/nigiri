# Onboarding Checklist

- **Entry:** Onboarding Checklist (kind `animated-components`, slug `onboarding-checklist`)
- **Preview:** https://ui.watermelon.sh/animated-components/onboarding-checklist
- **Registry item:** https://registry.watermelon.sh/r/onboarding-checklist.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/onboarding-checklist.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

Today's Getting started tile: the n/m count, the tick bar and the step rows.

## Files

- `components/watermelon/onboarding-checklist.tsx`

## npm dependencies

- `lucide-react` (no version given)
- `motion` (no version given)

## shadcn registry dependencies

- None.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- None. Every colour is a hardcoded Tailwind palette class or hex value, so nothing follows a theme until it is swapped for tokens.

## Notes

- Step 3 is hardcoded as the current step (`step.id === 3`); a local `theme` state is fixed to light.
- Green palette; uses an `xs:` breakpoint.
