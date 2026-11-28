# Tabs 24

- **Entry:** Tabs 24 (kind `components`, slug `tabs-24`)
- **Preview:** https://ui.watermelon.sh/components/tabs
- **Registry item:** https://registry.watermelon.sh/r/tabs-24.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/tabs-24.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

The 2x2 fact grid (label, number) for a Stats tile. Drop the green/red up/down arrows: Nigiri shows facts, not judgements.

## Files

- `components/watermelon/tabs-24.tsx`

## npm dependencies

- `@tabler/icons-react` (no version given)

## shadcn registry dependencies

- `tabs` → npm `radix-ui`, `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

**Import path mismatch.** The source imports `@/components/base-ui/tabs`, but registry primitives install to `components/ui/<name>`. Either repoint these imports to `@/components/ui/…` or add a `base-ui` folder or alias.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- shadcn theme tokens, through Tailwind classes such as `bg-background` / `text-muted-foreground`: `--background`, `--border`, `--foreground`, `--muted`, `--muted-foreground`
- The registry primitives it pulls in (`tabs`) are styled with the standard shadcn theme variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring` and their `-foreground` pairs), so those must be defined, mapped to Nigiri's theme tokens.

## Notes

- `animate-in fade-in slide-in-from-left-4` needs tw-animate-css.
- Uppercase labels; `emerald` / `rose` trend colours; icons from `@tabler/icons-react`.
- The 4 stat tiles inside Bionis (`KeyMetricCard`) and Library (`MetricCard`) are the other KPI-tile sources.
