# R-B: faster authoring (nineteenth request, 2026-11-27)

Decisions D127, D137, D138 in [PROJECT-STATE.md](../PROJECT-STATE.md). Inputs: PLAN-19B (product-planner), LS-19C (learning-specialist), UI-19B (ui-designer, frontend-design loaded). v3 brief p5, check A03. This file is what frontend-builder builds and what QA, code review, the rendered critique and learning-specialist's re-read check against. Conventions as in [r-a-plan.md](r-a-plan.md).

**Who uses it in month one:** everyone who makes cards (Bold/List, Preview, Ctrl/⌘+Enter); every student with a vocabulary list from a teacher, a spreadsheet or Quizlet's tab export (Paste a list); anyone who adds the same front twice or crams two questions into one card (the notes).

## 0. Carried from R-A (do first)

Done's undo line (`Review.tsx` ~533): " That card is still due." is wrong when the restored card is set aside (another window). Say " That card is set aside." when the restored card has `suspendedAt`, else " That card is still due." Unit or e2e check for both.

## 1. One save contract (D137)

- `saves.ts`: `saveCards(db, scheduler, drafts: CardDraft[], now, opts?: { origin?: 'paste' })` with `CardDraft = { id, deckId, front, back }` (R-C will add `kind`; keep an internal `expand(draft)` that maps one draft to one card spec today).
- **Validate first, outside the transaction:** every draft through `cleanSide`; an empty side throws `EmptySideError` carrying the draft index; at most 100 drafts.
- **One `rw` transaction over decks and cards:** a missing deck throws `MissingDeckError` and nothing is saved. `bulkGet(ids)`: an id not stored → added with `newCardFields(scheduler, id, …)` (`cardId === id`), R-A's marks `null, null, []`, and `origin: 'paste'` when given; an id stored **in the same deck** → `'already'`, and only `front`/`back` are synced with `update()` (never newCardFields, never `put()`; createdAt, deckId, origin, marks and every scheduling field unchanged); an id stored in **another** deck → a fresh id. Returns `{ results: { draftId, card, status: 'added' | 'already' }[], decks: Map<deckId, { deck, count }> }`.
- **Order:** a batch of k new rows gets `createdAt = now − (k−1−i)` ms in list order (dueAt stays `now` via newCardFields), so writing order (D3) follows the list. One card from Add card keeps `createdAt = now`.
- `addCard` becomes a thin wrapper over `saveCards`. **The D24 draft gains an `id`** (made when the draft starts; a new one after each successful save), so a save that committed before the app died can't make a second card when tapped again.
- `requestPersistence()` after commit, as today.

## 2. XP for pasted cards (D137)

Optional card field `origin: 'paste'` (missing = written). `xpOf` R2 (writing XP) and `xpToday` count written cards only; review XP and the bonus are unchanged. `exportBackup` writes `origin` when set; `parseCard` carries it and refuses any other value (a missing one is written). Backup stays format 1. No "+0 XP" or XP mention anywhere on the paste screen. A pasted row the student edited still counts as pasted.

## 3. Add card: format bar, Preview, keys (UI-19B, D138)

**Sticky zone (phones), top to bottom:** the status line, the format bar, Save card. A status line grows the zone upward, so the bar and Save card never move. 1px Rules line across the zone's top, edge to edge (like `.test-zone`); 12px above, 12px between bar and Save card, 16px + safe area below (≈138px without a status line). `scroll-padding-bottom: 190px`. **Keyboard (D138):** a small `visualViewport` hook sets `--kb-offset` (= `innerHeight − visualViewport.height − visualViewport.offsetTop`, ≥0) on the Add card and Paste zones only, which use `bottom: var(--kb-offset, 0)`, so on iOS Safari and Android Chrome (which don't shrink the page for the keyboard) the bar and Save stay above the keyboard. No change to `index.html`'s viewport line. Desktop (≥48em, not sticky): the same row at the column's width, 20px above Save card; the status line stays under the button.

**The row:** flex, wrap, gap 8px. Bold and List on the left; Preview pushed right (`margin-left:auto`). **Each key:** 48px tall, padding 0 12px, radius 12, 1.5px `--ink-2` border, no fill; an 18px glyph, 6px gap, the word 15px/600 ink. Glyphs (viewBox 24, `aria-hidden`): Bold `M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z` stroke 2.2; List three dots (r=1) at x5, y6/12/18 plus lines x9→x20 at the same heights; Preview `rect x3 y5 w18 h14 rx3` plus a line x7→x17 at y12. Pressed: Rules fill and scale(.98) (add `.is-down` on pointerdown if `:active` doesn't show). **On state:** Bold when the selection is inside a `**` pair on its line; List when every selected line starts with "- ": `aria-pressed="true"`, Rules fill, and a 3px ink bar 24px wide along the key's top inside edge; recomputed on `selectionchange`. Preview has no on state.

**Behaviour:** the bar acts on the field that had focus last (Front by default); `pointerdown` → `preventDefault()` so focus, caret and keyboard stay. A press with no pointerdown (keyboard, screen reader) acts on the last-focused field, then returns focus there with the new selection. A hidden polite line says "Bold added." / "Bold removed." / "List started." / "List ended."
- **Bold** wraps the selection in `**` line by line, skipping a leading "- " and outer spaces; a selection already wrapped is unwrapped; no selection inserts `****` with the caret in the middle, or removes an empty pair; **with the caret just before a closing `**`, Bold moves the caret past it** (D138), so phone users can end bold without dragging.
- **List** toggles "- " on every line the selection touches.
- **Enter on a list line** (Front, Back, edit sheet): on "- text" inserts "\n- "; on an empty "- " removes the dash (ends the list) and neither saves nor moves. Elsewhere Enter works as today (Front → Back; Back saves; Shift+Enter newline; composing ignored).
- **Ctrl/⌘+Enter** saves from either field on Add card and in the edit sheet; ignored while composing (`isComposing` or keyCode 229) and on `repeat`. Save card gets `aria-keyshortcuts="Control+Enter Meta+Enter"`.
- FORMAT_HINT stays. D75's "no toolbar" is superseded.

**Preview sheet** (the existing `.sheet`, 35rem dialog from 48em; the form behind is `inert`): head "Preview" (t-title, tabIndex −1, takes focus) and "Close" (btn-text); Close, a scrim tap and Escape close it. Body: CardPile's card with the answer showing (deck band, question, ink rule, answer), no pile layers and none of its lift/draw/answer animations; `max-height: calc(100dvh − 24px)`, a long card scrolls inside. Empty side: "The front is empty." / "The back is empty." in its place, 17px ink-2, not red. No deck chosen yet (`/add`): the band is Rules with ink text "No deck chosen yet". Closing: `flushSync` the close, then `focus()` and `setSelectionRange` in the same click handler (iOS only reopens the keyboard from the tap).

**Edit sheet:** Bold and List only (no Preview), between its status line and Save changes, 12px above the button; Ctrl/⌘+Enter saves; Enter list rules apply.

## 4. Notes under Front (D137, UI-19B)

- One note at a time; the duplicate line wins over the tip. It first appears when Front loses focus, then updates as you type. Container `role="status"`; Front has `aria-describedby` pointing to it. Never red, never stops Save. If Back has focus when a note appears, keep Back in view.
- **"The same question"** = `questionKey(front)` (in `src/lib/quality.ts`): `plainMarks`, NFC, trim, collapse whitespace, lower case; punctuation kept. Checked across all decks.
- **Duplicate line:** one wrapping row, items centred, 12px gap, ≥48px tall: the deck's swatch (6×16), "Biology already has this front." 15px/400 ink, then "Show it" (btn-text 15px/600, underlined) which opens that card in the edit sheet; when the sheet closes focus returns to Show it. Names the current deck if it has the match, else the most recently added match. Edit sheet: the same line, no link, ignoring the card being edited.
- **Multi-part tip:** when the front, as plain text, has two or more `?` with words between them: "This asks 2 questions. One question per card is easier to remember." 15px ink-2, with **"Hide tip"** (btn-text; D138). Hide keeps the caret (pointerdown preventDefault); from the keyboard focus goes to Back. Hidden for that card; it comes back for the next card after a save or when Front is emptied. Shows in the edit sheet too.

## 5. Paste a list (D137, UI-19B, D138)

**Entry:** "Paste a list" in Add card's empty right header slot: btn-text 17px/600, underlined like Edit deck, `justify-self:end` (wraps right-aligned with larger text). The half-typed card stays as its draft. Routes `/deck/:deckId/paste` and `/paste` (deck chips, "Always ask"; a chip picked on Add card is carried over). A form: centred 35rem column on desktop, the phone layout (D49).

**Parsing** (`src/lib/pasteList.ts`, pure): CRLF normalised; blank lines skipped; at most 100 non-blank lines become rows. One leading bullet stripped (`- – — • *` followed by a space). **A tab wins over dashes:** exactly one tab splits; more than one → "Several tabs" with "Split at first tab" / "Split at last tab" (D138). Otherwise the separators are `-`, `–`, `—` **with whitespace on both sides**: exactly one splits; none → "No dash" (not split; the whole line in Front); two or more → "Several dashes" (not split) with "Split at first dash" / "Split at last dash". An empty side after a split → "Empty front" / "Empty back". Colons are not separators. Each row gets `newId()` at parse time; that becomes the card id.

**Header:** Close, "Paste a list", an empty slot. Under it the deck line (`.for-deck`), or on `/paste` the deck chips with the chip picked on Add card already selected.

**Step 1:** label "Your list"; helper above the box (15px ink-2, `aria-describedby`): "One card per line, up to 100. Put a tab, or a dash with a space on each side, between the front and the back." Textarea `min-height: max(9rem, 40dvh)`, 17px; placeholder "mitosis - cell division into two identical cells↵osmosis - water moving through a membrane". Main button **Check the list**. Empty box: red "Not checked: the list is empty." Focus on arrival: the box, or the first chip when no deck is picked.

**Sticky zone at every width on this screen** (Rules top line; on desktop the button is auto width, ≥14rem; `--kb-offset` as on Add card).

**Step 2:** focus the summary (an `h2`, tabIndex −1, scrolled to the top): "40 lines: 34 ready, 4 need a fix, 2 duplicates." 17px/600 (zero parts left out). Rows: `<ol aria-label="Cards from your list">`, 1px Rules between rows, no boxes:

```
[☐ Add]                         Remove
Front  [mitosis                       ]
Back   [cell division into two iden…  ]
[Several dashes]
(Split at first dash) (Split at last dash)
```

- Top line 48px: the checkbox and its label left; "Remove" right (btn-text 15px ink, no confirm: it removes a row, not a card).
- Fields: grid `4em 1fr`, 8px gap; labels "Front"/"Back" left, 15px/600 ink-2; auto-growing textareas, 17px, ≥48px tall, padding 11px 12px; Front 600, Back 400.
- **Add checkbox, unticked by default** (each card approved one by one; no "add all"): unticked a 24px box, radius 6, 1.5px ink-2 border; ticked the deck's highlighter fill, a 2px `--pen` border and a `--mark-ink` check (the picked-chip look; the check carries the state); no deck picked: ink fill with a page-coloured check. The whole label ≥48×48.
- **Rows that need a fix:** label "Fix to add", box `aria-disabled` (still focusable), linked to the row's tags; tapping it puts the cursor in the empty side or on the first split button. Once fixed it reads "Add", still unticked. Nothing ticks itself.
- **Tags** (R-A's `.tag`, wrapping): "No dash", "Several dashes", "Several tabs", "Empty front", "Empty back", "Already in Biology", "Twice in this list" (on later copies only). Duplicate tags never block adding.
- **Split buttons:** `btn-secondary btn-compact`, wrapping; the chosen one gets `aria-pressed` and a check before its words; both stay until the row is ticked or typed in.
- **End of the list:** "Paste more" (compact outlined) opens the same box and helper with an outlined "Check the list"; new rows are appended (existing rows are never re-read) and focus goes to the first new row. Then a Rules line and "Start over" (btn-text).
- **Zone:** the status line, then **Add 3 cards** (or **Add 1 card**). Nothing ticked: a disabled "Add cards" with "Tick Add on the cards you want." above it (15px ink-2).
- **Saving:** the ticked rows go through `saveCards(…, { origin: 'paste' })` in list order. Button off while saving (ref guard; a double tap saves once; a retry after a commit can't duplicate, because the ids were made at parse).
- **Success:** saved rows leave the list; the zone says "Added 3 cards to Biology." with the highlighter on "3 cards"; focus to the summary. If no rows are left: back to step 1 with the same line and focus on the page heading.
- **Failure:** red "Not saved. Tap Add 3 cards again."; rows and ticks stay. Out of space: OUT_OF_SPACE. No deck: "Choose a deck first" under the chips, focus on the first chip. Deck deleted meanwhile: the same as Add card's MissingDeckError line.
- **Over 100 lines:** the first 100 become rows; the rest stay in an open Paste more box under "40 lines weren't checked. Up to 100 at a time."
- **Confirms** (`dialog.sheet.confirm`, outlined error-colour button, plus Cancel): Start over: "Start over?" / "The 36 rows here will be cleared. Cards you added stay in Biology." / **Start over**. Close with rows: "Close this list?" / "36 rows aren't added yet. Closing clears them." / **Clear and close**. Close returns to Add card, keeping the picked chip.
- **Draft:** `nigiri:paste` (localStorage) holds the deck and either the text (step 1) or the rows with ids, edits, splits and ticks (step 2). It survives a reload, is never exported, is cleared by Start over, Clear and close, or when the last row is added; unreadable = none. Restore leaves it alone (like the D24 draft).
- **Speed:** rows use `content-visibility: auto` and are memoised so typing in one row redraws only that row.
- Duplicate checks on the paste screen use `questionKey` against all decks (tag names the deck) and within the list.

## 6. Unit tests (Vitest, fake-indexeddb, fixed `now` T)

1. `pasteList`: one fixture per rule: tab; one spaced dash of each kind; unspaced hyphen ("well-known - famous" splits at the spaced dash only); none; two dashes (ambiguous; first/last split results); several tabs; bullets stripped; empty sides; blank lines; CRLF; 140 lines → 100 rows + 40 unchecked.
2. `formatting`: Bold wrap/unwrap/empty pair/caret-past-closing; List toggle across lines; Enter continue/end list.
3. `quality`: `questionKey` ("**Osmosis**" = "osmosis" = " OSMOSIS "; "osmosis?" ≠ "osmosis"); multi-part rule ("What is X? Why?" yes; "What?" no; "?? " no).
4. `saveCards`: k=3 → createdAt T−2, T−1, T; dueAt T; state New; reps 0; cardId = id; due order is one overdue studied card, then A, B, C.
5. Retry with the same drafts after row 1 was rated Good: card and review counts unchanged; row 1's scheduling fields and createdAt byte-identical (LS-19C).
6. An empty side in draft 2 of 3 throws with index 1 and saves nothing; a missing deck saves nothing.
7. `xpOf` with 2 written and 100 pasted cards, no reviews: writing 30. Fresh device, paste 100, review 10 with any ratings: `xpToday` 120 (100 + 20 bonus).
8. Export → Restore with 3 pasted + 1 written: origin kept, writing 15; a file with `origin: 'typed'` is refused and nothing changes.
9. Test 10 days ahead + 100 pasted: share 10 = rows 1–10 in list order, heldBack 90, fit 4 min; the day before the test, 100 due.
10. Add card's draft id: a draft whose id is already a stored card saves as 'already' (no second card).
11. R-A carry-over: the Done line for a restored set-aside card vs a skipped one.

## 7. Acceptance checks (QA, real browser, test data; "keyboard open" = 390×470 with a field focused; also 320, 390×844, 1440; Snow and Midnight)

- **RB-1 Format:** select "mitosis" in Front, tap Bold → "**mitosis**", focus and selection stay; tap again → restored. In Back: List, type "prophase", Enter, "metaphase", Enter, Enter, then Save → exactly one card, back "- prophase\n- metaphase". Preview shows bold and two bullets; closing restores focus and caret. At 390×470 the bar and Save card are visible above the keyboard area while Front is focused.
- **RB-2 Keys and drafts:** Enter on Front only moves to Back; Enter while composing does nothing; Ctrl+Enter and ⌘+Enter save exactly once, even held; after a save Front has focus and the deck stays; from Today, switching chips keeps the text and saves into the new deck; a reload mid-card restores the draft and saving it makes one card.
- **RB-3 Paste:** paste the 8-line fixture (a duplicate of a deck card, a duplicate within the paste with different capitals, an ambiguous line, a line with no dash, a tab line, a bulleted line, blank lines): the summary counts and tags are right; nothing is ticked. Fix the ambiguous line with Split at first dash; tick 3; Add 3 cards → exactly 3 New cards in IndexedDB (reps 0, dueAt = save time, origin 'paste', createdAt in list order); a double tap still gives 3. Reload: the remaining rows and their edits and ticks are still there. XP on Progress unchanged by the paste. 140 lines → 100 rows and the "40 lines weren't checked" box.
- **RB-4 Notes:** Front "osmosis" with "**Osmosis**" stored: the line appears after leaving Front; Show it opens that card; Save still adds the card. A two-question front shows the tip; Hide tip hides it; a one-question front doesn't. The edit sheet shows both notes (no link).
- **RB-5 Regression and data:** export → restore round-trips pasted cards (origin kept); R-A's Done line says "set aside" for a card set aside in another window; j1–j13 pass; build, typecheck, lint, unit, e2e green; no overflow in the screenshots.

## 8. States to render for the critique (Ink unless noted; seeds `rb` Biology 12 cards incl. "What is osmosis?", `rb-paste` 40-line draft matching the summary, `rb-paste-140`)

Add card A1 empty (320, 390, 1440); A2 390×470 with Front focused and the Saved line; A3 Bold on, List on (390, Midnight); A4 duplicate line (390; 320 with "AP Biology unit 4: cellular respiration"); A5 the tip (390, Cream); A6 Preview with bold and a list (390, 1440), empty back, `/add` with no deck; A7 edit sheet with the bar and duplicate line (390, 1440). Paste P1 step 1 (320, 390, 1440) + empty-box error; P2 mixed rows (320, 390, 1440, Midnight, Mist); P3 nothing ticked, 3 ticked; P4 a split chosen; P5 save failed; P6 success with rows left, and all added; P7 140 lines; P8 Paste more open; P9 both confirms (390, 1440); P10 `/paste` with no deck.

## Out of R-B

AI drafts; topic, explanation and source fields; the unified Add choice; Reverse, Cloze and typed answers (R-C); file import; colon separators; automatic splitting; Preview in the edit sheet; Ctrl+B; approve-all; Tailwind/Watermelon (R-D, D134).
