# Popover 1

- **Entry:** Popover 1 (kind `components`, slug `popover-1`)
- **Preview:** https://ui.watermelon.sh/components/popover
- **Registry item:** https://registry.watermelon.sh/r/popover-1.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/popover-1.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

"Your answers by button" in the stats ledger: Again, Hard, Good and Easy as four bar rows with counts.

## Files

- `components/watermelon/popover-1.tsx`

## npm dependencies

- `lucide-react` (no version given)

## shadcn registry dependencies

- `badge` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `button` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `popover` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `progress` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `separator` → npm `radix-ui`, `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

**Import path mismatch.** The source imports `@/components/base-ui/badge`, `@/components/base-ui/button`, `@/components/base-ui/popover`, `@/components/base-ui/progress`, `@/components/base-ui/separator`, but registry primitives install to `components/ui/<name>`. Either repoint these imports to `@/components/ui/…` or add a `base-ui` folder or alias.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- CSS variables read but not defined in these files: `--radix-popover-content-available-height`
- `@/lib/utils` must export `cn` (shadcn `utils`).
- The registry primitives it pulls in (`badge`, `button`, `popover`, `progress`, `separator`) are styled with the standard shadcn theme variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring` and their `-foreground` pairs), so those must be defined, mapped to Nigiri's theme tokens.

## Notes

- Hardcoded `neutral-*`, `orange-500` and `emerald-*` colours.
- Includes a pulsing "Live Activity" dot (`animate-pulse`) and uppercase tracking labels, which the brief avoids.
- Uses `--radix-popover-content-available-height` and `asChild`, so it expects a Radix-based Popover.
