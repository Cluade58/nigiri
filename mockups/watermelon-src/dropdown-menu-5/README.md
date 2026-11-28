# Dropdown Menu 5

- **Entry:** Dropdown Menu 5 (kind `components`, slug `dropdown-menu-5`)
- **Preview:** https://ui.watermelon.sh/components/dropdown-menu
- **Registry item:** https://registry.watermelon.sh/r/dropdown-menu-5.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/dropdown-menu-5.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

The shortcut column (`DropdownMenuShortcut`) styling for the review shortcut-help sheet (Space, 1–4). The menu itself is not needed.

## Files

- `components/watermelon/dropdown-menu-5.tsx`

## npm dependencies

- `react-icons` (no version given)

## shadcn registry dependencies

- `button` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `dropdown-menu` → npm `radix-ui`, `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

**Import path mismatch.** The source imports `@/components/base-ui/button`, `@/components/base-ui/dropdown-menu`, but registry primitives install to `components/ui/<name>`. Either repoint these imports to `@/components/ui/…` or add a `base-ui` folder or alias.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- shadcn theme tokens, through Tailwind classes such as `bg-background` / `text-muted-foreground`: `--destructive`, `--foreground`, `--muted-foreground`, `--popover`
- The registry primitives it pulls in (`button`, `dropdown-menu`) are styled with the standard shadcn theme variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring` and their `-foreground` pairs), so those must be defined, mapped to Nigiri's theme tokens.

## Notes

- Shows Mac glyphs (⌘ ⇧); icons from `react-icons/fa6` with hover animations.
