# R-D1: card status labels (nineteenth request, 2026-11-27)

Decisions D129–D132, D148, D149, D150 in [PROJECT-STATE.md](../PROJECT-STATE.md). Inputs: PLAN-19D (product-planner), LS-19I (learning-specialist), UI-19E (ui-designer; frontend-design, dataviz, apple-hig loaded). v3 brief p8–p10, checks S01–S03. Layout source: [layout-research.md](layout-research.md) §5 "Card status labels" and Option A (the user's choice). No new dependency in R-D1 (Tailwind/Watermelon land in R-D2, D134).

**Who uses it in month one:** every student in Review ("why is this card back?"), and anyone glancing at a deck's bar to see how far along it is.

## 0. Carried from R-C2 (do first)

1. `[data-theme="midnight"] .sheet-save { border-top-color: var(--sheet-edge); }` (UI-CRIT-19H: 1.17:1 → 2.48:1).
2. `.helper { text-wrap: pretty; }`.
3. `parseNote` refuses accept-list entries that contain a line break (CR-19K).

## 1. Logic (D148, D149) — `src/lib/stages.ts`, pure

- `stageOf(card) → 'new' | 'learning' | 'young' | 'mature' | 'relearning'`: New/Learning/Relearning from ts-fsrs `state`; Review → `'mature'` iff `card.scheduledDays >= 21`, else `'young'`. Overdue, resting (D141) and set-aside don't change the stage. (A hand-edited Review card below 1 day reads as Young.)
- `missedLastTime(card, reviewsOfCard) → boolean`: the card isn't New and its **latest** stored review is rated Again (1). **Latest:** max `reviewTime`; on a tie at T, the review whose `lastReviewAt` (the card's value before that review) equals T is the later one; with three or more tied, replay each candidate (`reviewCard` on its before-fields, its rating, now = T) and take the one whose result equals the stored card's scheduling fields; still unsettled → `false`. Never order by id.
- `lastRatings(db, cardIds) → Map<cardId, {rating, reviewTime}>` reads each card's **full** history (reviews by cardId index) in the same read transaction as the cards — never `recentReviews` (7 days). Review loads it once when a session begins, in parallel with the snapshot; updates the map in memory on each save; Undo keeps the previous latest rating in its undo record and puts it back (also in `withUndone`); if the map's time differs from `card.lastReviewAt`, that card is re-read. Labels are recomputed after any refresh (the stored copy wins).
- `src/lib/stats.ts`: `readDeckHistory(db, deckId)` — one `'r'` transaction over the deck's cards, notes and `reviews.where('deckId')`, each review cut to `{cardId, reviewTime, rating, lastReviewAt}`; pure `deckStats(cards, reviews, now)` — one pass: stage counts over cards **not set aside** (set-aside counted separately), Missed (not set aside), Studied (not New, not set aside), 90 local-day buckets by rating (7 and 30 are slices), counts by button, unique cards per range. R-D1 uses the stage counts on the deck rows; R-D2 builds the page on it. Budget: a seeded 20k-review deck reads + aggregates in ≤300 ms (desktop Chrome) and ≤1 s at 4× CPU throttle — measure and record.

## 2. Stage fills (D132 settled as D150: progress steps + patterns)

Every fill is drawn as a small piece of the deck bar (a capsule with the meter's 1.5px inset `--progress` edge, which keeps every swatch's outline ≥3:1):

```css
:root,[data-theme=snow],[data-theme=mist],[data-theme=cream]{--stage-y:70%;--stage-l:35%}
[data-theme=midnight]{--stage-y:60%;--stage-l:30%}
.stage-sw{--g:var(--tile-bg);box-shadow:inset 0 0 0 1.5px var(--progress)}
.rcard .stage-sw,.sheet .stage-sw{--g:var(--surface)}
.is-mature{background:var(--progress)}
.is-young{background:color-mix(in srgb,var(--progress) var(--stage-y),var(--g))}
.is-learning{background:color-mix(in srgb,var(--progress) var(--stage-l),var(--g))}
.is-relearning{background:repeating-linear-gradient(135deg,var(--progress) 0 1.5px,var(--g) 1.5px 4.5px)}
.is-new{background:var(--g)}
```

Without colour: solid, mid, light, striped, empty — and the word is always shown. No text ever sits on a fill. Progress is drawn only as meter pieces, never as a filled pill, text, ring or "chosen" mark (D39e). **Missed flag:** a 16px disc in `--error` with "!" in `--surface`, then "Missed last time" 15px/600 in `--error` (6.47 light, 5.38 Midnight); no outline.

## 3. Review label row (UI-19E)

- First child of `.rcard-body`, above the h1; scrolls with the body; the same before and after Show answer. Practice and Preview pass no labels (a new CardPile prop).
- `p.stage-row`: flex, wrap, centred, gap 6px 8px, min-height 28px, 12px below, left-aligned: `[▭ Relearning] [! Missed last time] (i)`.
- **Pill:** 28px tall, radius 14px, padding 0 10px 0 8px, 6px between swatch and word; 1px `--ink-2` border; a 16×10 swatch (radius 5) then the word 15px/600 ink, `white-space: nowrap`; a plain span (not a button).
- **(i):** a 48×48 hit area (UI-DESIGN-BRIEF's 48px) with margin −10px −12px −10px −8px so it takes 28×28 in the row; a 24px circle with a 1.5px ink edge and a new `InfoIcon` (CloseIcon's stroke); pressed fills `--rule`; keyboard focus: button outline off, the circle gets `outline: 2px solid var(--ring); outline-offset: 2px`. `aria-label="About Relearning"` (or "About Relearning and Missed last time"), `aria-haspopup="dialog"`.
- Widths: 320 wraps to two lines (stage, then Missed + (i)); 390 one line (~293px); 1440 one line. The "Reverse card" cue stays in the band; the typed field's `aria-describedby` unchanged. The row keeps its height when the typed field is up (D150).
- Screen readers: swatch and disc `aria-hidden`; a hidden ", " before Missed; reading order band → row → question.

## 4. Info sheet (UI-19E, D149)

- A third view of ReviewMenu's container (scrim, grip on phones, 35rem dialog from 48em). Review's `[role=dialog]` check and `inert` already block Space and 1–4. Opening reveals, rates and saves nothing. Escape, Close and the scrim close it; focus returns to (i) (a new target in Review's focus-return code). The title takes focus.
- **Head:** swatch, the stage word (h2, `t-title`), "Close" (text button, right).
- **Stage line** (17px ink): New "You haven't studied this card yet. Its label changes after your first answer." · Learning "You've just started this card. It comes back soon, until you remember it." · Young "You remembered this card last time. Its next gap is under 21 days." · Mature "You remembered this card last time. Its next gap is 21 days or more, and it still comes back." · Relearning "You knew this card, then missed it. It comes back soon, then at longer gaps again."
- **Missed block** (when flagged): the disc and "Missed last time" in red, then in ink "You chose Again the last time you reviewed this card."
- **Facts** (`<dl>`, 48px ruled rows): **Last review** "Not studied yet" (New) / "Nov 20" (Young, Mature) / "Today, 4:11 PM" (Learning, Relearning); **Gap set last time** "about 12 days" (`⌊scheduledDays⌋`; "about 1 day") or `formatReturn(dueAt − lastReviewAt)` ("1 min") for Learning/Relearning; hidden for New; **Next review** "Due now" / "Tomorrow" (resting) / "Set aside" / a date ("Dec 3"), with the time for Learning/Relearning.
- **Legend:** a text button "What the labels mean" (ChevronDown, `aria-expanded`, closed each time the sheet opens); rows in the bar's order: Mature "Remembered. Next gap 21 days or more." · Young "Remembered. Next gap under 21 days." · Learning "Just started. Comes back soon." · Relearning "Missed after you knew it. Comes back soon." · New "Not studied yet." — each with swatch, word (600) and the line (15px ink-2); the card's own row ends with "This card". Last line: "Missed last time shows when you chose Again on a card's last review."
- No scheduler words ("interval", "stability"); never "mastered".

## 5. Stage bar: deck cover, Decks tab, Today (replaces D74's New/Learning/Solid; round1.css §5)

- **Order:** Mature, Young, Learning, Relearning, New, left to right (the ledger and legend use the same order, top to bottom; D150).
- Keep the capsule, its edge and the 1.5px progress dividers; each part `flex-grow: count`, min width 4px on rows and 6px on the cover; empty parts left out. `StageCounts` gets five keys.
- **Deck cover:** the sentence becomes a key: `[▭] 3 mature` items in the bar's order, wrapping, ink-2. **Decks tab:** "12 cards: 3 mature, 3 young, 2 learning, 1 relearning, 3 new". **Today:** the same words for screen readers only.
- Set-aside cards are not in the bar or the key (the cover already says "1 set aside"). All New: an empty capsule and "12 new". No active cards: no bar. The word "solid" appears nowhere.

## 6. Tests (LS-19I; fixed clock 2026-01-05T09:00Z; real ts-fsrs 6.0.0)

- Stored-card fixtures: Review 20.999 → Young; 21 → Mature; 21 and 400 days overdue → Mature; created 300 days ago with 3 → Young; set aside → stage unchanged.
- Real ts-fsrs: New + Again → Learning, `scheduledDays` 1/1440, due +60,000 ms; New + Hard → 1.5/1440, +90,000 ms; Good at each `dueAt` until `scheduledDays ≥ 21` → Young before, Mature from the first ≥21 (don't hardcode the count); then Again → Relearning + Missed. Sweep: 200 seeded random sequences — every Review result ≥1 day; every Again result Learning or Relearning.
- S02: Again → Missed; Again then Hard/Good/Easy → cleared; Again, Good, Undo → Missed; a first Again then Undo → New, no flag (also through `withUndone`).
- Ties via real `saveRating` with a tap earlier than `lastReviewAt`, review ids chosen to contradict the true order: Again then Good at T → cleared; reversed → Missed; a three-way tie → the replay picks the latest.
- Full history: Again 10 days ago, nothing since → Missed.
- Stats: a deleted note's answers disappear; four grades on one card → 4 answers, 1 unique card (A13); zero cards → no percentages; TZ=Europe/London across 2026-03-29 for the day boundary; the 20k-review budget measured.
- §0: parseNote refuses an accept entry with a line break.

## 7. Acceptance checks (QA, real browser + IndexedDB)

- **RD1-1 Stages:** the unit tests above pass on the real library; in the browser, a card rated to `scheduledDays ≥ 21` shows Mature, one below shows Young (seeded stored values 20.999 / 21).
- **RD1-2 Review labels:** a relearning card shows both labels before reveal; a card whose only Again is 30 days old shows Missed (full history); with the info sheet open, Space and 1–4 do nothing (review count unchanged, answer still hidden); Escape returns focus to (i); the hit area ≥44px (48 specified) at 320; Undo after a Good on a missed card brings Missed back.
- **RD1-3 Bars:** deck cover, Decks tab and Today show the five stages in the agreed order; stage counts + set-aside = the deck's card count; "solid" appears nowhere.
- **RD1-4 Themes and fit:** label text ≥4.5:1, swatch outline ≥3:1, Missed 6.47/5.38 in all four themes; no overflow at 320/390/1440; the Review card still fits D72's rule; with the typed field focused at 390×470 the question's first line still shows.
- **RD1-5 Regression:** R-A, R-B, R-C1, R-C2 core journeys; build, typecheck, lint, unit, e2e green.

## 8. States to render (seeds `stages5`: AP Bio with 3 Mature (one reverse), 3 Young, 2 Learning (one typed and missed), 1 Relearning and missed, 3 New, 1 set aside; `stages5-new` all New; `stages5-big` 60 cards, 1 Relearning)

S1 Relearning + Missed at the question (320, 390, 1440, Midnight 390); S2 the same after Show answer (390, 1440); S3 Mature reverse card (Mist 390); S4 typed Learning + Missed (320, and keyboard up); S5 long question (320); S6 New card (390); S7 info sheet Relearning + Missed (390, 1440, Midnight), legend open (320), Mature (Cream), New (390); S8 focus back on (i) after Escape (desktop); S9 deck cover (390 in Snow, Mist, Cream, Midnight; a blue deck in Snow; `stages5-new`, `stages5-big`); S10 Decks tab 320, Today 390 and 1440.

## Out of R-D1

The Stats page and Tailwind/Watermelon (R-D2); labels on deck-page rows and the Added list; Card details history; self-rated recall %, active time, due forecast; topics.
