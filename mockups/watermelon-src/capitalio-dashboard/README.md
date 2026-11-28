# Capitalio Dashboard

- **Entry:** Capitalio Dashboard (kind `dashboards`, slug `capitalio-dashboard`)
- **Preview:** https://ui.watermelon.sh/dashboard/capitalio-dashboard
- **Registry item:** https://registry.watermelon.sh/r/capitalio-dashboard.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/capitalio-dashboard.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

AllocationChart is the stats ledger's single stage bar (New / Learning / Young / Mature / Relearning) with label + count rows under it (Option A, the user's choice); IncomeChart is a stacked-bar reference for reviews per day split by button.

## Files

- `components/watermelon/capitalio-dashboard/components/capitalio/analytics-page.tsx`
- `components/watermelon/capitalio-dashboard/components/capitalio/dashboard-page.tsx`
- `components/watermelon/capitalio-dashboard/components/capitalio/icons.tsx`
- `components/watermelon/capitalio-dashboard/components/capitalio/logo.tsx`
- `components/watermelon/capitalio-dashboard/components/capitalio/navigation.tsx`
- `components/watermelon/capitalio-dashboard/components/capitalio/shared.tsx`
- `components/watermelon/capitalio-dashboard/components/capitalio/sidebar.tsx`
- `components/watermelon/capitalio-dashboard/components/capitalio/topbar.tsx`
- `components/watermelon/capitalio-dashboard/dashboard-layout.tsx`
- `components/watermelon/capitalio-dashboard/dashboard.css`
- `components/watermelon/capitalio-dashboard/data.ts`
- `components/watermelon/capitalio-dashboard/demo.tsx`

## The parts worth taking

- `components/capitalio/dashboard-page.tsx`: `AllocationChart` (line 302; `stackId="allocation"` at 351), `AllocationDonut` (572)
- `components/capitalio/analytics-page.tsx`: `IncomeChart` (321; `stackId="income"` at 368), `AnalyticsLegend` (64)

## npm dependencies

- `@base-ui/react` (no version given)
- `recharts@2.15.4`

## shadcn registry dependencies

- `avatar` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `button` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `dropdown-menu` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `sidebar` → npm `radix-ui`, `class-variance-authority`, `lucide-react`, `clsx`, `tailwind-merge`
- `utils` → npm `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- shadcn theme tokens, through Tailwind classes such as `bg-background` / `text-muted-foreground`: `--background`, `--border`, `--card`, `--card-foreground`, `--foreground`, `--input`, `--muted-foreground`, `--popover`, `--popover-foreground`, `--primary`, `--sidebar-accent-foreground`
- CSS variables defined in the shipped CSS (45): `--accent`, `--accent-foreground`, `--background`, `--border`, `--card`, `--card-foreground`, `--card-hover`, `--chart-1`, `--chart-2`, `--chart-3`, `--chart-4`, `--chart-5`, `--dashboard-icon-bg`, `--dashboard-icon-shadow`, `--destructive`, `--foreground`, `--input`, `--input-addon-foreground`, `--muted`, `--muted-foreground`, `--popover`, `--popover-foreground`, `--premium-foreground`, `--premium-from`, `--premium-mid`, `--premium-to`, `--primary`, `--primary-foreground`, `--radius`, `--ring`, `--secondary`, `--secondary-foreground`, `--sidebar`, `--sidebar-accent`, `--sidebar-accent-foreground`, `--sidebar-active-shadow`, `--sidebar-badge`, `--sidebar-border`, `--sidebar-divider`, `--sidebar-foreground`, `--sidebar-muted`, `--sidebar-muted-foreground`, `--sidebar-primary`, `--sidebar-primary-foreground`, `--sidebar-ring` (the components read 12 of them)
- `@/lib/utils` must export `cn` (shadcn `utils`).
- The registry primitives it pulls in (`avatar`, `button`, `dropdown-menu`, `sidebar`) are styled with the standard shadcn theme variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring` and their `-foreground` pairs), so those must be defined, mapped to Nigiri's theme tokens.

## Notes

- Catalog deps are `@base-ui/react` (only `sidebar.tsx` imports it, for `Collapsible`) and `recharts@2.15.4`.
- Bar segments are filled with diagonal-stripe SVG `<pattern>`s.
- `dashboard.css` scopes its tokens to `.capitalio-dashboard` (blue primary, `--chart-1`…`--chart-5`).
