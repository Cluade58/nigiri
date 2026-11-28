# R-C3: Cloze subset (twentieth request, 2026-11-28)

Decisions D152 onward in [PROJECT-STATE.md](../PROJECT-STATE.md). Inputs: PLAN-20A (product-planner, D152); LS-20A (learning-specialist, §10 below, D153); UI-20A (ui-designer, §11 below, D154; frontend-design, impeccable critique lens, ui-ux-pro-max, apple-hig loaded). v3 brief p6. Conventions as in [r-c1-plan.md](r-c1-plan.md) and [r-c2-plan.md](r-c2-plan.md). **Schema change: Dexie version 3 and backup format 3 (a validated, versioned migration is a release check, CLAUDE.md v3 note).** Reverses r-c1-plan.md §1's "no further Dexie bump; format 2" (D152, reason in §8).

**Who uses it in month one:** students turning a sentence from class notes into recall prompts (biology processes, history names and dates, grammar), and students coming from Anki.

## 0. Carried over (do first)

1. **CR-19M / QA-19L (Minor):** a digit pressed right after the rating digit lands in the next typed card's field (it takes focus on arrival). Ignore field input during D16's 400 ms guard window after a card arrives. e2e: rate with 3 then press 4 at once; the next typed card's field stays empty.

## 1. Making a Cloze card (Add card)

- **Make blank** is a fourth key in the format bar, after Bold and List (before Preview). It acts on a selection in **Front** only. **No content-type switch:** a note is Cloze when its Front contains a blank.
- While Front has a blank: Back becomes an optional **Extra** (shown under the answer); Both directions and Type the answer are hidden but their state is kept, not cleared; the button reads "Save N cards" (N = blanks).
- Caret or selection inside (or exactly over) one blank → Make blank **removes** that blank, keeping its words.
- **Unchanged for Basic:** labels, Back required, both boxes, Save card, the draft (D24), next/done keys, Ctrl+Enter. Spec §1 gains one line (the user authorized Cloze in D127 in the v3 form "select text and choose Make blank; preview it").
- The edit sheet shows Make blank in deck mode on Cloze notes only.

## 2. Storage and identity

- Blanks are markup in `note.front`: `{{c<n>::words}}` (Anki's syntax). Slot = `'c'+n`; the number travels with the words through every edit. No offset ranges.
- **Identity = card id;** the slot is the blank's address in the note. Never renumber.
- **New number** = 1 + the highest number among the blanks in the field and the note's stored slots. A number removed within an edit is never reused in that edit. A number freed by a saved removal may return later, always as a **new card id, New state** (its history is gone with it, D5).
- **One card per number;** a repeated number is refused (blanks = cards). Cards ordered by number; createdAt offsets in number order. The first card's id = the note id (as saves.ts:357), but no code may rely on it.
- `Face` gains optional `extra`. The gap is never literal brackets in stored text; row and plain-text readers show "[…]".

## 3. Refused (the subset)

A blank starts at `{{c<digits>::`. A Front containing that pattern must parse fully, or Save is refused with a line. A bare `{{` is literal text.

| Case | Rule |
|---|---|
| Nested | words contain `{{` → refused |
| Overlap | Make blank on a selection partly covering a blank, or a blank plus other text → refused, text unchanged |
| Empty | words empty/only spaces → refused. Make blank trims outer spaces and a leading `- ` (as segmentOf) |
| Line break / list | words can't contain `\n` (no blank across lines or list items; inside one `- ` item is fine) |
| Whole text | for each blank, the text outside it must contain a letter or digit (Extra doesn't count) |
| Bold | words can't contain `**`; a blank can't sit inside a `**` pair on its line |
| Hint syntax | `::` inside the words → refused (D140: no hints) |
| Number | 1–99, no leading zero, unique within the note |
| Max | **5 blanks per note** (D153); a 6th is refused by the parser and by Make blank |
| Zero | Add card: no blank = Basic. Edit sheet on a Cloze note: refused ("needs at least one blank") |

## 4. Preview and review

- Preview lists every generated card in number order under "N cards"; the Save label gives the count before save.
- Review: the question is Front with the **asked blank as a gap element** (accessible name "blank"); other blanks show their words (Anki's behaviour; see §10). Answer = the blank's words (large when short, `isShortAnswer`), with Extra below.

## 5. Edits (one rw transaction over notes, cards, reviews; `saveNoteText` extended)

- Kept numbers: words change only; every schedule byte-identical.
- Removed numbers: their cards and reviews deleted (D5); a confirm names cards and reviews only when any has reviews (as D142); the count is rechecked inside the save, a higher count returns 'confirm' (as D143(3)).
- Added numbers: a New card created now, new id, never copying a schedule.
- Delete on a Cloze row deletes all N cards ("Delete 3 cards"; `deleteNote` unchanged).
- Review mode (D120) is text only: may change a blank's words; no Make blank key; any change to the set of numbers (including broken markup) is refused with a line pointing to the deck page.

## 6. Interactions

| Area | Rule |
|---|---|
| Both directions / Type the answer | not available for Cloze. Saves never write `answerMode`/accept lists on Cloze; Restore refuses them |
| Paste a list | out: Paste never makes Cloze; pasted markup stays Basic text |
| Practice, Undo, Set aside, Flag, R-D1 labels, stats reader | per card, unchanged |
| Test mode, due counts, fit check | count cards (3 blanks = 3 cards) |
| Duplicate nudge | `questionKey` strips Cloze markup (keeps words); the two-questions tip hidden while Front has a blank |
| XP | 15 per written note; adding blanks gives none; removing one recounts its review XP (confirm says so) |
| "Two cards" assumptions | become kind- and count-based: AddCard.tsx:702, DeckPage.tsx:138, EditSheet.tsx:191/394–398/500/544/549, CardPile.tsx:98–119 |

## 7. Counts

One parser (`blanksOf`) feeds the Save label, Preview, `saveCards`, Restore validation and repair. Every other count reads the cards store (saved line, deck cover, Today, fit check and share, stage bars, Done, export). **Fixture deck** (1 Cloze note with 3 blanks + 1 Basic + 1 Reverse): cards 6, rows 3, writing XP 45, fit check 120 s, `unseen` 6, stage totals 6, export 3 notes / 6 cards.

## 8. Versions and older builds (D152)

- **Dexie version 3** (IndexedDB 30): same V2_STORES, no upgrade function. Why (traced in the R-D1 build): an older build meeting Cloze notes shows every answer inside the question (`faceOf` treats 'c1' as forward), refuses export (`noteProblem` 'rev-alone'), runs a no-op repair plus a re-read on every snapshot, and ticking Both directions there adds a 'rev' card that its repair (e) turns into a corrupt Basic note. With the bump, its existing check (native ≥ 30; versionchange) shows the reload screen instead.
- **Backup format 3, always written.** Restore accepts 1, 2, 3 with kinds tied to format: 1 = basic, 2 = basic/reverse, 3 = all three. Old builds refuse before writing (checkBackup before replaceAll) with "made by a different version".
- **New build's repair:** a Cloze note is clean when its slots equal its blanks (`needsRepair` false). For a blank left with no card (only a pre-R-C1 build could delete one card), repair removes that blank's markup and keeps its words. A Cloze card carrying v1 text fields loses them; the note's text wins. Repairs (d) and (e) skip Cloze notes. A blank/slot mismatch no build can produce is refused by `noteProblem` and left alone by repair (never loops).

## 9. Files (no new dependencies)

1. `src/lib/cloze.ts` (new, pure): parse/validate, `makeBlank`/remove, face pieces, plain text.
2. `db.ts`: kind 'cloze', slot type and validator, version 3.
3. `notes.ts`: `slotsOf` (needs front), `faceOf`, slot order, `noteProblem`.
4. `saves.ts`: draft kind, empty Extra allowed for Cloze only, `isRetry`, the blank diff, `ClozeError`.
5. `backup.ts`, `repair.ts`, `quality.ts`.
6. `marks.tsx`, `CardPile.tsx`, `PreviewSheet.tsx`.
7. `FormatBar.tsx`, `Icons.tsx`, `AddCard.tsx`, `EditSheet.tsx`, `DeckPage.tsx`.
8. Seeds `rc3*`, tests, docs.

## Acceptance checks (final)

- **RC3-1 Make + refusals:** at 390px, select "mitochondria", Make blank → markup, Extra label, boxes replaced by the line. Select "ATP" → "Save 2 cards". Preview shows 2 cards. Save → "Saved 2 cards. Biology has N cards." DB: 1 Cloze note, 2 New cards (c1, c2) due now; +15 XP. A double tap still gives 1 note, 2 cards. A Front with no blank saves exactly as before. Each §11.4 row shows its line and changes nothing; the 6th blank is refused.
- **RC3-2 Review:** c1 shows a fixed-width gap read as "blank", c2's words visible. Show answer → "mitochondria" + Extra; the question doesn't reflow. Rating writes one review on c1's card only. Practice shows the same.
- **RC3-3 Edit:** a wording change leaves every schedule byte-identical. Removing a reviewed blank → confirm naming its reviews → only that card and its reviews gone. A new blank is a reps-0 card with the next number. Zero/malformed blanks refused, nothing saved. Review mode: can reword a blank; adding/removing refused. A Basic card gaining blank markup is refused.
- **RC3-4 Learning (D153):** no test → one blank per note per day and Today's count equals the session; test 2 days away → the daily new count equals the share and every blank is in by the day before; Study N early on an all-blank deck introduces every blank; Done's Next after c1 of a 3-blank note says "Next: 1 card tomorrow."
- **RC3-5 Counts, backup, old builds:** §7 fixture numbers everywhere; format 3 round trip exact; format 1 and 2 fixtures restore; mismatched or nested blank files refused, nothing changed; DB at IndexedDB 30; a DB opened at 40 shows the reload screen; repair on clean data writes nothing.

**Unit tests:** parser (every §3 row, numbers, order); `makeBlank` (wrap, trim, max+1 against stored slots, remove, overlap, line break, bold, one past the max); `faceOf` Cloze; `saveCards` (slots, ids, createdAt order, retry, `ClozeError`, Basic path byte-identical); edit diff (keep, remove + confirm recheck, add, zero, review-mode lock, missing); backup formats 1/2/3 and every Cloze refusal; repair (clean no-op, unwrap, strip, (d)/(e) skip); Dexie v2→v3 and v1→v3 identical; the count fixture; `questionKey`. **e2e:** new `e2e/j19-cloze.spec.ts` for RC3-1–5; reload test updated to the new version constants; j1–j18 green.

## 10. Learning rules (LS-20A → D153)

1. **Sibling rule.** D141 stays for Review cards, and for New cards on decks with **no test**. **When a test applies, the share wins:** share slots the one-card-per-note pass leaves unused go to resting New siblings, in writing order, queued after the deck's other new cards. **Study-ahead also lifts the rest for New cards.** No field is written; FSRS-7 uses real elapsed time. Applies to Reverse too: on the day before and on test day both directions are due, so D143(4)'s after-test lines and `REST_LINE` (testCopy.ts:122) become unreachable and planLine's `canRest` branch (testCopy.ts:115) goes ("all by <day>" is true again). The fit check (cards × 20 s ÷ days) and the share agree; no new copy needed for it.
2. **Cap: 5 blanks per note**, numbers 1–99 (numbers keep growing through edits).
3. **Other blanks show as their words** (Anki's convention; one gap = one retrieval, so each rating means one thing).
4. **Counts.** One `computeDue`; formulas unchanged; "Study N early" now also counts resting New siblings. **Done's Next fix** (doneSummary.ts:49–53, 67–68 overcount; latent for Reverse today): count a card for tomorrow only if `computeDue` run at the end of tomorrow, with empty notesToday and firstReviewAt, would show it. No change: `nextDueAt` (today.ts:82), the D73 waiting set (xp.ts:151), `unseen`, R-D1 stages and Missed.
5. **Edits never reset a schedule.** A fresh start = remove the blank and make it again (new number, New card; old reviews deleted behind D142's confirm). Optional one-line hint for UI.
6. **Unit tests** (T0 = 2026-11-09T15:00Z, TZ America/New_York; `rate()`, never hardcoded intervals; expected values by hand from the rule):
   - a. 3 blanks, no test: at T0 due [c1], resting {c2,c3}; after c1 Good at T0+1m due []; Done's Next "1 card tomorrow" (current code says 2: must fail before the fix); at(DAY) due [c2], resting {c3}.
   - b. 5 blanks, test day = at(2·DAY): share ⌈5/2⌉ = 3 → due [c1,c2,c3], held back {c4,c5}; Study early N = 2; at(DAY) c4,c5 due, plan line "2 not studied yet, all due today"; test day restLine null.
   - c. Same note + a Basic card written later: due [c1, Basic, c2] (fill card last).
   - d. Old red case: max-blank note, test in 5 days: shown goes from 1 to 2.
   - e. Review siblings overdue 2 d, 1 d, 1 d − 1 h: the most overdue shows, two rest; a Relearning sibling always shows.
   - f. Skipping fill card c2 doesn't pull c3 in; setting c1 aside lets c2 claim the note.
   - g. XP bonus: three Review siblings due at the day's first review, one reviewed → the bonus is earned.
   - h. Fit check on (b): 50 s → 1 minute; shown 3 = share.
   - i. Rewording c2: `computeDue` output and every schedule byte identical.
   - j. Reverse regression: test tomorrow → both directions due, plan line "all due today".
   - k. Cap: 5th blank accepted, 6th refused (parser and `makeBlank`).

   **LS acceptance:** with a test 2 days away the daily new count equals the share and every blank is in by the day before; no test → one blank per note per day and Today's count equals the session; Study N early on an all-Cloze deck introduces every blank; Done's Next after c1 of a 3-blank note says "Next: 1 card tomorrow."; a reworded blank keeps its schedule byte-identical.

## 11. Interface and copy (UI-20A → D154)

On screen the words are **blank, Make blank, Extra, card, front**. "Cloze", "note" and "slot" never appear; "c2" only when a refusal quotes markup the student typed. Tokens only (no new colour); Basic's geometry never moves.

### 11.1 Make blank key
- `FormatBar`: Bold, List, **Make blank**, Preview (Preview keeps `margin-left:auto`). Add card: always shown. Edit sheet: deck mode on Cloze notes only; never in review mode.
- Markup: `<button type="button" class="fmt-key is-blank" aria-pressed>` + glyph + `<span class="fmt-word">Make blank</span>`.
- New `BlankIcon` in Icons.tsx (24 box, existing `fmt-glyph` stroke 2, round): `<path d="M8 5H5v14h3M16 5h3v14h-3"/>` plus three `circle r="1" fill="currentColor"` at (8.5,12), (12,12), (15.5,12) — draws "[…]".
- **Pressed** (existing `.is-on` look) when the caret/selection is inside or exactly over one blank; pressing removes it and keeps its words selected. **Not pressed:** pressing wraps the trimmed selection and leaves the words selected inside the markup (key now pressed). Browser undo takes it back (`applyEdit`).
- Never disabled, except `plain` mode (an Also accept field has focus), like Bold/List (`aria-disabled`). Nothing selected → explanatory line (§11.4), not a disabled key. Pointer press keeps the field's focus; keyboard press returns focus to Front.
- **No keyboard shortcut** (D154).
- **Phone fit (D154: option A):** a `has-blank` class on any bar with this key:
  ```css
  .format-bar.has-blank{flex-wrap:nowrap}
  .format-bar.has-blank .fmt-key{flex:none}
  .format-bar.has-blank .fmt-key.is-blank{flex:0 1 auto;min-width:48px}
  .fmt-key.is-blank .fmt-word{text-align:center;line-height:1.1}
  @media (max-width:29.99em){
    .format-bar.has-blank .fmt-glyph{display:none}
    .format-bar.has-blank .fmt-key{padding-inline:10px}
  }
  ```
  At ~320 Make blank's label wraps to two lines; no other key does. One row, no overflow, every key ≥48×48 at 320/360/390. (Basic's Add card bar loses its glyphs on phones; words and behaviour unchanged. The rendered critique checks whether glyphs can stay at 390.)
- Spoken lines (existing hidden polite line): first blank "Blank made. Back is now Extra, and optional."; later "Blank made. 3 blanks."; removing "Blank removed. 2 blanks." / "Blank removed. 1 blank."; last removed "Blank removed. Extra is Back again, and needed."
- Tab order: Front, Back/Extra, (boxes), Bold, List, Make blank, Preview, Save. Screen reader: "Make blank, toggle button, pressed".

### 11.2 Count and markup
- No extra "blanks" line under Front. **Save label** counts every blank start `{{c<digits>::` (no flicker while typing a half-finished blank): 1 → "Save card", N → "Save N cards".

### 11.3 Extra
- Trigger: any blank start in Front. Label `Extra <span class="opt">(optional)</span>` (`.opt` 400 weight, ink-2). Placeholder "An example, or where it's from". Helper (keeps `back-hint` id): "Shown under the answer. Use \*\*bold\*\*, or start a line with - for a list." Empty Extra saves.
- Both directions and Type the answer hidden (state kept); in their place one 15px ink-2 line: "Blanks don't use Both directions or Type the answer." Phones/phone landscape: the group collapses to that line (sticky zone, nothing you touch moves). Desktop (≥48em and taller than 30em): the slot keeps the group's last measured height (`min-height` from a ResizeObserver); bar and Save never move.
- Edit sheet on a Cloze note: always "Extra (optional)", no boxes.

### 11.4 Refusals
- **Key refuses:** text unchanged; ink line (`.status.is-note`) in the zone's status line (sheet: footer status); no `aria-invalid`; focus stays (pointer) or returns to Front (keyboard); clears on the next Front edit or bar press.
- **Save refuses:** nothing saved; red line in the same status line; `aria-invalid` on Front; focus to Front with the offending blank's markup selected (D60 pattern).

| Case | Key line (ink) | Save line (red) |
|---|---|---|
| Nothing selected | Select the words to hide, then tap Make blank. | – |
| Selection in Back/Extra | Blanks go in Front. Select the words to hide there. | – |
| Empty | Select a word, not just spaces. | Not saved: a blank has no words in it. |
| Overlap | Part of that is already a blank. Select words outside it. | – |
| Nested | – | Not saved: a blank can't hold another blank. |
| Line break / list | A blank has to fit on one line. Select words on one line. | Not saved: a blank runs across two lines. Keep each blank on one line. |
| Whole text | Leave some words outside the blank, so the card still asks something. | Not saved: a blank covers the whole front. Leave some words outside it. |
| Bold (Bold's key also refuses on a selection touching a blank) | A blank can't be bold or inside bold. Remove the \*\* first. | Not saved: a blank can't be bold or inside bold. |
| `::` | A blank can't contain ::. Select words without it. | Not saved: a blank can't contain ::. |
| Unclosed | – | Not saved: a blank isn't closed. End it with }}. |
| Number range | – | Not saved: blank numbers run from c1 to c99. |
| Number repeated | – | Not saved: two blanks are both c2. Give each its own number. |
| Cap | A front can have up to 5 blanks. Put the rest on a new card. | Not saved: a front can have up to 5 blanks. This one has 6. |
| Edit sheet, zero blanks | – | Not saved: keep at least one blank in the front. |
| Review-mode edit (blank set changed) | – | Not saved: here you can only change a blank's words. Add or remove blanks from the deck page. |
| Basic card in the edit sheet gains blank markup (D154) | – | Not saved: blanks can't be added to this card. Write it again on Add card. |

- D154 rule for the last row: refuse only when the edited Front has **more blank starts than the stored front** (so a Basic card that already holds literal braces, e.g. pasted, can still be edited). Applies in deck and review mode.
- Review-mode sheet on a Cloze card: a `pair-line` under the head. N≥2: "This front makes 3 cards, and changes show on all of them. To add or remove a blank, use the deck page." N=1: "To add or remove a blank, use the deck page."

### 11.5 Preview (N cards)
- Title "Preview" and Close stay. N≥2: 15px ink-2 line under the head "3 cards, one for each blank."
- Cards in an `<ol>` in number order; each an rcard: band, question with the gap, ink rule, the words (22px/500 when `isShortAnswer`), Extra if any. No motion.
- One scroller: `.preview-list` (overflow-y auto, `tabIndex 0`, `role=region`, `aria-label="Cards"`); cards full height, no inner scroll.
- Broken markup: in place of the cards, "Can't preview: " + the Save line without "Not saved:".

### 11.6 Review (and Practice)
- Gap: `<span class="gap"><span class="sr-only">blank</span></span>`; `.gap{display:inline-block;inline-size:3.5em;border-bottom:2px solid var(--ink);vertical-align:-.12em;margin-inline:.1em}`. **Fixed width** (never leaks the answer's length). Ink only: never deck highlight, accent or error (D39e). Survives forced colours.
- Other blanks: plain words. **The question never changes on reveal** (no reflow; keys stay put). Answer under the rule; Extra 12px below (`.extra.marks`, 17px ink-2, max 60ch).
- Long sentences: existing `is-long`; card body scrolls. A gap in a list item works the same. No band cue for Cloze. The typed-answer field never shows. Practice shows the same. No new motion.

### 11.7 Deck page and lists
- **Cards row** (and Added this time): `.f` = Front with each blank as `<span aria-hidden="true">[…]</span><span class="sr-only">blank</span>`; `.b` = the blanks' words in sentence order joined with ", "; tags "1 blank" / "3 blanks" first, then mark tags ("1 set aside", "Flagged") via `rowTags`.
- **Marked-section row:** that card's question (its own blank as […]) and its words; mark tags only. No stage labels on rows (R-D1). Cover bar counts each card.
- **Delete:** 1 blank "Delete card" (existing confirm). N≥2 "Delete 3 cards", confirm "Delete these 3 cards? Their reviews go too. This can't be undone.", failure "Not deleted. Tap Delete 3 cards again."
- **Mark pills (N≥2):** "Bring 3 cards back", "Remove 3 flags". **Aside lines:** one card "The card that asks for “ATP” doesn't come up in reviews until you bring it back."; several "2 of these 3 cards don't come up in reviews until you bring them back."
- **Removal confirm** (ConfirmSheet, only when a removed card has reviews; focus on Cancel; action outlined in error colour, D125): title "Delete the card that asks for “ATP”?" (quoted words cut at 32 chars with "…") / "Delete 2 cards?"; body "You removed this blank, so its card and its 6 reviews go. The other blanks keep their cards and reviews." / "You removed the blanks “ATP” and “glucose”, so their 2 cards and 9 reviews go. The other blanks keep their cards and reviews."; second paragraph as D142 "Your XP, level, streak and days studied are counted from what's saved, so they can change. This can't be undone."; buttons **Delete card** / **Delete 2 cards** and Cancel. Cancel: nothing saved, focus to Front. Confirm: sheet closes, focus to the row, hidden line "Saved. Biology has 13 cards."
- **Saved line:** "Saved 3 cards. Biology has 15 cards." (highlighter on "15 cards"); 1 blank "Saved. Biology has 12 cards."

### 11.8 Rest copy (D153)
- Delete `REST_LINE`, `restLine()` and their TestScreen line (testCopy.ts:121–131); drop planLine's `canRest` branch (:115) so "all by Thursday" returns. Optional: BothBox helper "It starts on a later day." → "It usually starts on a later day." No fresh-start hint.

### 11.9 Builder's pre-delivery checks
Touch targets ≥48×48 at 320; no horizontal scroll at 320/390/1440; visible focus on every key and in Preview; glyphs `aria-hidden`, pressed state spoken; gap = shape + "blank"; red lines' contrast in Snow and Midnight; focus to Front with the bad blank selected; each line announced once; desktop reserve keeps the bar still and the question doesn't change on reveal; one scroller in Preview; render all four themes.

### 11.10 Seeds for the rendered critique
Add card with one and two blanks, the pressed key, key and Save lines, the desktop reserve; Preview with 3 cards; Review gap in four themes, revealed answer with Extra, a long sentence and a blank in a list item at 320; deck rows; the sheet with Make blank, the removal confirm (390 and 1440, Cream), the review-mode line.

## Out

Cloze hints, nested/overlapping blanks, grouping several blanks under one number, typed cloze, cloze in Paste a list, Basic↔Cloze conversion tools beyond adding/removing blanks, archiving deleted history, images.
