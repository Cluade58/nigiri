# R-C1: notes, migration and Reverse cards (nineteenth request, 2026-11-27)

Decisions D127, D140, D141, D142 in [PROJECT-STATE.md](../PROJECT-STATE.md). Inputs: PLAN-19C (product-planner), LS-19E (learning-specialist), UI-19C (ui-designer, frontend-design loaded). v3 brief p6, checks A05, A11, A17. Conventions as in [r-a-plan.md](r-a-plan.md) and [r-b-plan.md](r-b-plan.md). **This is the one schema change: a validated, versioned migration is a release check (CLAUDE.md v3 note).**

**Who uses it in month one:** every student learning vocabulary (term ↔ definition both ways); every existing user (the migration must keep every card, schedule and review).

## 0. Carried from R-B (do first)

1. **CR-19F F1:** `PasteList.tsx` ~571: Start over picks the asked-for deck only while the waiting list's deck is still the one shown: `if (fromToday && !waitingOff && hasDeck(asked)) setPicked(asked);` (real names). A chip picked by hand survives Start over. e2e: pick another chip, Start over, the hand-picked chip stays and the next list saves there.
2. **CR-19F H1:** `keyboardOffset.ts` ~42: don't reveal on a pinch-zoom resize: reveal from a resize only when `Math.abs(visualViewport.scale − 1) < 0.01`.

## 1. Data model (D140)

- **Note** (new store, index `'id, deckId, createdAt'`): `{ id, deckId, kind: 'basic' | 'reverse', front, back, createdAt, origin? }`. R-C2/R-C3 add optional fields and kind 'cloze' later (no further Dexie bump; backup stays format 2).
- **Card** (index `'id, deckId, dueAt, createdAt, noteId'`): drops `front`, `back`, `origin`; gains `noteId` and `slot: 'fwd' | 'rev'`. Keeps id, deckId, createdAt, the 12 SCHED_KEYS and the marks (`suspendedAt`, `flaggedAt`, `suspendedSpans`).
- `src/lib/notes.ts` (pure): `slotsOf(note)` ('basic' → ['fwd']; 'reverse' → ['fwd','rev']); `faceOf(note, slot) → { prompt, answer }` (fwd: front → back; rev: back → front); `fromV1(card) → { note, card }`. **Every** text reader goes through `faceOf` (cards no longer carry text; `.front`/`.back` on cards must not remain anywhere in src).
- `loadSnapshot` reads notes in its one read transaction and joins in memory (a `notesById` map; derived text never stored).
- **Migration (Dexie `version(2).stores(...).upgrade(tx => …)`):** for every v1 card, `fromV1`: the note gets id = card id, kind 'basic', front and back **exactly as stored** (no trim, no normalisation), origin as it was, the card's createdAt and deckId; the card gains `noteId = id`, `slot: 'fwd'`, loses front/back/origin. **Identical:** card id, deckId, createdAt, all 12 SCHED_KEYS, the three marks. **Zero writes** to reviews, decks, tests, settings, localStorage. One upgrade transaction: if it throws, the database stays at v1.
- **Invariants after migration and after every save/restore:** every review's cardId points to a card and review.deckId = card.deckId; card.cardId = card.id; card.deckId = note.deckId; each note's cards are exactly `slotsOf(note)` (one 'fwd'; 'rev' only for 'reverse'); no note without cards.
- **Old tab:** a tab still running the v1 build gets `versionchange` (Dexie closes it) / `VersionError` → the **reload screen** (§5), never D25's storage screen.

## 2. Backup format 2 (D140)

- Export: `format: 2`, adds `notes`; cards without text. Format 1 files restore through the same `fromV1` (then validated like format 2). Format ≥3 refused with the existing "different version" line.
- Restore validates everything before touching anything, then replaces all stores (now six) in one transaction. Refused, nothing changed, with a plain line: an unknown noteId; a note with no cards; two 'fwd' cards for one note; 'rev' without 'fwd' or on a 'basic' note; a card in a different deck from its note; an unknown slot; a note kind other than basic/reverse; plus every existing check (ids, dates, marks, origin on notes).
- The session record (R-A) and the paste draft (R-B) are untouched by migration; Restore still clears the session record.

## 3. Saves (D140, D141)

- `saveCards` → note-based: `CardDraft = { id, deckId, front, back, both?: boolean }`; `expand(draft)` → one note + `slotsOf` cards. Forward card id = note id = draft id; reverse card id `newId()`; both from `newCardFields(scheduler, cardId, now)` (cardId = own id); createdAt forward then reverse (batch offsets as R-B, over cards in list order). `isRetry` compares the stored **note** (same deck, identical trimmed front/back, same kind) → 'already', no write; otherwise a fresh id for the note and its cards. Paste rows pass `both` from the list-level box; `origin: 'paste'` goes on the note.
- `saveNoteText(db, noteId, { front, back, both? })` (edit sheet, deck mode), one rw transaction over notes, cards, reviews: text only on the note; `both` turned on → add a 'rev' card **only if none exists** (two taps/tabs → one), New, createdAt = now, never copying the forward schedule; `both` turned off → delete the 'rev' card and its reviews (D5). Review mode: text only (structure locked, D120). `'missing'` as today.
- `deleteNote` (Delete card / Delete both cards): the note, all its cards, their reviews, one transaction. `deleteDeck` adds notes. Marks (`setAside`, `bringBack`, `setFlag`) stay per card; the deck-mode sheet's pills act on both cards of a two-card row ("Bring both back", "Remove both flags").
- R-A's `undoRating` unchanged (card-level). Duplicate checks (`questionKey`) run over note fronts.

## 4. Queue: one card per note per day (D141)

- `computeDue` takes a **required** `notesToday` (notes with any card reviewed on now's local day, from `recentReviews` via a card→note map; set-aside cards' reviews included; not `firstReviewAt`).
- Claims run in session order (D3): (1) notes in `notesToday`, and notes with a due Learning/Relearning card, are taken; (2) due studied cards, most overdue first: Learning/Relearning always show; a Review card whose note is taken **rests**; any other Review card shows and takes its note; (3) New cards per deck in writing order: rest if the note is taken; else show if within the share (or no test, or study-ahead) and take the note; else held back. Output: `due`, `resting`, `heldBack`.
- `deckNewCardShare` takes the taken notes as a required argument (TestScreen ~80, doneSummary ~48 can't skip it). A resting card never uses a share slot but stays in `unseen`. `planLine` counts cards actually shown, not `share.share` (testCopy ~99).
- Rest applies on test day and with study-ahead. "Study N cards early" N = due with study-ahead − due without; hidden at 0 (DeckPage ~71).
- Today's count = the session's starting count; "N left" drops by 1 per card; resting cards never start the 90 s wait; Done appears when only resting cards remain; `nextDueAt` and Done's "Next" count resting cards from the start of tomorrow ("Next: 1 card tomorrow.").
- Skip stays an output filter (a skipped forward card keeps its reverse resting); Set aside filters the input (frees the sibling). Undo: a forward card due again takes its note back. Practice ignores rest.
- Every caller of `computeDue` (Nav ~132, deckRows ~13, session ~182, Today, DeckPage, Review, TestScreen, doneSummary) passes `notesToday`.

## 5. XP (D140, D141)

- Writing XP = 15 per **written note** (`origin` not 'paste'); today's writing XP uses note.createdAt. Add card's "+N XP" and the D81 rank-up count notes. Unchanged for every migrated user (one card = one note).
- Adding a direction later: writing XP unchanged. Deleting one direction: writing XP unchanged; its review XP, bonus days and streak days are recounted (the confirm says so).
- D73 R3 bonus: the waiting set leaves out a card whose sibling has a review that day.

## 6. Interface (UI-19C, D142)

Words on screen: the control is **Both directions**; the extra card is the **reverse card**; "note" never appears (rows and counts say "card").

- **Add card:** a checkbox (`.add-box`) inside the form, 20px under Back's format hint; the sticky zone (status, format bar, Save) unchanged. Label "Both directions" 17px/600 ink, ≥48px; helper 15px ink-2, indented to the label text, `aria-describedby`: "Also makes a reverse card: it shows the back and asks for the front. It starts on a later day." Ticked: the deck's highlighter fill, 2px `--pen` border, `--mark-ink` check; on `/add` with no deck: ink fill, page-coloured check. Tab order: Front, Back, Both directions, format bar, Save. Button "Save card" → "Save 2 cards" when ticked (same width). Saved line "Saved 2 cards. Biology has 14 cards." (highlighter on "14 cards"); one card keeps "Saved. Biology has 12 cards." The box keeps its state for the next card in this visit; the D24 draft stores `both` (missing = off); a new visit with no draft starts unticked. Added this time: one row per written card with a "Both directions" tag, +15 XP per row. Preview shows the forward card only.
- **Review:** a reverse card shows "Reverse card" in the card's band after the deck name (15px/400 `--mark-ink`, `margin-left:auto`; the band gets `flex-wrap:wrap; column-gap:12px`); screen readers hear "Biology, Reverse card", then the question. Forward cards unchanged. Practice shares CardPile, so it shows the cue too.
- **Deck page:** cover counts cards ("14 cards, 3 due"). Cards list: one row per written card, with a "Both directions" `.tag` before any mark tags. The marked section lists single cards (a reverse card's row shows the back first, with a "Reverse card" tag). A two-card row in Cards says "Set aside" when both are, "1 set aside" / "1 flagged" when one is. No resting line.
- **Edit sheet, deck mode:** the same checkbox and helper under Back's hint; applies on **Save changes** in one save with the text (a changed box counts as a change for the scrim/Escape rule). On: closes, the row shows the tag, hidden polite line "Saved. Biology has 15 cards." Off with **no** reviews on the reverse card: saves without asking. Off **with** reviews: confirm (`dialog.sheet.confirm`, alertdialog, focus on Cancel): title "Delete the reverse card?"; body "This deletes the reverse card and its 6 reviews. The card that asks the front stays, with its reviews." / "Your XP, level, streak and days studied are counted from what's saved, so they can change. This can't be undone."; buttons **Delete reverse card** (outlined error colour, D125) and Cancel. Delete → the sheet closes, focus to the row, hidden line "Saved. Biology has 13 cards."; Cancel → nothing saved, focus to the box; failure → red "Not saved. Tap Save changes again.", sheet stays. Delete on a two-card row reads **Delete both cards**, confirm "Delete both cards? Their reviews go too. This can't be undone." Mark pills on a two-card row: "Bring card back" / "Bring both back"; "Remove flag" / "Remove both flags".
- **Edit sheet, review mode:** no checkbox; for two-card rows one 15px ink-2 line under the head: forward "This card has a reverse card. Changes show on both."; reverse "This is a reverse card: its question is the Back. Changes show on both cards."
- **Paste a list:** one "Both directions" checkbox in step 2's sticky zone above the button (from 48em and in phone landscape: one row, box left, button right). "Add 6 cards" counts cards (3 rows ticked). Success "Added 6 cards to Biology."; failure "Not saved. Tap Add 6 cards again." The paste draft keeps the box.
- **Reload screen** (CrashScreen's frame, no tabs, never reloads by itself, D53): heading (takes focus) "Nigiri was updated"; body "A newer version opened in another window. Reload this one to keep going. Your cards are saved."; one filled **Reload Nigiri** (off after its tap); tab title "Nigiri was updated".

## 7. Unit tests (LS-19E; T0 = 2026-11-09T15:00Z, fake-indexeddb, the real pinned scheduler)

1. Raw v1 fixture (a frozen copy of the v1 schema in the test): three cards — New; Review with 2 reviews and 1 lapse; pasted, set aside with 1 span, flagged, front "  x ". Open as v2: 3 notes with id = card id and exact text and origin; cards value-equal plus noteId and 'fwd', no front/back/origin; reviews deep-equal.
2. Same fixture at T0 + 1 day, v1 vs v2: equal XP parts, streak, `computeDue` order, allowed, fit and `nextDueAt`.
3. Upgrade throws: open rejects and the database reopens at v1 unchanged.
4. A format-1 file restores to the same records as test 1; its export is format 2; a second export matches except `exportedAt`.
5. Format 2 refused with nothing changed for: unknown noteId; note with no cards; two 'fwd'; 'rev' without 'fwd'; card/note deck mismatch; slot 'x'.
6. Both directions: 1 note + 2 New cards due T0; forward id = draft id; reverse id differs; cardId = own id; forward createdAt < reverse; a retry → 'already', still 2 cards; writing XP +15.
7. Reverse added later to a reviewed forward card: one New reverse card, the forward row identical; a second call still one 'rev'.
8. Reverse turned off: the reverse card and its reviews gone, the rest identical; review XP drops 10 per day the reverse card was reviewed.
9. Both New: due [F]; after Good on F, due [] and resting {R}; next local day due [R].
10. Again on F: at T0+30 s left = 1; at T0+60 s due [F] and R resting.
11. Review siblings due T0−2 d and T0−1 d: due [F]; after F, R rests; next day R shows.
12. Ten Reverse notes, test T0+5 d: shown F1–F4, resting R1–R4, held back 12; a Good-only session is exactly 4 cards; next day R1–R4.
13. Same deck with study-ahead: F1–F10, N = 6.
14. Skip F keeps R resting; setting F aside gives due [R].
15. Undoing F's rating brings F back at its question, R still resting.
16. Only R resting: `nextDueAt` = start of tomorrow; Done says "Next: 1 card tomorrow."
17. Bonus: F and R both due, only F reviewed, the day still earns +20.
18. R-B carry-over: Start over keeps a hand-picked chip; pinch-zoom resize doesn't reveal.

## 8. Acceptance checks (QA, real browser + IndexedDB)

- **RC1-1 Migration:** a v1 database written through raw IndexedDB before the app loads (Dexie v1 = IDB version 10): 3 decks, 30 cards (pasted, set aside, flagged), 120 reviews, a test, a goal. After load: database at v2 with 30 Basic notes (note id = card id); every card id, scheduling field, mark and createdAt byte-identical; reviews identical; XP, streak, due counts, deck rows and test lines unchanged on screen. An old tab open during the upgrade shows the reload screen.
- **RC1-2 Reverse:** "Save 2 cards" writes 1 note + 2 New cards with distinct ids; Today counts 1 today; rating the forward card changes only that card and writes one review with its id; Done says "Next: 1 card tomorrow."; the next local day the reverse card shows with "Reverse card" in its band. A text edit leaves both schedules unchanged. Turning reverse on for an old card with 5 reviews adds a reps-0 card; turning it off (with reviews) shows the confirm and deletes only that card and its reviews; the forward card's next-due time is unchanged.
- **RC1-3 Backups:** format 2 round-trips exactly; a format-1 fixture restores to the same result as the migration; each invalid file in test 5 is refused with nothing changed.
- **RC1-4 Counts and guards:** a Reverse note earns +15 XP once; the fit check and deck count count 2 cards; the deck page shows one row with "Both directions"; a double tap on Save 2 cards gives 1 note + 2 cards; paste with Both directions ticked, 3 rows → 6 cards.
- **RC1-5 Regression:** j1–j14 pass; R-A undo/set aside/Continue and R-B paste work on the notes model; build, typecheck, lint, unit, e2e green; no overflow (320, 390, 1440; Snow and Midnight).

## 9. States to render for the critique (Ink unless noted; seeds `rc1` Biology 9 written cards = 14 cards, one reverse card with 6 reviews, one reverse card set aside; `rc1-rev` a reverse card due; `rc1-long` a reverse card whose back is a 3-item list in "AP Biology unit 4: cellular respiration"; `rc1-paste` 3 rows ticked; `rc1-old` the reload screen)

Add card A1 box off/on (320, 390, 1440, Midnight); A2 `/add` no deck, ticked; A3 390×470 Back focused; A4 saved line and Added row tag. Review R1 reverse card question and answer (320 long name, 390, 1440, Mist); R2 a list back as the question; R3 Practice with a reverse card. Deck page P1 tags, "1 set aside", reverse row in the marked section (320, 390, 1440, Midnight). Edit sheet E1 deck-mode box (390, 1440); E2 confirm (390, 1440, Cream); E3 failed save; E4 both review-mode lines. Paste L1 the zone (390, 390×470, 844×390, 1440, Mist). Reload U1 (390, 1440, Midnight). Done D1 after studying a forward card ("Next: 1 card tomorrow.").

## Out of R-C1

Typed answers (R-C2); Cloze (R-C3); explanation/source fields; archiving deleted history; per-card answer mode; Anki import; Tailwind/Watermelon (R-D, D134).
