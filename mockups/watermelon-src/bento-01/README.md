# Bento 1

- **Entry:** Bento 1 (kind `blocks`, slug `bento-01`)
- **Preview:** https://ui.watermelon.sh/block/bento-01
- **Registry item:** https://registry.watermelon.sh/r/bento-01.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/bento-01.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

The grid spans for Today's T2 desktop bento (`md:grid-cols-3`, `md:col-span-2` / `1` / `3`); the tile contents are marketing filler.

## Files

- `components/watermelon/bento-01/demo.tsx`
- `components/watermelon/bento-01/index.tsx`
- `components/watermelon/bento-01/security-icon.tsx`

## npm dependencies

- `@hugeicons/core-free-icons` (no version given)
- `@hugeicons/react` (no version given)
- `lucide-react` (no version given)
- `motion` (no version given)

## shadcn registry dependencies

- `utils` → npm `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- shadcn theme tokens, through Tailwind classes such as `bg-background` / `text-muted-foreground`: `--background`, `--border`, `--foreground`, `--muted`, `--muted-foreground`, `--primary`, `--primary-foreground`
- CSS variables read but not defined in these files: `--primary`
- `@/lib/utils` must export `cn` (shadcn `utils`).

## Notes

- Every animation is driven by `onMouseEnter` / `onMouseLeave` (hover only).
- Loads avatar images from `https://assets.watermelon.sh/…`.
- Tailwind v4 classes: `bg-linear-to-*`, `mask-[…]`, `bg-size-[…]`, `p-0!`.
- `security-icon.tsx` is shipped but `index.tsx` never imports it.
