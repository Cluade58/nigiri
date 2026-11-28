# Library Dashboard

- **Entry:** Library Dashboard (kind `dashboards`, slug `library-dashboard`)
- **Preview:** https://ui.watermelon.sh/dashboard/library-dashboard
- **Registry item:** https://registry.watermelon.sh/r/library-dashboard.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/library-dashboard.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

MetricCard (icon, label, big number, context line) for the Stats bento tiles; CirculationChart as the wide-chart reference for the Stats desktop bento (v3 p9).

## Files

- `components/watermelon/library-dashboard/components/library/circulation-chart.tsx`
- `components/watermelon/library-dashboard/components/library/collection-donut-chart.tsx`
- `components/watermelon/library-dashboard/components/library/dashboard-content.tsx`
- `components/watermelon/library-dashboard/components/library/icons.tsx`
- `components/watermelon/library-dashboard/components/library/logo.tsx`
- `components/watermelon/library-dashboard/components/library/sidebar.tsx`
- `components/watermelon/library-dashboard/components/library/theme-provider.tsx`
- `components/watermelon/library-dashboard/components/library/topbar.tsx`
- `components/watermelon/library-dashboard/dashboard-layout.tsx`
- `components/watermelon/library-dashboard/dashboard.css`
- `components/watermelon/library-dashboard/data.ts`
- `components/watermelon/library-dashboard/demo.tsx`

## The parts worth taking

- `components/library/dashboard-content.tsx`: `MetricCard` (line 117), `CollectionOverview` (164), `RecentActivity` (226)
- `components/library/circulation-chart.tsx`: `CirculationChart` (135), recharts AreaChart
- `components/library/collection-donut-chart.tsx`: `CollectionDonutChart` (21), recharts PieChart

## npm dependencies

- `lucide-react` (no version given)
- `recharts` (no version given)

## shadcn registry dependencies

- `button` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `card` → npm `clsx`, `tailwind-merge`
- `chart` → npm `recharts@3.8.0`, `lucide-react`, `clsx`, `tailwind-merge`
- `dropdown-menu` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `input-group` → npm `clsx`, `tailwind-merge`
- `sheet` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `sidebar` → npm `radix-ui`, `class-variance-authority`, `lucide-react`, `clsx`, `tailwind-merge`
- `tooltip` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `utils` → npm `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- shadcn theme tokens, through Tailwind classes such as `bg-background` / `text-muted-foreground`: `--accent-foreground`, `--background`, `--border`, `--card`, `--foreground`, `--input`, `--muted`, `--muted-foreground`, `--primary`, `--secondary`, `--secondary-foreground`, `--sidebar`
- CSS variables defined in the shipped CSS (33): `--accent`, `--accent-foreground`, `--background`, `--border`, `--card`, `--card-foreground`, `--chart-1`, `--chart-2`, `--chart-3`, `--chart-4`, `--chart-5`, `--destructive`, `--foreground`, `--input`, `--input-placeholder`, `--muted`, `--muted-foreground`, `--popover`, `--popover-foreground`, `--primary`, `--primary-foreground`, `--radius`, `--ring`, `--secondary`, `--secondary-foreground`, `--sidebar`, `--sidebar-accent`, `--sidebar-accent-foreground`, `--sidebar-border`, `--sidebar-foreground`, `--sidebar-primary`, `--sidebar-primary-foreground`, `--sidebar-ring` (the components read 11 of them)
- `@/lib/utils` must export `cn` (shadcn `utils`).
- The registry primitives it pulls in (`button`, `card`, `chart`, `dropdown-menu`, `input-group`, `sheet`, `sidebar`, `tooltip`) are styled with the standard shadcn theme variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring` and their `-foreground` pairs), so those must be defined, mapped to Nigiri's theme tokens.

## Notes

- Imports primitives from `@/components/ui/*` (the standard shadcn paths), unlike the single components.
- Registry dep `chart` brings `recharts@3.8.0`; the catalog lists `recharts` unpinned.
- Ships its own `ThemeProvider` that reads and writes `localStorage`, which would compete with Nigiri's four-theme setting.
- `dashboard.css` scopes a full token set to `.library-dashboard` (primary `#ff5150`) and uses `animate-in` classes from tw-animate-css.
- Most of the files are the app shell (sidebar, top bar, logo, icons), which Nigiri does not need.
