# DataTable 4

- **Entry:** DataTable 4 (kind `components`, slug `data-table-4`)
- **Preview:** https://ui.watermelon.sh/components/data-table
- **Registry item:** https://registry.watermelon.sh/r/data-table-4.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/data-table-4.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

The deck page's card search and stage filter (v3 p3): the search input with its icon and the select; the table and price / rating ranges are not needed.

## Files

- `components/watermelon/data-table-4.tsx`

## npm dependencies

- `lucide-react` (no version given)

## shadcn registry dependencies

- `avatar` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `badge` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `checkbox` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `input` → npm `clsx`, `tailwind-merge`
- `label` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `select` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `table` → npm `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

**Import path mismatch.** The source imports `@/components/base-ui/avatar`, `@/components/base-ui/badge`, `@/components/base-ui/checkbox`, `@/components/base-ui/input`, `@/components/base-ui/label`, `@/components/base-ui/select`, `@/components/base-ui/table`, but registry primitives install to `components/ui/<name>`. Either repoint these imports to `@/components/ui/…` or add a `base-ui` folder or alias.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- shadcn theme tokens, through Tailwind classes such as `bg-background` / `text-muted-foreground`: `--background`, `--border`, `--destructive`, `--muted`, `--muted-foreground`
- The registry primitives it pulls in (`avatar`, `badge`, `checkbox`, `input`, `label`, `select`, `table`) are styled with the standard shadcn theme variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring` and their `-foreground` pairs), so those must be defined, mapped to Nigiri's theme tokens.

## Notes

- Imports seven primitives from `@/components/base-ui/*`.
- Loads product images from `picsum.photos`.
- Status badges in hardcoded `green` / `amber` / `destructive`; a "No results." row when nothing matches.
