# Command Search

- **Entry:** Command Search (kind `animated-components`, slug `command-search`)
- **Preview:** https://ui.watermelon.sh/animated-components/command-search
- **Registry item:** https://registry.watermelon.sh/r/command-search.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/command-search.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

A desktop keyboard-help or quick deck-search reference; the `<kbd>` styling and Esc handling are the reusable parts.

## Files

- `components/watermelon/command-search.tsx`

## npm dependencies

- `lucide-react` (no version given)
- `motion` (no version given)

## shadcn registry dependencies

- None.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- None. Every colour is a hardcoded Tailwind palette class or hex value, so nothing follows a theme until it is swapped for tokens.

## Notes

- The `installCommand` as returned is `https://registry.watermelon.sh/command-search.json` (no `/r/`), while `registryUrl` has `/r/`.
- It grabs the `F` key on `window` in the capture phase whenever focus is not in an input, which would clash with review shortcuts.
- Hardcoded `zinc-*` colours.
