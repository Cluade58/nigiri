# Tabs 1

- **Entry:** Tabs 1 (kind `components`, slug `tabs-1`)
- **Preview:** https://ui.watermelon.sh/components/tabs
- **Registry item:** https://registry.watermelon.sh/r/tabs-1.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/tabs-1.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

The 7 / 30 / 90 days range switch on the Stats page. D39: draw the chosen segment in ink, not the accent (the source puts `text-primary` on the active tab).

## Files

- `components/watermelon/tabs-1.tsx`

## npm dependencies

- None listed.

## shadcn registry dependencies

- `tabs` → npm `radix-ui`, `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

**Import path mismatch.** The source imports `@/components/base-ui/tabs`, but registry primitives install to `components/ui/<name>`. Either repoint these imports to `@/components/ui/…` or add a `base-ui` folder or alias.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- shadcn theme tokens, through Tailwind classes such as `bg-background` / `text-muted-foreground`: `--background`, `--foreground`, `--muted`, `--muted-foreground`, `--primary`
- The registry primitives it pulls in (`tabs`) are styled with the standard shadcn theme variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring` and their `-foreground` pairs), so those must be defined, mapped to Nigiri's theme tokens.

## Notes

- Active styling uses `data-[state=active]:…` (Radix Tabs attribute).
