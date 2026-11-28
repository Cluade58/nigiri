# Badge 12

- **Entry:** Badge 12 (kind `components`, slug `badge-12`)
- **Preview:** https://ui.watermelon.sh/components/badge
- **Registry item:** https://registry.watermelon.sh/r/badge-12.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/badge-12.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

Card status labels (New, Learning, Young, Mature, Relearning) on the deck page and the stats ledger: swap sky-* for each stage's fill token and keep the word visible.

## Files

- `components/watermelon/badge-12.tsx`

## npm dependencies

- None listed.

## shadcn registry dependencies

- `badge` → npm `radix-ui`, `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

**Import path mismatch.** The source imports `@/components/base-ui/badge`, but registry primitives install to `components/ui/<name>`. Either repoint these imports to `@/components/ui/…` or add a `base-ui` folder or alias.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- None. Every colour is a hardcoded Tailwind palette class or hex value, so nothing follows a theme until it is swapped for tokens.
- The registry primitives it pulls in (`badge`) are styled with the standard shadcn theme variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring` and their `-foreground` pairs), so those must be defined, mapped to Nigiri's theme tokens.

## Notes

- Colours are hardcoded `sky-600` / `sky-400` (light / dark); no theme tokens.
