# Watermelon UI sources for Nigiri

Fetched 2026-11-27 with the Watermelon MCP (`get_component`, plus `search`, `get_inspiration` and `list_catalog_entries` to find the extra entries). Each folder holds `get_component.json` (the exact response) and the source files written byte for byte at their install paths, plus a README. Context: [layout-research.md](../layout-research.md) §3 (catalog) and §9 (the user's choices). Nothing here is installed or wired into the app; `mockups/` is outside the lint and TypeScript checks.

## Read this before installing

- **Import paths.** The single components (Badge 12, Tabs 1, Tabs 24, Popover 1, Sonner 6, Card 14, Dropdown Menu 5, DataTable 4) import primitives from `@/components/base-ui/<name>`, but their registry dependencies are bare names (`badge`, `tabs`, …) that install to `components/ui/<name>`. Watermelon also hosts its own primitives (for example `https://registry.watermelon.sh/r/badge.json`: npm `@radix-ui/react-slot`, `class-variance-authority`, target `components/ui/badge.tsx`). Either way the imports need repointing or an alias. The dashboards already import from `@/components/ui/*`.
- **Radix-style code.** Despite the `base-ui` folder name, the components use Radix APIs (`asChild`, `data-[state=active]`, `--radix-popover-content-available-height`). DataTable 4 also uses Base UI's `data-checked:` on Checkbox. Capitalio imports `@base-ui/react` directly for one `Collapsible`.
- **recharts version clash.** Bionis and Capitalio pin `recharts@2.15.4`; the shadcn `chart` item that Library Dashboard needs pulls `recharts@3.8.0`. Choose one.
- **Hardcoded colours.** Most single components use fixed Tailwind palette classes (`sky-600`, `zinc-*`, `emerald-*`) or hex values, not theme tokens, so they ignore Nigiri's four themes until those classes are swapped for tokens.
- **Things that fight the briefs.** Sonner 6 is a toast (UI-DESIGN-BRIEF rule 1: "No toasts"); Timed Undo has a countdown (D126 has none); Bento 1, Popover 1 and Command Search lean on hover, pulses or a global `F` hotkey; Library and Bionis bring their own `ThemeProvider` with `localStorage`, and Bionis loads fonts from `cdn.jsdelivr.net`.
- **Setup the entries assume but do not list** [inferred from the class names]: Tailwind CSS v4 (in a Vite app, `tailwindcss` + `@tailwindcss/vite`), `tw-animate-css` for the `animate-in …` classes (Tabs 24, Library), a shadcn `components.json`, and `@/lib/utils` exporting `cn`. Three entries also use an `xs:` breakpoint that default Tailwind lacks.

## Entries

| Slug | Found as | Purpose | Deps it adds (npm; registry items) | Fit in Nigiri |
|---|---|---|---|---|
| [`badge-12`](badge-12/README.md) | named in §3 | Soft status pill with a dot and a label | `radix-ui`, `clsx`, `tailwind-merge`; registry: `badge` | Card status labels (New, Learning, Young, Mature, Relearning) on the deck page and the stats ledger: swap sky-* for each stage's fill token and keep the word visible. |
| [`tabs-1`](tabs-1/README.md) | named in §3 | Segmented tabs on a muted track, active tab raised on a pill | `radix-ui`, `clsx`, `tailwind-merge`; registry: `tabs` | The 7 / 30 / 90 days range switch on the Stats page. D39: draw the chosen segment in ink, not the accent (the source puts `text-primary` on the active tab). |
| [`popover-1`](popover-1/README.md) | named in §3 | Rating breakdown: one thin bar and a count per star, total on top | `lucide-react`, `radix-ui`, `clsx`, `tailwind-merge`; registry: `badge`, `button`, `popover`, `progress`, `separator` | "Your answers by button" in the stats ledger: Again, Hard, Good and Easy as four bar rows with counts. |
| [`sonner-6`](sonner-6/README.md) | named in §3 | Toast with an Undo action button | `sonner`, `radix-ui`, `clsx`, `tailwind-merge`; registry: `button` | Undo for the last rating of the session (D126), if Undo is shown as a toast. UI-DESIGN-BRIEF rule 1 says "No toasts", so the brief would need changing first. |
| [`time-undo-action`](time-undo-action/README.md) | named in §3 | Undo button with a 10-second countdown | `lucide-react`, `motion`, `react-use-measure`, `clsx`, `tailwind-merge`; registry: `utils` | Only if Undo gets a time limit. D126 is "remove last review" for the last rating of this session, with no timer, so as written it does not match. |
| [`bento-01`](bento-01/README.md) | named in §3 | Marketing bento: a 2/3 + 1/3 row, then a full-width row | `@hugeicons/core-free-icons`, `@hugeicons/react`, `lucide-react`, `motion`, `clsx`, `tailwind-merge`; registry: `utils` | The grid spans for Today's T2 desktop bento (`md:grid-cols-3`, `md:col-span-2` / `1` / `3`); the tile contents are marketing filler. |
| [`library-dashboard`](library-dashboard/README.md) | named in §3 | Full dashboard: icon + label + big number tiles, area chart, donut, sidebar and top bar | `lucide-react`, `recharts`, `radix-ui`, `clsx`, `tailwind-merge`, `recharts@3.8.0`, `class-variance-authority`; registry: `button`, `card`, `chart`, `dropdown-menu`, `input-group`, `sheet`, `sidebar`, `tooltip`, `utils` | MetricCard (icon, label, big number, context line) for the Stats bento tiles; CirculationChart as the wide-chart reference for the Stats desktop bento (v3 p9). |
| [`bionis-dashboard`](bionis-dashboard/README.md) | named in §3 | Health dashboard: KPI tiles with a "% of goal" line, score ring, bar and area charts, horizontal factor bars, a 7x5 heatmap | `lucide-react`, `recharts@2.15.4`, `radix-ui`, `clsx`, `tailwind-merge`, `class-variance-authority`; registry: `button`, `dropdown-menu`, `input-group`, `sidebar`, `utils` | KeyMetricCard for stat tiles ("9 of 12 studied" reads like its goal line); RecoveryFactorsCard for horizontal bars; RecoveryHeatmapCard is the only heatmap found (search finds none; 3 of the 12 dashboards were opened). Leave out ScoreDonut (a readiness score is deferred). |
| [`subscription-calendar`](subscription-calendar/README.md) | heatmap or calendar grid | Month calendar: 7-column day grid with indicator dots per day | `lucide-react`, `motion`, `react-icons` | The nearest thing to a month view of days studied. There is no standalone heatmap or contribution grid; Nigiri's own StudyHeatmap already covers that, so this is a month-view reference only. |
| [`capitalio-dashboard`](capitalio-dashboard/README.md) | stacked or horizontal bar chart | Wealth dashboard: a 100% stacked horizontal allocation bar with legend rows, a stacked bar chart, a donut | `@base-ui/react`, `recharts@2.15.4`, `radix-ui`, `clsx`, `tailwind-merge`, `class-variance-authority`, `lucide-react`; registry: `avatar`, `button`, `dropdown-menu`, `sidebar`, `utils` | AllocationChart is the stats ledger's single stage bar (New / Learning / Young / Mature / Relearning) with label + count rows under it (Option A, the user's choice); IncomeChart is a stacked-bar reference for reviews per day split by button. |
| [`credit-usage-card`](credit-usage-card/README.md) | stacked or horizontal bar chart | Usage card with a 75-tick segmented progress meter (single series) | `lucide-react`, `motion` | Weak fit: the tick meter could show "X of Y due cards done today". It is not a stacked bar, and the rest (billing, CSV export, Stripe label) is unrelated. |
| [`tabs-24`](tabs-24/README.md) | stat / KPI tiles | Vertical tabs over a 2x2 stat grid with trend arrows | `@tabler/icons-react`, `radix-ui`, `clsx`, `tailwind-merge`; registry: `tabs` | The 2x2 fact grid (label, number) for a Stats tile. Drop the green/red up/down arrows: Nigiri shows facts, not judgements. |
| [`card-14`](card-14/README.md) | empty state | Centred card: icon in a circle, title, one line of text, one button, close X | `lucide-react`, `radix-ui`, `clsx`, `tailwind-merge`; registry: `button`, `card` | The nearest empty state (the catalog has no empty-state entry): for example "No cards yet" on a new deck with one Add a card button. Drop the dismiss X. |
| [`dropdown-menu-5`](dropdown-menu-5/README.md) | keyboard shortcut help | Menu items with keyboard shortcuts in a right-hand column | `react-icons`, `radix-ui`, `clsx`, `tailwind-merge`; registry: `button`, `dropdown-menu` | The shortcut column (`DropdownMenuShortcut`) styling for the review shortcut-help sheet (Space, 1–4). The menu itself is not needed. |
| [`command-search`](command-search/README.md) | keyboard shortcut help | Command palette: sectioned results, arrow-key navigation, `<kbd>` hints, Esc to close | `lucide-react`, `motion` | A desktop keyboard-help or quick deck-search reference; the `<kbd>` styling and Esc handling are the reusable parts. |
| [`continuous-tabs`](continuous-tabs/README.md) | segmented control | Pill tabs with a sliding active background (motion `layoutId`) | `motion` | An alternative 7 / 30 / 90 switch to Tabs 1, with a sliding dark pill (dark-for-chosen matches D39's ink, not accent). |
| [`data-table-4`](data-table-4/README.md) | filterable list | Filter bar (search with icon, min/max ranges, a select) over a table | `lucide-react`, `radix-ui`, `clsx`, `tailwind-merge`; registry: `avatar`, `badge`, `checkbox`, `input`, `label`, `select`, `table` | The deck page's card search and stage filter (v3 p3): the search input with its icon and the select; the table and price / rating ranges are not needed. |
| [`revealing-cards`](revealing-cards/README.md) | flashcard or quiz card | Draggable card stack: drag a card far enough and it moves to the back | `framer-motion` | No flashcard, flip-card or quiz entry exists. This swipe stack is the closest; reference only, since Nigiri rates with buttons and nothing should depend on a drag. |
| [`onboarding-screen`](onboarding-screen/README.md) | onboarding | Two-panel onboarding step: 3-part step bar, form on the left, live preview on the right | `lucide-react`, `motion`, `react-icons` | The onboarding's two-column desktop layout (D122): step bar and form on the left, a preview panel on the right that hides below `md`. |
| [`onboarding-checklist`](onboarding-checklist/README.md) | onboarding | Collapsible "Getting started" checklist with a tick progress bar and an n/m count | `lucide-react`, `motion` | Today's Getting started tile: the n/m count, the tick bar and the step rows. |

## Not found

- **Heatmap / contribution grid:** no standalone entry. The only heatmap found is `RecoveryHeatmapCard` inside Bionis Dashboard (a fixed 7 x 5 grid); only Library, Bionis and Capitalio of the 12 dashboards were opened. The 25 Calendar entries are date pickers; Subscription Calendar is the nearest month grid.
- **Flashcard or quiz card:** none ("flashcard", "flip card", "quiz" searches return unrelated cards). Revealing Cards (a drag stack) is the nearest.
- **Empty state:** no dedicated entry or category. Card 14 is the nearest shape.
- **Stacked bar as a single component:** none; the stacked bars live inside Capitalio Dashboard.
- Looked at and not saved: ButtonGroup 12 (no selected state), Tooltip 8 (hover-only shortcut hint), Stats 1–4 (marketing numbers, already rejected in §3), Onboarding Setup, Filter Disclosure, Sheet 7, DatePicker 13.

## Union of npm dependencies for this whole set

Each package with the entries that need it. Versions appear only where Watermelon or shadcn gave one. "Listed by" means the entry's own dependency list; "via registry items" means a shadcn registry item the entry depends on needs it, per the shadcn MCP listing. `recharts` appears three ways (unpinned, `2.15.4`, `3.8.0`): install one version only.

- `@base-ui/react`: listed by capitalio-dashboard
- `@hugeicons/core-free-icons`: listed by bento-01
- `@hugeicons/react`: listed by bento-01
- `@tabler/icons-react`: listed by tabs-24
- `class-variance-authority`: via registry items for library-dashboard, bionis-dashboard, capitalio-dashboard
- `clsx`: via registry items for badge-12, tabs-1, popover-1, sonner-6, time-undo-action, bento-01, library-dashboard, bionis-dashboard, capitalio-dashboard, tabs-24, card-14, dropdown-menu-5, data-table-4
- `framer-motion`: listed by revealing-cards
- `lucide-react`: listed by popover-1, time-undo-action, bento-01, library-dashboard, bionis-dashboard, subscription-calendar, credit-usage-card, card-14, command-search, data-table-4, onboarding-screen, onboarding-checklist; via registry items for capitalio-dashboard
- `motion`: listed by time-undo-action, bento-01, subscription-calendar, credit-usage-card, command-search, continuous-tabs, onboarding-screen, onboarding-checklist
- `radix-ui`: via registry items for badge-12, tabs-1, popover-1, sonner-6, library-dashboard, bionis-dashboard, capitalio-dashboard, tabs-24, card-14, dropdown-menu-5, data-table-4
- `react-icons`: listed by subscription-calendar, dropdown-menu-5, onboarding-screen
- `react-use-measure`: listed by time-undo-action
- `recharts`: listed by library-dashboard
- `recharts@2.15.4`: listed by bionis-dashboard, capitalio-dashboard
- `recharts@3.8.0`: via registry items for library-dashboard
- `sonner`: listed by sonner-6
- `tailwind-merge`: via registry items for badge-12, tabs-1, popover-1, sonner-6, time-undo-action, bento-01, library-dashboard, bionis-dashboard, capitalio-dashboard, tabs-24, card-14, dropdown-menu-5, data-table-4

Not counted above: `react` (already in the app), and the setup packages in "Read this before installing". Packages needed by only one weak or reference-only entry: `framer-motion` (Revealing Cards), `@hugeicons/*` (Bento 1), `@tabler/icons-react` (Tabs 24), `react-use-measure` (Timed Undo), `sonner` (Sonner 6, plus `next-themes` if its `<Toaster />` comes from shadcn's `sonner` item), `@base-ui/react` (Capitalio's sidebar only).
