# R-E: Today "T2: true bento" (planned in the twenty-first request; built and VERIFIED in the twenty-second, 2026-11-28, passes 2 of 3; D163–D165)

Decisions: D131 (the user: "T2: true bento"), D162 (chief: this plan, Q1 = B, desktop arrangement), D49/D50/D51, D39, D157 (Tailwind stays Stats-only). Input: UI-21B (ui-designer; frontend-design both passes, Impeccable critique degraded: no shell, nothing rendered; ui-ux-pro-max; apple-hig in part). No product-planner or learning-specialist run: no data, counting or scheduling changes. Layout source: [layout-research.md](layout-research.md) §6 T2, §9; r-a-plan §4 (Continue).

**Who uses it in month one:** every student who opens Today, every day; the desktop grid is for school laptops and Chromebooks. **No new data, packages or tokens. Plain CSS** in the existing Today stylesheets (no Tailwind on Today: one styling system per screen).

**Build order:** step 1 whole-app render baseline (B14a's `scratchpad/rd2/render.mjs` method, all main screens × 390/1440 × four themes; the next run's scratchpad is different, so re-create the scripts from `screenshots/rd2/` notes or rewrite them) → §1–§6 → renders: **only Today may differ** → reviews.

## 0. Direction
A study desk: one tap starts the next review, then tests and decks, then a glance at streak, goal and rank. One hero (the due count beside its button); every other tile is a small index card with one question; left-aligned; no shadows or gradients; tile size shows importance. Colour roles unchanged (accent: the one filled button and focus; Progress: the goal ring and strip heat steps). Type fixed: Bricolage for the h1 date (24/600 phone, 34/700 from 64em), the due count (64/88px, 700) and tile headings (20/600); Atkinson 17/15/13. No "Streak" label above "12 days in a row" (the line is the heading); no second big number; the goal ring shrinks to 40px so it stays quieter than the count.

## 1. Tile inventory (reuse first)
| Tile | One job | Contents (from today's code) | Change |
|---|---|---|---|
| **Study** (h1) | Start studying | `study-top`: date (or "Make your first deck"), the welcome or Nigi line, **Nigi drawn alone at 56px** (GoalRing's existing goal=null look); the count ("30 cards due") and filled **Review 30 cards**; R-A's **Continue <deck>** replaces Review as the filled button when it applies (only the name truncates); `lead-note`: minutes line (or continueLine) + stop-anytime line; below 64em an outlined Add card. Nothing due: "Nothing due right now", next-due line, Add card filled. | The ring and its label move to Goal + rank (D162 Q1 = B). New wrapper `div.study-band` holds the count and the button row (§3). |
| **Tests** | Tests ahead | Unchanged: one row per test soonest first (swatch, name, when, studied, plan), one fit line, set-aside note. None: no tile. | Position only |
| **Decks** | Open a deck | Unchanged: "Decks" + New deck, DeckRows (stage bar, "N due", chevron); 1, 4 or 12 decks. | Position only |
| **Getting started** | First steps | Unchanged three steps | First slot of the You column; shows until the first review ever, then Streak takes its place |
| **Streak** (new `StreakTile` in Tiles.tsx) | Am I keeping it up? | h2 "12 days in a row" (or "Review a card to start a streak."), "Best: 20 days" when best ≥ 1, Done's `DayStrip` (last 7 days ending today, today ringed), sr-only `stripText` | From `streakOf`, DayStrip, stripText; replaces the 4-week calendar |
| **Goal + rank** (new `GoalRankTile`) | Today's goal and my rank | **Rank row:** one link to `/progress`: RankIcon 32 in a 40px slot, h2 rank name (17/600), levelLine ("Level 17, 3,240 XP", 15px secondary), sr-only "See progress", chevron; 1px rule. **Goal row** (only with a goal): 40px ring (GoalRing's SVG without Nigi, `role="img"`, "Daily goal: 40 of 50 XP"), then "Daily goal" over goalLabel; "Each card you write earns 15 XP." under it at 0 XP. | From YouTile's head and GoalRing. The XP meter, nextLine and the See progress row leave Today (they stay on Progress) |

Strip = DayStrip (last 7 days ending today), not a Monday week: students already see it on Done with the same sentence; no empty future days; avoids "of the last 1 days" on a Monday.

## 2. Phone (390, 320)
DOM = visual = Tab order: Study → Tests (if any) → Decks (if any) → Getting started or Streak → Goal + rank (once there is a deck). One column, 12px gaps, `.today` 560px max with 12px sides, tiles 20px padding. "You" is two full-width tiles (side by side would leave 137px inner at 390, 108 at 320). Shorter because the calendar becomes a 7-cell strip, the XP meter and "N XP to Salmon" leave, the badge head becomes one 56px link row with a 32px badge, See progress merges into it, and Last 7 days leaves: You goes from ~720px to ~350px and sits after Decks; with 4 decks and no test the Decks heading starts ~440px down at 390×844 (was ~1,225). At 320 (inner 256px): strip cells ~31px, rank text ≥170px, Continue's name truncates on one line (RA-5).

## 3. Desktop (from 48em)
- `.rails { display:grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr) minmax(15rem,1fr); gap:20px; align-items:start }`; tiles become direct children; the `.rail` wrappers go.
- Study column: Study, Tests, Decks each `grid-column: 1 / 3`, auto rows in DOM order (Decks in row 2 when no test). ~~You column: Getting started or Streak `grid-area: 1 / 3`; Goal + rank `grid-column: 3; grid-row: 2 / span 2`.~~
- ~~Study and the row-1 You tile `align-self: stretch` (shared top and bottom edges); every other tile `start`. In a stretched Streak, headline and Best at the top, the strip `margin-top:auto`.~~
- **Amended by D164 (pass 1 critique: the stretched Streak left a 120–250px hole):** the You column is one stack, `div.today-you` holding Getting started or Streak, then Goal + rank (DOM order unchanged), `grid-column: 3; grid-row: 1 / span <study-column tile count>; align-self: start`, 20px gap (12px on phones). Study and the first You tile share a top edge; each You tile is its natural height; the You column ends where its content ends. The strip sits 16px under Best.
- `.study-band { display:flex; flex-wrap:wrap; align-items:center; column-gap:32px; row-gap:20px; margin-top:16px }`, `.study-band .study-row { flex:1 1 14rem; max-width:22rem }`: count and button side by side when they fit, else stacked (exactly the phone look); lead-note full width under it.

| Viewport | Nav | Content | c1 / c2 | c3 | Study/Tests/Decks | Tile padding | Study band |
|---|---|---|---|---|---|---|---|
| 768 | tab bar | 704 | 212 / 212 | 240 | 444 | 20 | stacked |
| 1024 | sidebar 16rem | 704 | 212 / 212 | 240 | 444 | 32 | stacked |
| 1152 | sidebar | 832 | 264 / 264 | 264 | 548 | 32 | side by side (3-digit count stacks) |
| 1440 | sidebar | 896 (56rem cap) | 285 / 285 | 285 | 591 | 32 | side by side |

Caps unchanged (`.today` 1152px below 64em; `.side-main .today` 56rem + 64px). Balance: only row 1 is aligned (Study ~270–360, Streak ~180, Getting started ~240: the difference lands inside Streak above its strip); Tests (0–3) and Decks (1–12) only lengthen the study column; Goal + rank is top-aligned, never stretches, never pushes Decks, moves nothing when it arrives late. Extra length = whitespace at the end of the shorter column, never a hole between tiles. Desktop reads the study column top to bottom, then the You column (as Today's rails do now, D51); Tab never stops in Streak or Getting started (no controls); the rank row is the last stop.
**User decision D163 (2026-11-28): "Chief's version".** The user chose this arrangement for laptops: Study, Tests and Decks form a wide left column, with Streak (or Getting started) and Goal + rank on the right, so screen, Tab and screen-reader order are one order at every width. Build to it.
**Versus the T2 sketch (D162):** the tiles, spans (Study wide, Decks wide and tall), single jobs, 3 columns and the phone order are the user's; the positions differ (Tests wide in the study column; Goal + rank under Streak on the right) so that screen, keyboard and screen-reader order are one order at every width.

## 4. What leaves Today
Last 7 days (WeekTile); the 4-week calendar (WeekCal in YouTile `onToday`) and its sr-only line (the `onToday` prop goes; WeekCal and studiedText become unused: delete); the XP meter, "N XP to <rank>" and the See progress row (stay on Progress's You tile). **Progress doesn't change:** Last 7 days already lives there (`g-week`), apart from the heatmap; the render compare must show no diff on Progress.

## 5. States
| State | Study | Study column | You column |
|---|---|---|---|
| New user, no decks | "Make your first deck", Nigi "Goal set: 200 XP a day." / "Hi, I'm Nigi." (D115), New deck filled, focus to h1 (D109) | – | Getting started only (no Goal + rank yet) |
| Decks, no cards | date, Nigi line, "Add a card whenever something is worth remembering.", Add card filled | Decks ("No cards yet") | Getting started; Goal + rank at Rice Grain, Level 1, 0 XP, ring 0, + 15 XP line |
| Nothing due | "Nothing due right now", next-due line, Add card filled, Nigi's sleepy line | Tests, Decks | Streak, Goal + rank |
| All set aside | as nothing due, no next-due line | rows say "N set aside" | as above |
| Test today / day before | unchanged | "Test today"/"Test tomorrow", plan line, fit line | – |
| Streak 0 | – | – | h2 "Review a card to start a streak.", Best when ≥ 1, strip |
| Goal met | Nigi "Goal done today." | – | full ring, "Goal done"; no new celebration |
| Rank-up just happened | – | – | new badge, name, level (also sidebar); no motion on Today |
| 12 decks | – | all 12 rows | desktop You column ends early; phone You after the list |
| Long deck name | Continue truncates only the name, full name in the DOM | names wrap (`overflow-wrap:anywhere`, `text-wrap:pretty`); "N due" never wraps | rank row wraps |
| 200% text | em breakpoints give the phone column below 1536px; no sideways scroll; buttons grow | | |
Welcome back keeps Nigi's line slot (D92); Continue shows "8 reviewed so far. 12 left, about 4 minutes."

## 6. Copy (only what changes)
New visible: "Daily goal" (goal row label, the words Done and Settings use). New sr-only: "See progress" ending the rank row's name ("Yellowtail Level 17, 3,240 XP See progress"). Replaced sr-only: "Studied on 9 of the last 22 days." → Done's stripText ("Studied on 5 of the last 7 days."). Moved unchanged: "40 of 50 XP"/"Goal done", "Review a card to start a streak." (now an h2), "Best: 20 days", "Level 17, 3,240 XP", "Each card you write earns 15 XP.". Removed from Today: "Last 7 days" + its line, "120 XP to Salmon", visible "See progress". Everything else unchanged.

## 7. Accessibility
One h1 (Study); h2s in DOM order: Tests, Decks, Getting started or the streak line, the rank name; each tile a `section` with `aria-labelledby`. Tab: phone Review/Continue → Add card → test rows → New deck → deck rows → rank row → tab bar; desktop sidebar → Review/Continue → test rows → New deck → deck rows → rank row. No tabindex except the h1's -1. Focus 2px `--ring`, rows inset −2px (as `.tile .deck`). Targets: buttons 50px, New deck 48, deck/test rows ≥72, rank row ≥56, tab bar 64. Ring has words, strip has the streak line + sr-only sentence. Nothing new moves.

## 8. Builder risks
| Rule (file:line) | Change | Shared with |
|---|---|---|
| app.css 527–528 `.rails`/`.rail` | `.rails` stays Today's grid (12px gap on phones); `.rail`, `.rail-now`, `.rail-yours` wrappers go | Today only |
| app.css 574–580, 587 (48em grid-areas; 64em 7fr/5fr) | replaced by §3 | Today only |
| app.css 581–584 (unscoped `.study-row` at 48em) | don't edit; add `.study-band .study-row` | Deck page, Decks tab |
| app.css 758–761 (48–64em `.study .study-row`) | keep; check it doesn't fight the band | Today only |
| hero.css 171–178 (`.due-focus` margins) | margins move onto `.study-band` (16 above, 20 between); **phone spacing pixel-identical** | Today only |
| nigi.css 557–568 (`.goal-ring`, `.lbl`, `.study-top`) | Study keeps `.goal-ring.is-bare`; goal tile ring scoped: 40px, 3px stroke, no Nigi, no −4px margin | Today only |
| round1.css 74–97 (`.you-*`, `.week-cal`, `.wc`) | don't edit; new rules under `.streak-tile`, `.goal-rank`, `.rank-row`, `.goal-row` | Progress, Done |
| app.css 529, 588 (`.tile` padding) | don't edit | Progress, Settings, Decks, Stats |
Code: Today.tsx drops WeekTile, `lastSevenDays`/`week`/`showWeek` and YouTile; Progress's `YouTile onToday={false}` path must not change. e2e likely to change: j9-round1 :43–45, :77–78; j10-pass2 :40–42, :125–126 (point "1 day in a row" at the Streak region); j11-onboarding :62 (assert the goal ring after the first deck). Unaffected: j11 :348, the Tests/Decks region checks in j6/j13/j4/j15, Review/Continue links, "Nothing due right now".

## Acceptance checks (R-E)
1. **RE-1 Phone order and length:** at 390×844 and 320×640 (Snow, Midnight) the order is Study, Tests, Decks, Streak, Goal + rank; with 4 decks and no test the Decks heading starts above the tab bar; no "Last 7 days", no 4-week calendar on Today.
2. **RE-2 Desktop grid:** at 768/1024/1152/1440 the columns match §3's table within 1px; Study and the first You tile share a top edge, and Goal + rank starts 20px under it (D164; was "top and bottom edges"); with 1 or 12 decks and 0 or 3 tests no tile overlaps and no gap sits between two tiles.
3. **RE-3 Tab order and focus:** exactly §7; one h1; the rank row ≥56px with a visible ring in all four themes.
4. **RE-4 States and copy:** every §5 state shows §6's copy; Continue truncates only the name at 320; at 200% text at 1440 Today is the phone column with no sideways scroll.
5. **RE-5 Nothing else moves:** Progress, Decks, the deck page, Settings, Review, Done and Stats are pixel-identical before and after at 390 and 1440 in all four themes; typecheck, lint, unit, build, e2e green.

**Out of R-E:** any data/XP/streak rule change, new tiles, Tailwind on Today, motion, changes to Progress.

**Renders for the critique:** Today at 390, 320, 768, 1024, 1152, 1440 in four themes: new user, decks with no cards, due with 1 test, due with 3 tests and 12 decks, nothing due, Continue with a long name, 200% text; plus the before/after renders of every other screen.
