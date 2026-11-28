# Sonner 6

- **Entry:** Sonner 6 (kind `components`, slug `sonner-6`)
- **Preview:** https://ui.watermelon.sh/components/sonner
- **Registry item:** https://registry.watermelon.sh/r/sonner-6.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/sonner-6.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

Undo for the last rating of the session (D126), if Undo is shown as a toast. UI-DESIGN-BRIEF rule 1 says "No toasts", so the brief would need changing first.

## Files

- `components/watermelon/sonner-6.tsx`

## npm dependencies

- `sonner` (no version given)

## shadcn registry dependencies

- `button` → npm `radix-ui`, `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

**Import path mismatch.** The source imports `@/components/base-ui/button`, but registry primitives install to `components/ui/<name>`. Either repoint these imports to `@/components/ui/…` or add a `base-ui` folder or alias.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- None. Every colour is a hardcoded Tailwind palette class or hex value, so nothing follows a theme until it is swapped for tokens.
- The registry primitives it pulls in (`button`) are styled with the standard shadcn theme variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring` and their `-foreground` pairs), so those must be defined, mapped to Nigiri's theme tokens.

## Notes

- Calls `toast()` from `sonner` but ships no `<Toaster />`; one has to be mounted once (shadcn's `sonner` item adds it, and that item pulls `sonner` + `next-themes`).
- Teal colours hardcoded on the trigger button.
