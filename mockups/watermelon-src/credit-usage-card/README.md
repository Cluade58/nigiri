# Credit Usage Card

- **Entry:** Credit Usage Card (kind `animated-components`, slug `credit-usage-card`)
- **Preview:** https://ui.watermelon.sh/animated-components/credit-usage-card
- **Registry item:** https://registry.watermelon.sh/r/credit-usage-card.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/credit-usage-card.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

Weak fit: the tick meter could show "X of Y due cards done today". It is not a stacked bar, and the rest (billing, CSV export, Stripe label) is unrelated.

## Files

- `components/watermelon/credit-usage-card.tsx`

## npm dependencies

- `lucide-react` (no version given)
- `motion` (no version given)

## shadcn registry dependencies

- None.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- None. Every colour is a hardcoded Tailwind palette class or hex value, so nothing follows a theme until it is swapped for tokens.

## Notes

- Hardcoded `slate` / `gray` / `green` and hex colours, mono font, an `inter` class and an `xs:` breakpoint.
