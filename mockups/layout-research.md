# Layout research: deck stats, card labels and Today's bento

_Research note for revision R-D (D128), written 2026-11-27. Nothing here is decided. The user picks in **Choose** at the end; everything else is evidence and sketches._

**How to read the sources.** Each claim says where it came from:
- **[read]**: I opened and read that page.
- **[summary]**: I only saw a search engine's summary, because the page blocked me or I didn't open it.
- **[seen]**: a screenshot I took and looked at.
- **[inferred]**: my own reasoning, not something a source says.

I didn't use Anki, RemNote, Quizlet and the rest on a phone. What I say about them comes from their help pages.

**Screenshots made for this note**
- `screenshots/research/current/`: Nigiri as it is now, at all 7 sizes. Today and Progress use `?seed=history`; the deck page uses `?seed=stages` (`#/deck/bio`). The script reported no overflow or console errors.
- `screenshots/research/watermelon/`: two Watermelon dashboards at desktop size. Its site turns phone previews off, so there are no phone shots.

---

## 1. What we have now

### Today on a phone (390 wide) [seen]
- **Good:** the Study tile is clear: the date, a big "30 cards due", one filled **Review 30 cards** button, the minutes line, then an outlined Add card.
- **Problem:** the You tile comes second. It holds the rank, the XP bar, the streak, a 4-week calendar and See progress, and it's about 500px tall, more than half the screen. The Decks heading starts about 1,225px down, so you scroll about one and a half screens to reach your decks. The v3 brief (p3) asks for the opposite: "next study action, due work and accessible decks first. Keep streaks compact; detailed calendars and charts belong away from the main study path."
- **Problem:** Last 7 days also appears on Progress, so it's the same chart twice.
- **Problem:** each deck row has a thin stage bar with no words beside it (the words exist only for screen readers). On a phone the four bars look much the same.

### Today on desktop (1440) [seen]
- The Study tile has an empty right half: the number and button use about 350px of its 510px.
- The sidebar already lists every deck, and the Decks tile lists them again just beside it.
- The two rails are roughly balanced. This is fine and isn't urgent.

### Progress [seen]
- **The Days studied heatmap is half empty.** With 8 weeks of history, the Aug–Sep columns are blank dots. Its line counts those blank months: "Studied on 40 of the last 117 days".
- **Ranks is very long:** 10 rows of 56px badges, about 700px on a phone. v3 p3 asks for "useful current/next sushi-rank information" instead.
- Last 7 days repeats Today's tile.
- There are no learning stats here, which is right: v3 moves them into each deck.

### Deck page [seen + code]
- **The cover has a 3-part bar** with the words "4 solid, 5 learning, 3 new". It's a good start, but you can't tap a part, and you can't tell which cards are in which part.
- The cards in the list show no status.
- **Today's stages (D74, `src/lib/xp.ts` `stageOf`):** New, Learning, and Solid. Solid means the gap is 14 days or more. v3 p8 asks for five instead: New, Learning, Young, Mature (21 days, Anki's rule) and Relearning, plus a separate "Missed last time" flag.
- **Data:** reviews are already indexed by `deckId` and `cardId`, and each one stores its rating (ts-fsrs `Revlog`). `useReviewHistory()` (`src/app/hooks.ts`) drops the rating, though. So per-deck stats need their own reader, which v3 p10 also says.

---

## 2. Research: how other apps do it

### 2a. Learning apps

| App | What it shows, and the order | Charts | How it explains card states | Phone vs desktop | Lesson for Nigiri |
|---|---|---|---|---|---|
| **Anki** [read] | **Stats screen:** Today (text), Future due, Calendar, Reviews, Card counts, Review time, Intervals, Ease (or FSRS Stability, Difficulty, Retrievability), Hourly, Answer buttons, and a True retention table. **Scope:** the selected deck plus its subdecks, or a "Collection" box for everything. **Ranges:** 12 months, all history, or deck life. | Forecast bars; a calendar heatmap; review bars coloured by mature, young, relearning and learning; a **pie of card counts with exact counts and a total**; answer-button counts with % correct. | **Manual:** New = "never studied", Learning = "seen for the first time recently", Review split into **Young (under 21 days) and Mature (21 days or more)**, Relearn = "forgot in the review stage". **Browser:** suspended cards are yellow rows, and a suspended or buried card's due date is in brackets. | Not checked. The manual describes desktop: one long column of 13+ charts [inferred]. | v3's five states and its 21-day line come from here. Exact counts and a total beside the chart are what v3 asks for. Thirteen charts is far too many for a student. |
| **FSRS Helper add-on** [summary] | Rescheduling from full history. Its True Retention table (Shift + Stats) is now built into Anki as "Retention stats". | A table of percentages. | n/a | n/a | Forum users call the built-in table ugly. A grid of percentages reads as expert-only [inferred]. |
| **RemNote** [read] | **Stats tab:** a year heatmap (days studied, longest streak, goals), "Cards over time" weekly bars with a 12-week average, a 30-day "Upcoming cards" forecast (labelled an estimate), a Learning progress column. **Per document:** an exam progress bar. **Per card:** a metadata page. | Heatmap, bars, solid vs outlined forecast bars. | **Mastery levels by gap:** New, Acquiring (under 3 days), Growing (3 days to 3 weeks), Solidifying (3 weeks to 3 months), Retaining (3 months or more), Stale (overdue). The help page admits the thresholds are subjective. **Explained with** hover tooltips, "?" icons on table headers, and a filter on the Cards table by mastery level. | Explained through hover, which a phone doesn't have [inferred]. | Plain growth words ("Growing") are friendlier than "Young". Filtering the card list by level is the useful action. |
| **Quizlet** [summary; help page returned 403] | **Progress** (Plus only) sorts a set's terms into **Not studied, Still learning and Mastered**, from right and wrong answers. | Three groups. The exact chart wasn't described. | **Each group is a door:** tap it to study only those terms. Thresholds aren't published. | Syncs between web and app. | "Tap a group, get those cards" is exactly what v3 means by "legend entries open the relevant cards". |
| **Brainscape** [summary] | After each card you rate confidence 1 to 5. Deck **Mastery %** is a weighted average of the ratings. | A progress bar. | One number. Its own guidance warns against getting excited by the bar moving. | n/a | One percentage hides what's behind it. v3 rules this out: say "Cards studied", not "Mastered". |
| **Mochi** [summary] | A review heatmap on the dashboard (v1.19.2), and a deck-page progress bar that leaves archived cards out of "unlearned". | Heatmap, bar. | n/a | A 2023 review wished the bar were more prominent and found no total card count anywhere. | Always show the total, and say what's left out (suspended cards). |
| **Duolingo** [read: core tabs post] | Tiered headers, very few type styles, "whitespace separates components instead of boxing each one". Profile has a Statistics section and Personal records [summary]. | n/a | n/a | Phone first. | **Stats live on the profile, not on home.** Fewer boxes. |
| **Memrise** [summary] | **My Words:** words learned vs learning; you can mark a word known or difficult, and launch Review or Difficult Words sessions. **My Activities:** a week or month of words learned and reviewed. | Lists more than charts. | Learned / learning / difficult. | Phone. | A "difficult words" list works like v3's **Missed last time** door. |

### 2b. Other apps with strong dashboards

| Reference | What it does | Lesson for Nigiri |
|---|---|---|
| **Apple Fitness, Summary tab** [summary] | iOS 14 merged rings, trends and awards into one scroll. Since iOS 18 you can add, remove and reorder its cards. Trends need 180 days of data before they appear. | Don't show a trend until there's enough data, as Nigiri already hides zero lines. A fixed order is simpler than letting people rearrange tiles [inferred]. |
| **Apple Health, Summary** [summary] | Pinned items come first, then Trends (tap a chart for more), then Highlights lower down. | Today's things on top, history lower down. This matches v3 p3. |
| **GitHub contributions** [read] | A graph of the past year, then an activity overview and a timeline. The page doesn't document the colour scale or what hover shows. | Nigiri already has this (`StudyHeatmap`) [seen]. Its gap is the empty months at the start. |
| **Linear dashboards** [read] | Start from a purpose. Glanceable dashboards should be dense and quick. Pair each number with context, such as this week vs last week. The median workspace makes only two dashboards. | One stats page per deck, with one job: what's going on with these cards? Give each number its context ("of 12 cards"). |
| **Vercel dashboard** [summary] | Navigation moved into a sidebar, with a floating bottom bar for one-handed phone use. The overview shows a card per project with its status, and you choose which number each card shows. | One card per deck with one number is the idea behind Today option T3 [inferred]. |
| **Bento grids** [read: freeCodeCamp; summary: others] | Vary the tile sizes so size shows importance. Keep it to 9 boxes or fewer. Colour, type and placement also show priority. At narrow widths the boxes stack in order. **Pitfalls:** dense grids overwhelm, and the compartments can be hard for screen-reader and keyboard users. Other guides say one job per tile, and use a bento only when the content has a real hierarchy. Apple is credited with making it popular on its product pages, though the sources disagree on when. | Nigiri's rule that DOM order is reading order already handles the screen-reader risk. "One job per tile" argues for splitting the You tile. |
| **Watermelon dashboards** [seen] | **Library:** tiles with an icon and label, a big number and one context line ("+34 vs last month"), a row of quick actions, an area chart and a donut. **Bionis:** a "Score 78" ring and tiles like "82% of 10,000 goal". | The **label, number, context line** tile shape fits Nigiri. The score ring is a readiness number, which is deferred, so leave it out. |

### 2c. What the research adds up to
1. **Every count opens its cards.** Quizlet's groups, RemNote's mastery filter, Memrise's Difficult Words and v3 p9 all agree, and it keeps charts and lists from ever disagreeing.
2. **Exact counts beside the chart, plus a total**, as in Anki's card counts. Say what's left out, such as suspended cards (Mochi's archived cards).
3. **Plain words for the states.** RemNote's "Growing" and Quizlet's "Still learning" read more easily than Anki's "Young" and "Mature" [inferred]. v3 names Anki's words, which makes this a choice for the user (see Choose).
4. **Home is for acting; history lives one level down** (Apple Health, Duolingo, v3 p3).
5. **No hover-only explanations.** RemNote and Anki explain by hover, which doesn't exist on a phone. Nigiri needs a tap-to-open sheet.

---

## 3. Watermelon UI catalog

**The big catch first.** Every Watermelon entry is built for **Tailwind plus the shadcn registry**: it imports `cn` from `@/lib/utils`, `@/components/ui/card`, base-ui or Radix primitives, and its install command is `npx shadcn add …`. Nigiri has no Tailwind and no `components.json`. Installing any entry would bring Tailwind, `tailwind-merge`, `clsx` and an icon library, and often `motion`, `recharts` or `sonner` too. **So use these as visual references and rebuild them in plain CSS with Nigiri's tokens. Install nothing.**

Also, the catalog's dependency lists don't always match the source. Bento 1's search entry lists `react-icons, clsx, tailwind-merge`, but its source imports `motion`, `lucide-react` and `@hugeicons/*`. `compose_page` returned only "Error page" blocks for all five sections of a stats page, so it wasn't useful.

| Entry (kind / slug) | What it offers | npm dependencies (catalog, or source where I opened it) | How to adapt for Nigiri | Verdict |
|---|---|---|---|---|
| **Bento 1** (blocks / `bento-01`) [source read] | A marketing bento: a 2/3 + 1/3 row, then a full-width row, with hover animations. | `motion`, `lucide-react`, `@hugeicons/*` (+ Tailwind) | Take only the span pattern: a wide tile, a narrow tile, then a full-width row. Drop the hover motion (rule 9: nothing depends on hover). | Layout idea only |
| **Bento 2** (blocks / `bento-02`) | Same family. Desktop preview only. | `react-icons, clsx, tailwind-merge` (catalog) | n/a | Skip |
| **Stats 1–4** (blocks / `stats-1`…`stats-4`) [stats-2 source read] | Marketing number sections: a 6xl metric, a gradient accent bar, an uppercase pill label, and **infinite** float and shimmer on hover. | `react-icons, lucide-react` (+ Tailwind) | Only the label, number, context order. Gradients, all-caps labels and infinite motion all break the brief. | Avoid |
| **Library Dashboard** (dashboards / `library-dashboard`) [seen] | Tiles with an icon and label, a big number and a context line; quick actions; an area chart and a donut. | `lucide-react`, **`recharts`** | The tile shape fits Option B. Draw charts in CSS or SVG, never with recharts (a new dependency). | Reference |
| **Bionis Dashboard** (dashboards / `bionis-dashboard`) [seen] | A health dashboard: a score ring, tiles with a "% of goal" line, a "Last 7 days" range button. | `lucide-react`, **`recharts`** | Its context line ("82% of 10,000 goal") is like "9 of 12 studied". Leave out the score ring, which is a readiness number. | Reference |
| **Tabs 1** (components / `tabs-1`) | Segmented tabs on a muted track, with the active one raised onto a pill. | None listed; built on shadcn's Tabs [inferred] | Rebuild as a 7 / 30 / 90 days switch with `aria-pressed` buttons. **Draw the chosen segment in ink, never the accent** (D39: the accent never means "chosen"). | Use the pattern |
| **Tabs 24** (components / `tabs-24`) [source read] | A 2×2 grid of stats with green and red trend arrows. | `@tabler/icons-react` | The 2×2 fact grid fits Option B. **Drop the green/red "good/bad" arrows** (facts, not judgements). | Part only |
| **Popover 1** (components / `popover-1`) [source read] | A rating breakdown: one row per star, a thin bar and a count, with the total on top. | `lucide-react`; registry: badge, button, popover, progress, separator | **"Your answers by button":** Again, Hard, Good and Easy as four rows of bars with counts, like Anki's answer buttons. Plain divs. | Use the pattern |
| **Badge 12 / 13 / 15** (components) | A soft pill with a dot and a label ("In Progress", "Done"). | none | The card status label: ink text, the stage's fill swatch as the "dot", and the word always shown. | Use the pattern |
| **Badge 7** (components) | A ghost badge with a small dot. | none | A quieter label for card rows. | Option |
| **Tooltip 6** (components) | An info tooltip with an icon, a bold heading and a short paragraph. | `react-icons` | It's hover-based, so use its **content shape** (heading plus 1–2 lines) inside a tap-opened sheet instead. | Content only |
| **Sheet 2** (components) | A sheet that opens from any side. | `react-icons` | Nigiri already has this pattern in `EditSheet` (a sheet on phones, a dialog on desktop). Reuse it for the info panel. | Already have |
| **Tooltip 8, Dropdown Menu 5** (components) | Keyboard-shortcut hints beside menu items. | `react-icons` | Style the key names (Space, 1–4) as `<kbd>` in a shortcut-help sheet (R-A). | Use the pattern |
| **Sonner 6** (components) | A toast with an Undo button. | **`sonner`** (a new dependency) | UI-DESIGN-BRIEF rule 1 says **"No toasts."** Show Undo as a text button and one status line instead. | No |
| **Timed Undo Action** (animated / `time-undo-action`) [source read] | An undo button with a 10-second countdown. | `motion`, `react-use-measure`, `lucide-react` | A countdown adds time pressure, and D126's undo is "last rating of this session", with no timer. | No |
| **Onboarding Checklist** (animated) | A step checklist with progress. | `motion` | Nigiri already has the Getting started tile (plan §8c). | Already have |
| **DataTable 4** (components) | A filter bar: name search, ranges, availability. | `lucide-react` | A search field plus stage chips for the deck page's card search and filter (v3 p3). Plain CSS. | Later |
| **Calendars 1–21** (components) | Date pickers. There's **no heatmap** in the catalog. | various (`react-day-picker`, `date-fns`) | Nigiri's own `StudyHeatmap` is already better. | Skip |
| Flashcard or quiz components | **None found** ("flashcard quiz flip card study" returned unrelated cards). | n/a | n/a | n/a |

---

## 4. Design plan, checked against the brief (frontend-design, passes 1 and 2)

**Fixed by the brief, so not up for grabs**
- The four themes. Snow shown here: page `#F5F7FC`, ink `#17243C`, secondary `#4C576A`, rules `#DBDEE5`, accent and progress `#3158C9`, error `#B91C1C`.
- Bricolage Grotesque for headings and big numbers, and Atkinson Hyperlegible Next for body text.
- Index-card tiles: Surface, a 1px rule, a 16px radius, no shadow.
- One filled button per screen.

**Stage fills, shapes before colours.** Each stage gets its own fill, all made from the **Progress colour** (the heatmap's 15 / 40 / 100% steps already work this way):

| Stage | Fill |
|---|---|
| Mature | `##` solid progress |
| Young | `==` about 55% |
| Learning | `::` about 25% |
| Relearning | `//` 25% with a hatch in secondary ink |
| New | `[]` empty, outlined |

- **Missed last time** is never a fill: error-red words with a "!" mark.
- Neighbouring slices are separated by a 2px gap in the page colour, so they don't depend on contrast with each other [inferred technique].
- The ui-designer measures every step in all four themes, including Midnight.

**Principles**
1. **Words beside every chart.** The bar or ring is the picture; the ruled rows are the facts.
2. **Every count opens its cards.**
3. **Nothing depends on hover.** Everything opens on a tap, and the keyboard works too.

**What I changed after checking the plan (pass 2)**
- **Dropped a row of KPI tiles as the top of the stats page.** "Big number, small label" tiles are the generic dashboard default. They sit in Option B only, capped at four, each a plain number with a context line and no icons.
- **Dropped green/red trend arrows,** because they judge instead of stating facts.
- **Dropped coloured icon squares and all-caps labels** from the Watermelon references.
- **Didn't use v3's suggested label colours** (light green, blue) as the default. In Nigiri, green and blue are **deck** highlighter colours, and blue sits next to the Cobalt and Sky accents. D39e says deck colours and the accent never swap roles. This goes to the user as a choice.

---

## 5. Per-deck statistics: three options

**True for all three options (from v3 pp 8–10 and the brief):**
- **Route:** `#/deck/:deckId/stats`. The deck's name stays visible and Back returns to the deck page.
- **This deck only:** no "All decks" view. XP and streak stay on Progress.
- **Counts:** each card is counted once. **Suspended cards are listed apart, never as a slice.** "Missed last time" is a separate red line, never a slice.
- **Empty deck:** no ring or bar and no percentages. Show one line ("No cards yet") and Add card.
- **Words for every chart:** each chart has a text or table version. Tapping a bar shows its dates and exact counts; nothing needs hover.
- **History:** charts read the **full** review history through a new stats reader, never the 7-day snapshot.
- **No new npm packages.** Bars and the stage strip are plain CSS. A ring would be SVG circles with `stroke-dasharray`, exactly like Today's `GoalRing`.
- **Topics (v3 p9)** need a topic field on cards, which doesn't exist. **Undecided,** so the sketches only mark where topics would go.

The sample numbers below are AP Bio unit 4: 12 cards in study (3 Mature, 3 Young, 2 Learning, 1 Relearning, 3 New), plus 1 suspended, 2 missed last time, and 41 answers this week.

### Option A: "Ruled ledger" (one bar, and rows that open cards)

**The idea:** the deck page's existing bar grows up. Under it, each stage is a ruled row, like the Decks list: a swatch, the word, the count, the %, and a chevron.

**Phone**
```
+--------------------------------------+
| < Back                               |  deck colour wash, as on the deck page
| AP Bio unit 4                        |
| Stats                                |
| 12 cards, plus 1 suspended           |
+--------------------------------------+
| Where your cards are now             |
| [##########|########|::::|//|[      ]]  one bar, sized by count
|--------------------------------------|
| ##  Mature       3    25%         >  |  each row opens those cards
| ==  Young        3    25%         >  |
| ::  Learning     2    17%         >  |
| //  Relearning   1     8%         >  |
| []  New          3    25%         >  |
|--------------------------------------|
| Suspended        1  not counted   >  |
| (i) What the labels mean             |  opens the legend sheet
+--------------------------------------+
| ! Missed last time: 2 cards       >  |  error-red words, its own row
+--------------------------------------+
| Your answers        (7d) 30d  90d    |  chosen segment drawn in ink
|                                      |
|   E                       E          |  stacked per day, Again at the
|   G     G           G     G     G    |  bottom: A Again, H Hard,
|   G     G     G     G     G     H    |  G Good, E Easy
|   H     A     G     A     G     A    |
|  Sat   Sun   Mon   Tue   Wed   Thu  Today
| 41 answers: 6 Again, 5 Hard, 26 Good,|  the text twin, always shown
| 4 Easy.          Show as a table  >  |
+--------------------------------------+
```

**Desktop** (if the user picks the bento; otherwise the same thing in one 45rem column)
```
+-----------------------------------------------------------------------------------------+
| < Back    AP Bio unit 4: Stats                                    12 cards, 1 suspended |
+--------------------------------------------+--------------------------------------------+
| Where your cards are now                   | ! Missed last time            2 cards   >  |
| [##########|########|::::|//|[        ]]   |--------------------------------------------|
| ##  Mature       3   25%                >  | Studied (at least one review)   9 of 12    |
| ==  Young        3   25%                >  | Due now                       3 cards   >  |
| ::  Learning     2   17%                >  |                                            |
| //  Relearning   1    8%                >  | Your answers by button, last 30 days       |
| []  New          3   25%                >  | Again  ===             6                   |
| Suspended        1   not counted        >  | Hard   ==              5                   |
| (i) What the labels mean                   | Good   =============  26                   |
|                                            | Easy   ==              4                   |
+--------------------------------------------+--------------------------------------------+
| Your answers over time                                              (7d) 30d  90d      |
|  a wide stacked bar per day (per week for 90 days) ..................................   |
|  41 answers: 6 Again, 5 Hard, 26 Good, 4 Easy.                     Show as a table  >  |
+-----------------------------------------------------------------------------------------+
```

**Tiles**
- **Now:** the stage bar and ledger.
- **Missed last time:** its own red row.
- **Facts:** studied, due now.
- **Answers by button:** horizontal bars, from Popover 1 and Anki's answer buttons.
- **Answers over time:** stacked columns, extending today's `WeekTile` bars.

**Charts:** one horizontal stacked bar, horizontal count bars, stacked columns.
**Inspired by:** Anki's card counts (exact counts and a total), Quizlet's groups as doors, Linear's "number plus context", Watermelon Popover 1 and Tabs 1. Nigiri's own deck rows and deck bar.
**Card label style:** an outlined ink pill with the stage's fill swatch on its left, e.g. `[== Young]`, so the label matches the ledger row.
**Trade-off:** the calmest and most "Nigiri" option, and it reuses what exists, but it's the least eye-catching. There's no single picture to remember.

### Option B: "Ring and facts" (a donut with fact tiles, the most dashboard-like)

**The idea:** like Apple's Fitness rings or a Watermelon dashboard. A ring with the total in the middle, a two-column legend of buttons, then four small fact tiles.

**Phone**
```
+--------------------------------------+
| < Back                               |
| AP Bio unit 4                        |
| Stats                                |
+--------------------------------------+
|              .-''''''-.              |
|            /  .-''-.   \             |
|           |  |  12  |  |            |  ring: one arc per stage,
|           |  | cards |  |           |  2px gaps, total in the middle
|            \  `-..-'   /             |
|              `-......-'              |
| [## Mature 3   ] [== Young 3      ]  |  legend = buttons, each opens
| [:: Learning 2 ] [// Relearning 1 ]  |  its cards (tiny slices stay
| [[] New 3      ] [(i) Labels      ]  |  reachable here)
| Suspended: 1, not in the ring     >  |
+--------------------------------------+
+------------------+-------------------+
| Missed last time | Studied           |  fact tiles: label, number,
| 2 cards        > | 9 of 12           |  one context line. No icons,
+------------------+-------------------+  no arrows.
| Due now          | Answers this week |
| 3 cards        > | 41                |
+------------------+-------------------+
+--------------------------------------+
| Your answers        (7d) 30d  90d    |
| stacked bars, as in A                |
+--------------------------------------+
```

**Desktop** (a 3-column bento with spans)
```
+--------------------------------+----------------------+----------------------+
| Where your cards are now       | ! Missed last time   | Studied              |
|          .-''''-.              | 2 cards           >  | 9 of 12              |
|        /  12     \             +----------------------+----------------------+
|        \  cards  /             | Due now              | Answers this week    |
|          `-....-'              | 3 cards           >  | 41                   |
| legend buttons, two columns    |                      |                      |
+--------------------------------+----------------------+----------------------+
| Your answers over time (spans all three columns)              (7d) 30d  90d   |
+-------------------------------------------------------------------------------+
```

**Tiles:** a ring tile (spanning two rows on desktop), four fact tiles, and a wide chart.
**Charts:** a donut, plus stacked columns.
**Inspired by:** Apple Fitness rings, Anki's card-count pie, Watermelon Library and Bionis (tile shape), Tabs 24's 2×2 fact grid (without its arrows), Linear's metric blocks.
**Card label style:** a pill filled with the stage's tint and ink text, `(Young)`, so it echoes the ring's arcs.
**Trade-off:** the most glanceable and "app-like", but tiny slices (1 card = 8%) are hard to see and tap, so the legend has to do the work. The tiles also risk the generic SaaS-card look, and "Due now" repeats the deck page.

### Option C: "Sort the pile" (the stats filter the card list)

**The idea:** like Quizlet's groups and RemNote's mastery filter. The bar's parts and a row of chips are **filters**, and the card list below shows only that stage, with a label on every card. The chart and the list can never disagree, because they're one thing.

**Phone**
```
+--------------------------------------+
| < Back                               |
| AP Bio unit 4                        |
| Stats                                |
| [##########|########|::::|//|[    ]] |  each part is a button
+--------------------------------------+
| Show                                 |
| (All 12) (Mature 3) (Young 3)        |  chips WRAP to new lines;
| (Learning 2) (Relearning 1) (New 3)  |  never scroll sideways (rule 8)
| (! Missed last time 2) (Suspended 1) |
+--------------------------------------+
| Mature: 3 cards                      |  heading repeats the filter
|--------------------------------------|
| Cristae                  [## Mature] |
| The folds of the inner membrane    > |
|--------------------------------------|
| NADH                     [## Mature] |
| Carries electrons to the electron. > |
|--------------------------------------|
| ATP synthase             [## Mature] |
| The enzyme that makes ATP as H+... > |
+--------------------------------------+
| > Your answers (7d / 30d / 90d)      |  folded away by default
+--------------------------------------+
```

**Desktop** (two panes)
```
+-------------------------------+-----------------------------------------------------------+
| AP Bio unit 4: Stats          | Mature: 3 cards                                           |
| [######|#####|::|/|[   ]]     |-----------------------------------------------------------|
| ( ) All               12      | Cristae          The folds of the inner membra  [Mature] >|
| (o) Mature             3      | NADH             Carries electrons to the elec  [Mature] >|
| ( ) Young              3      | ATP synthase     The enzyme that makes ATP as   [Mature] >|
| ( ) Learning           2      |                                                           |
| ( ) Relearning         1      |                                                           |
| ( ) New                3      |                                                           |
| ( ) ! Missed last time 2      |                                                           |
| ( ) Suspended          1      |                                                           |
|-------------------------------|                                                           |
| Your answers, 30 days         |                                                           |
| small stacked bars + text     |                                                           |
+-------------------------------+-----------------------------------------------------------+
```

**Tiles:** a filter panel and a card list, with the answers chart folded away.
**Charts:** one stacked bar used as a control, plus small stacked columns.
**Inspired by:** Quizlet Progress, RemNote's Cards table filter, Memrise My Words and Difficult Words, the Anki browser, Watermelon DataTable 4 and Badge 12.
**Card label style:** a badge on **every** card row, here and on the deck page.
**Trade-off:** the most useful ("show me what I keep missing") and charts can't disagree with lists, but it's busier on a 320px phone. It also overlaps the deck page's card list, and the history chart gets less room.

### Card status labels (shared by all options; v3 p8)

**Where the label goes:** a small written badge, then an info button, **above the question**, before the answer is shown. A forgotten card shows both of its labels.

**Review on a phone**
```
+--------------------------------------+
| x          AP Bio unit 4    12 left  |
|--------------------------------------|
| [// Relearning] [! Missed last time] (i)   info button: about 44px tap area
|                                      |
| Where does glycolysis happen?        |  the question keeps the biggest type
|                                      |
|            [ Show answer ]           |
+--------------------------------------+
```

**The info sheet** (a sheet on phones, a panel anchored to (i) on desktop; reuse `EditSheet`'s pattern)
```
+--------------------------------------+
| Relearning                     Close |
|--------------------------------------|
| You knew this card, then missed it.  |  placeholder copy:
| It comes back soon, then at longer   |  the ui-designer writes it
| gaps again.                          |
|                                      |
| Missed last time: you tapped Again   |
| the last time it came up.            |
|                                      |
| Next review     Today, 4:12 PM       |
| Last review     Today, 4:11 PM       |
|                                      |
| > What the labels mean               |  expands the 5-row legend
+--------------------------------------+
```

**Rules for the sheet (v3 p8, the brief):**
- Opening it never shows the answer, rates or reschedules the card.
- Escape, Close and the scrim all close it, and focus goes back to (i).
- The rating keys and the Space / 1–4 shortcuts are blocked while it's open.
- "Mature" copy never suggests "learned forever".
- No scheduler words on screen ("interval", "stability"); rule 2 only allows them on "How Nigiri picks your cards". Say "comes back in about 9 days" instead.

---

## 6. Today's bento: three options

**True for every option (v3 p3):** on phones the order is Study, then Tests, then Decks, and only then "you" things. The 4-week calendar leaves Today, because Progress has the heatmap. R-A's **Continue <deck>** sits in the Study tile as an outlined button under Review, placed by R-A's plan.

### T1: "Study path first" (move things, keep the two rails)

**Phone**
```
+--------------------------------------+
| Nigiri                               |
+--------------------------------------+
| Friday, Nov 27                 (Nigi)|  Study, unchanged
| 30 cards due                         |
| [ Review 30 cards ]   filled         |
| About 10 minutes.                    |
| Every rating saves, so you can stop  |
| anytime.                             |
| ( Continue AP Bio unit 4 )   R-A     |
| ( + Add card )                       |
+--------------------------------------+
| Tests     (only with a test ahead)   |
+--------------------------------------+
| Decks                   ( + New deck)|  moved up: starts ~1 screen
| | Gatsby vocab   8 cards    4 due  > |  down instead of ~1.5
| | US History unit 2         6 due  > |
| | AP Bio unit 4  12 cards   8 due  > |
| | Spanish verbs  60 cards  12 due  > |
+--------------------------------------+
| (rank) Yellowtail, level 17          |  You, compact: one strip
| 12 days in a row   M T W T F S S     |  this week's 7 days only
| See progress                       > |
+--------------------------------------+
```

**Desktop (64em and up, sidebar on)**
```
| sidebar | +-------------------------------------+ +------------------------------+
|         | | Study (as now; Continue beside       | | You, compact strip           |
|         | | Review fills the empty right half)   | | (rank, streak, this week)    |
|         | +-------------------------------------+ +------------------------------+
|         | | Tests                               | | Last 7 days (bars)           |
|         | +-------------------------------------+ +------------------------------+
|         | | Decks (could drop to "Due by deck":  |
|         | | only decks with cards due, since the |
|         | | sidebar lists them all)              |
|         | +-------------------------------------+
```

**Tiles:** Study, Tests, Decks, a compact You.
**Inspired by:** Apple Health (pinned first, history lower), Duolingo (stats on the profile), v3 p3.
**Trade-off:** the smallest change and the safest for daily use, but desktop stays much as it is today.

### T2: "One big tile, small single-job tiles" (a true 3-column bento on desktop)

**Desktop**
```
+--------------------------------------------------+------------------------+
| Study (spans 2 columns)                          | Streak                 |
| Friday, Nov 27            30 cards due           | 12 days in a row       |
| [ Review 30 cards ]  ( Continue AP Bio unit 4 )  | M T W T F S S          |
| About 10 minutes. Every rating saves...          | Best: 20 days          |
+------------------------+-------------------------+------------------------+
| Tests                  | Decks (spans 2 columns, 2 rows)                  |
| AP Bio: Fri, in 3 days | | Gatsby vocab      8 cards           4 due  > |
| 30 of 35 studied       | | US History unit 2 10 cards          6 due  > |
+------------------------+ | AP Bio unit 4     12 cards          8 due  > |
| Today's goal (ring)    | | Spanish verbs     60 cards         12 due  > |
| 40 of 50 XP            |                                                  |
| Yellowtail, level 17 > |                                                  |
+------------------------+--------------------------------------------------+
```

**Phone:** the same tiles stack in DOM order: Study, Tests, Decks, Streak, Goal and rank. Last 7 days lives on Progress only.

**Tiles:** Study (wide), Streak, Tests, Goal and rank, Decks (wide and tall).
**Inspired by:** Apple's bento product grids (size means importance), freeCodeCamp's "9 boxes or fewer", "one job per tile", Watermelon Bento 1's span pattern.
**Trade-off:** splitting "You" into small one-job tiles reads clearly, but three columns with heights set by content are harder to keep balanced at 1024, 1152 and 1440 widths. More layout work.

### T3: "Decks as tiles" (each deck is a tile)

**Phone**
```
+--------------------------------------+
| Friday, Nov 27        30 cards due   |
| [ Review 30 cards ]                  |
+--------------------------------------+
+------------------+-------------------+
|| Gatsby vocab    || US History unit 2|  deck colour stripe or wash,
| 4 due            | 6 due             |  due count, mini stage bar
| [##==::  ] 8     | [###=::  ] 10     |
+------------------+-------------------+
|| AP Bio unit 4   || Spanish verbs    |
| 8 due, Test Fri  | 12 due            |
+------------------+-------------------+
| ( + New deck )                       |
+--------------------------------------+
| You, compact strip                   |
+--------------------------------------+
```

**Tiles:** Study, a grid of deck tiles, a compact You.
**Inspired by:** Vercel's project cards (one card per project, one chosen number), Apple Fitness summary cards.
**Trade-off:** colourful and quick to scan with 2–6 decks, but two columns break at 320px with long deck names (A-1 tests 80 characters), and many decks make a long page.

---

## 7. The best upgrades, ranked

S, M and L describe relative build effort: **S** is one component, **M** is a screen section plus tests, **L** is a new data reader plus several screens.

| # | Upgrade | Who uses it in month one | Effort | Dependency cost | From |
|---|---|---|---|---|---|
| 1 | **Card status label plus info sheet** above the question, and on the card lists the stats open | Every student, in every review | M | None. Badge 12 pattern in CSS; reuses the `EditSheet` sheet. | v3 p8, Anki, RemNote |
| 2 | **Stage bar plus legend rows that open the matching cards** (counts, %, total, suspended apart) | Anyone checking a deck before a test | M | None. Extends `StageMeter`. | v3 p9, Anki card counts, Quizlet |
| 3 | **Today, phone order: Study, Tests, Decks, then a compact You** (4-week calendar off Today) | Every student, every day | S | None | v3 p3, Apple Health, Duolingo |
| 4 | **Missed last time row** (error-red words, opens those cards) | Anyone who tapped Again yesterday | S (once #5's reader exists) | None. Reads each card's latest rating. | v3 p9, Memrise Difficult Words |
| 5 | **Your answers chart:** Again, Hard, Good and Easy stacked by day, a 7 / 30 / 90 days switch, the text twin, a tap shows exact counts | Students past their first week | M–L (a new full-history stats reader with ratings; weekly groups for 90 days) | None. Extends the `WeekTile` CSS bars; **no recharts**. | v3 p9, Anki reviews, Tabs 1, Popover 1 |
| 6 | **Progress trimmed:** Ranks shows current and next, with "All ranks" behind a row; the heatmap starts at your first study week (at least 8 weeks) so it isn't half empty | Every student who opens Progress | S | None | v3 p3, GitHub, Duolingo personal records |
| 7 | **Shortcut help sheet** with `<kbd>` keys for R-A's Space and 1–4 | Students reviewing on a laptop | S | None | Tooltip 8 / Dropdown Menu 5 pattern, R-A |
| 8 | **Undo as one inline line**, not a toast (R-A's job; noted so nobody installs Sonner) | Anyone who mis-taps a rating | S | None. Sonner 6 would add `sonner` and break "No toasts". | D126, UI-DESIGN-BRIEF rule 1 |

**Left out on purpose:**
- **A score or readiness ring** (Bionis, Brainscape's Mastery %): numerical readiness is deferred.
- **Trend arrows** (Tabs 24): they judge.
- **Customisable tiles** (Apple Fitness): nobody needs them in month one.
- **Timed undo** (countdown pressure).
- **Any Watermelon install** (each one brings Tailwind).

---

## 8. Choose

Each decision has at most two options. The rest of R-D follows the shared rules above.

**1. Stats page layout.** Option C's best idea, tapping a stage to see its cards, is folded into both of these.
- **A, Ruled ledger:** one bar and ruled rows. Calm and matches today's deck bar, but there's no single eye-catching picture.
- **B, Ring and facts:** a donut and four fact tiles. Glanceable and "app-like", but tiny slices are hard to tap and it can look like a generic dashboard.

**2. Names for the five stages** (both use v3's 21-day line, so today's 14-day "Solid" line moves)
- **v3's names: New, Learning, Young, Mature, Relearning.** These match Anki and the brief, but "Young" and "Mature" are Anki jargon a 12-year-old may not get.
- **Plain names: New, Learning, Growing, Solid, Relearning.** "Growing" is RemNote's word and "Solid" is already on screen, but they differ from the brief's words and from Anki's.

**3. Stage colours**
- **Progress-colour steps plus patterns** (solid, tint, hatch, outline). This keeps D39e (deck colours and the accent never swap roles) and works in all four themes, but it's less colourful.
- **v3's list** (charcoal, neutrals, light green, blue, red). Instantly different from each other, but green and blue clash with the Green and Blue deck highlighters and sit near the Cobalt and Sky accents.

**4. Stats page on desktop**
- **A bento with a wide history chart** (v3 p9). It uses the space well, but it's a new desktop layout beyond D49 and CLAUDE.md's out-of-scope list.
- **A centred 45rem column like the deck page** (D49). No new layout work, but on a wide screen the history chart stays narrow.

**5. Today's bento** (the phone order is the same in both: Study, Tests, Decks, then a compact You)
- **T1, Study path first:** move tiles and keep the two rails. A small and safe change, but desktop barely changes.
- **T2, one big tile and small single-job tiles:** a 3-column desktop bento. It reads more clearly, but takes more work to keep balanced at three desktop widths.

**Undecided, and not mine to fill:** topics inside a deck (v3 p9) need a topic field on cards that doesn't exist yet. That waits for chief-officer or the user.

---

### Sources
- Anki manual, Statistics: https://docs.ankiweb.net/stats.html [read]
- Anki manual, Getting started (card types): https://docs.ankiweb.net/getting-started.html [read]
- Anki manual, Browsing (row colours): https://docs.ankiweb.net/browsing.html [read]
- FSRS Helper: https://github.com/open-spaced-repetition/fsrs4anki-helper [summary]; True Retention thread: https://forums.ankiweb.net/t/lets-make-the-true-retention-table-look-better/53084?page=2 [summary]; Expertium on retention: https://expertium.github.io/Retention.html [summary]
- RemNote, Flashcard statistics: https://help.remnote.com/en/articles/7970392-flashcard-statistics [read]
- Quizlet help, Progress: https://help.quizlet.com/hc/articles/360048803491 [summary; 403 when opened]
- Brainscape help: https://brainscape.zendesk.com/hc/en-us/articles/17773783760141-Everything-you-need-to-know-to-study-effectively-in-Brainscape [summary]
- Mochi on the App Store: https://apps.apple.com/us/app/id1507775056 [summary]; review: https://borretti.me/article/first-impressions-mochi [summary]
- Duolingo, core tabs redesign: https://blog.duolingo.com/core-tabs-redesign [read]; achievement badges: https://blog.duolingo.com/achievement-badges [summary]
- Memrise, My Activities: https://memriseandroid.zendesk.com/hc/en-us/articles/34273238777361-What-is-My-Activities [summary]
- Apple Fitness Summary: https://www.iphoneincanada.ca/2025/01/02/customize-your-fitness-app-summary-tab/ [summary]; https://www.macstories.net/stories/the-new-fitness-app-in-ios-14/ [summary]
- Apple Health: https://support.apple.com/104997 [summary]
- GitHub contributions: https://docs.github.com/en/account-and-profile/concepts/contributions-on-your-profile [read]
- Linear, dashboard best practices: https://linear.app/now/dashboards-best-practices [read]; docs: https://linear.app/docs/dashboards [summary]
- Vercel navigation and project cards: https://vercel.com/changelog/dashboard-navigation-redesign-rollout, https://vercel.com/changelog/customizable-widgets-for-project-cards [summary]
- Bento grids: https://www.freecodecamp.org/news/bento-grids-in-web-design/ [read]; https://www.saasframe.io/blog/designing-bento-grids-that-actually-work-a-2026-practical-guide [summary; 429 when opened]
- Watermelon UI: https://ui.watermelon.sh (entries above, via its MCP catalog; the two dashboards [seen])
- Nigiri v3 brief, pp 3, 8–10: `C:\Users\lucas\Documents\Codex\2026-11-06\im-x20\outputs\Nigiri-Review-and-Feature-Brief-v3.pdf` [read]

---

## 9. The user's choices (2026-11-27)

Answered by the user in the main conversation:
1. **Stats page layout:** "A: Ruled ledger".
2. **Stage names:** "v3 / Anki names" (New, Learning, Young, Mature, Relearning; 21-day line).
3. **Today's bento:** "T2: true bento" (3-column desktop bento with single-job tiles; phone order Study, Tests, Decks, then compact You).
4. **Stats page on desktop:** "Bento with wide chart" (v3 p9). This widens CLAUDE.md's desktop out-of-scope line for the Stats page.

Not asked, left to chief-officer: stage colours (decision 3 above).
