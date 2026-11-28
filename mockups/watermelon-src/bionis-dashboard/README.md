# Bionis Dashboard

- **Entry:** Bionis Dashboard (kind `dashboards`, slug `bionis-dashboard`)
- **Preview:** https://ui.watermelon.sh/dashboard/bionis-dashboard
- **Registry item:** https://registry.watermelon.sh/r/bionis-dashboard.json
- **Install command (as returned):** `npx shadcn@latest add https://registry.watermelon.sh/r/bionis-dashboard.json`
- **Fetched:** 2026-11-27 with the Watermelon MCP `get_component`; `get_component.json` is the exact response, and the source files below are its `sourceFiles[].content` written byte for byte.

## Where it fits in Nigiri

KeyMetricCard for stat tiles ("9 of 12 studied" reads like its goal line); RecoveryFactorsCard for horizontal bars; RecoveryHeatmapCard is the only heatmap found (search finds none; 3 of the 12 dashboards were opened). Leave out ScoreDonut (a readiness score is deferred).

## Files

- `components/watermelon/bionis-dashboard/components/bionis/dashboard-content.tsx`
- `components/watermelon/bionis-dashboard/components/bionis/icons.tsx`
- `components/watermelon/bionis-dashboard/components/bionis/logo.tsx`
- `components/watermelon/bionis-dashboard/components/bionis/navigation.tsx`
- `components/watermelon/bionis-dashboard/components/bionis/shared.tsx`
- `components/watermelon/bionis-dashboard/components/bionis/sidebar.tsx`
- `components/watermelon/bionis-dashboard/components/bionis/theme-provider.tsx`
- `components/watermelon/bionis-dashboard/components/bionis/topbar.tsx`
- `components/watermelon/bionis-dashboard/components/bionis/trends-content.tsx`
- `components/watermelon/bionis-dashboard/dashboard-layout.tsx`
- `components/watermelon/bionis-dashboard/dashboard.css`
- `components/watermelon/bionis-dashboard/data.ts`
- `components/watermelon/bionis-dashboard/demo.tsx`

## The parts worth taking

- `components/bionis/shared.tsx`: `KeyMetricCard` (line 101), `ScoreDonut` (193), `SleepBreakdownChart` (506), `ActivityTrendChart` (634), `SleepRecoveryTrendChart` (830), `RecoveryFactorsCard` (1015, plain-div horizontal bars), `RecoveryHeatmapCard` (1124, recharts ScatterChart, 7 columns x 5 rows)
- `components/bionis/trends-content.tsx`: the "Last 7 days" range dropdown with the cards above

## npm dependencies

- `lucide-react` (no version given)
- `recharts@2.15.4`

## shadcn registry dependencies

- `button` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `dropdown-menu` → npm `radix-ui`, `clsx`, `tailwind-merge`
- `input-group` → npm `clsx`, `tailwind-merge`
- `sidebar` → npm `radix-ui`, `class-variance-authority`, `lucide-react`, `clsx`, `tailwind-merge`
- `utils` → npm `clsx`, `tailwind-merge`

The npm packages after each arrow are what the shadcn MCP lists for that item in the default shadcn registry (2026-11-27). Check what `npx shadcn add` actually installs.

## Tailwind and CSS variables it expects

- Tailwind CSS and the `@/` path alias. Several entries use v4-only class syntax (named in Notes where it appears), so plan for Tailwind v4.
- shadcn theme tokens, through Tailwind classes such as `bg-background` / `text-muted-foreground`: `--accent`, `--background`, `--border`, `--card`, `--destructive`, `--foreground`, `--muted`, `--muted-foreground`, `--primary`, `--primary-foreground`, `--secondary`, `--sidebar-accent`, `--sidebar-accent-foreground`, `--sidebar-border`
- CSS variables defined in the shipped CSS (76): `--accent`, `--accent-foreground`, `--background`, `--bionis-blue`, `--border`, `--card`, `--card-foreground`, `--chart-1`, `--chart-2`, `--chart-3`, `--chart-4`, `--chart-5`, `--chart-axis`, `--chart-grid`, `--chart-period`, `--chart-period-bg`, `--chart-recovery`, `--chart-sleep`, `--chart-sleep-fill`, `--chart-steps`, `--chart-tooltip-bg`, `--chart-warn`, `--chart-warn-bg`, `--destructive`, `--font-mono`, `--font-sans`, `--font-serif`, `--foreground`, `--heatmap-base`, `--heatmap-high`, `--heatmap-low`, `--heatmap-med`, `--input`, `--insight-actions`, `--insight-prediction`, `--insight-vitals`, `--live`, `--metric-heart`, `--metric-recovery`, `--metric-sleep`, `--metric-steps`, `--metric-vital`, `--metric-warn`, `--muted`, `--muted-foreground`, `--popover`, `--popover-foreground`, `--prediction-danger`, `--prediction-warn`, `--primary`, `--primary-foreground`, `--promo-gradient-from`, `--promo-gradient-to`, `--radius`, `--ring`, `--score`, `--secondary`, `--secondary-foreground`, `--sidebar`, `--sidebar-accent`, `--sidebar-accent-foreground`, `--sidebar-border`, `--sidebar-foreground`, `--sidebar-muted`, `--sidebar-muted-foreground`, `--sidebar-primary`, `--sidebar-primary-foreground`, `--sidebar-ring`, `--source-concur`, `--source-oracle`, `--source-sharepoint`, `--status-completed`, `--status-exception`, `--status-processing`, `--trend`, `--vital-good` (the components read 37 of them)
- `@/lib/utils` must export `cn` (shadcn `utils`).
- The registry primitives it pulls in (`button`, `dropdown-menu`, `input-group`, `sidebar`) are styled with the standard shadcn theme variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring` and their `-foreground` pairs), so those must be defined, mapped to Nigiri's theme tokens.

## Notes

- Pins `recharts@2.15.4`, which conflicts with the shadcn `chart` item's `recharts@3.8.0` (Library Dashboard). Pick one version.
- `dashboard.css` `@import`s Geist, Geist Mono and Instrument Serif from `cdn.jsdelivr.net` (network fonts; Nigiri ships its own fonts).
- Ships its own `ThemeProvider` with `localStorage`.
- Tailwind v4 classes such as `bg-(--chart-warn-bg)`, `shadow-2xs`, `rounded-xs`, `size-4.5`.
- The heatmap is a fixed 7 x 5 grid of rounded rectangles, not a year-long contribution grid.
