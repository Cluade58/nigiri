# R-A: review controls (nineteenth request, 2026-11-27)

Decisions D126, D127, D133, D135 in [PROJECT-STATE.md](../PROJECT-STATE.md). Inputs: PLAN-19A (product-planner), LS-19A (learning-specialist), UI-19A (ui-designer, frontend-design loaded). This file is what frontend-builder builds and what QA, code review, the rendered critique and learning-specialist's re-read check against. v3 brief p4, checks A08, A11, A12, D01.

**Who uses it in month one:** anyone who mis-taps a rating on a phone (Undo); students on school laptops and Chromebooks (Space, 1–4); anyone with a card they can't face now (Skip), a card cut from the test (Set aside, instead of Delete, which erases history), a card that's wrong (Flag); anyone whose phone locks or reloads mid-session (Continue).

## 1. Data (D133)

- **Card** gets three optional, unindexed fields: `suspendedAt: Date | null`, `flaggedAt: Date | null`, `suspendedSpans: { from: Date; to: Date }[]`. Not in `SCHED_KEYS`: a rating, an undo and a text edit never touch them. No Dexie version bump. New cards get `null`, `null`, `[]` (or leave them absent; every reader treats absent as null / []).
- **Backup stays format 1.** `exportBackup` writes the three fields; `parseCard` reads a missing field as null / [], otherwise needs an ISO date or null (spans: a list of `{from, to}` ISO dates with from ≤ to); a bad value is refused like any other bad date. Old files restore with nothing set aside.
- **Saves** (`saves.ts`, each one `rw` transaction that re-reads the card and uses `update()`, never `put()`; a missing card is `'missing'`, not an error):
  - `setAside(db, cardId, now)`: sets `suspendedAt = now` (no-op if already set).
  - `bringBack(db, cardId, now)`: appends `{from: suspendedAt, to: now}` to `suspendedSpans` and clears `suspendedAt`, in the same transaction.
  - `setFlag(db, cardId, on, now)`: `flaggedAt = now` or null.
  - `saveRating` additionally returns `before = pickSched(stored)` (the copy it read inside its transaction).
  - `undoRating(db, undo)`: one `rw` over cards and reviews. Refuse with `'changed'` if the card's `reps` or `lastReviewAt` (ms) differ from right after the rating, `'missing'` if the card is gone or the review id is gone or isn't that card's; otherwise delete the review and `update(cardId, undo.before)`. Never ts-fsrs `rollback` (it rebuilds; the stored copy is the record).
- **`withUndone(snap, undo)`** (pure, `snapshot.ts`), mirroring `withSavedRating`: put the restored card back, drop the review, and remove `firstReviewAt[card]` if the restored card is New.

## 2. Queue and counts (D133)

- **One `activeCards(cards)`** (not set aside) is applied to the input of `computeDue`, the fit check, `nextDueAt`/next-due lines, `heldBackDueTomorrow`, the milestone and "studied of M" counts, Today's and the deck page's due counts and the sidebar, and Practice. Pulling the next held-back new card forward is right here (deleting a card already does the same).
- **Skip filters the output only** (the due list, `returningSoon`, `leftCount`; pass the session's skipped set to `pickNext` and `leftCount`). Never remove a skipped card from `computeDue`'s input, or Test mode's share pulls a held-back card forward. A skipped card still counts in Today's and the deck's due numbers; it isn't in Done's count; nothing is written.
- **Where a count leaves set-aside cards out, say so** (hidden at zero): deck cover "12 cards, 3 due, 2 set aside"; test line "30 of 33 studied, 2 set aside"; fit check, in secondary text under the verdict, "Not counting 2 cards set aside."
- A card rated earlier in the session and then set aside stays in Done's count.
- **XP bonus (D73 R3):** in `bonusDays`, a card is left out of a day's waiting set S if it was set aside at that day's end (an open `suspendedAt` counts as running forever; closed spans by `from ≤ dayEnd < to`). Pure, no clock. Resume never takes back a past bonus. Nothing writes `dueAt`/`lastReviewAt`, so Solid and ranks move by at most today's ±20.
- **Not an alternative scheduler:** none of Skip / Set aside / Flag writes a scheduling field. Don't use ts-fsrs's `scheduleStatus: 'suspended'`. Bring back doesn't reschedule; the card is due by its old `dueAt` (it sorts first as most overdue).

## 3. Undo (D126, D133)

- Held **in memory only** in Review: `{ reviewId, cardId, before, afterReps, afterLastReviewAtMs, grade }`, set by each saved rating. A failed or stale rating leaves it as it was.
- Offered on the next card (question or answer), the waiting screen and Done. Ends at the next rating, a successful undo, leaving Review, or a reload (not offered after reload).
- One busy flag shared with the rating keys: the Undo button is off while any save runs and turns off at its own tap; a repeated tap does nothing.
- After a successful undo: re-read (fallback `withUndone`); the restored card shows at its question if it's in `computeDue`'s due list (session options) and isn't skipped or set aside; otherwise the normal pick. The session's card set, Done's count, "N left", XP, streak, calendar, goal and Test share all come from the re-read reviews.
- **Re-rating after undo** is a plain `saveRating` at the new tap (D23 clamps to the restored `lastReviewAt`).

## 4. Session record and Continue (D133)

- `src/lib/session.ts`, localStorage key `nigiri:session`, one record: `{ v: 1, scope: deckId | 'all', early, startedAt, dayKey, current: { cardId, reps, lastReviewAtMs } | null, skipped: string[], startXp, startGoal, hadToday, startUnstudied }`. Written when a session starts, when a card appears, after each rating, skip and undo. Unreadable storage = no record (never an error).
- **Valid only if** `startedAt ≤ now` and `localDayKey(now) === dayKey`; otherwise discarded. Cleared at Done, by Restore, and when its deck is deleted. Written again if Undo brings a Done session back.
- **The session's saved ratings are not stored**: they are the reviews at or after `startedAt` whose card is in scope (read from the reviews store). Nothing unsaved is ever replayed, so resume can't duplicate a rating; `saveRating`'s stale check stays the guard.
- **Today:** "Continue Biology" (deck scope) or "Continue review" (all decks) replaces "Review N cards" when the record is valid, has ≥1 saved rating and ≥1 card left (counted with `early` off). Otherwise the record is discarded. Review never opens by itself. Today's Continue always resumes with `early` off (D63); a deck page "Study N early" session resumes only from the deck page.
- Opening Review for the same scope resumes the record; another scope replaces it.
- **On resume:** re-read; if `current` is unchanged (same reps and lastReviewAt), still due, not skipped or set aside, show it **at its question** (reveal is never stored); otherwise the normal pick. Skipped cards stay skipped. Deleted cards simply aren't there.
- No typed text is kept in R-A (typed-answer drafts are R-C's call).

## 5. Keyboard (A08, D135)

- Acts only when: no Ctrl/Meta/Alt (except Ctrl/⌘+Z), `!event.repeat`, not composing (`isComposing` or keyCode 229), no sheet/menu/dialog open, the target isn't editable (input, textarea, select, contenteditable), and focus is on the page, the card, Show answer or a rating key. Otherwise the key does its ordinary thing. `preventDefault()` only when the app acts (so Space doesn't also click a focused button twice or scroll).
- **Space** = Show answer (question state only; never rates). **1–4** = Again, Hard, Good, Easy, answer state only, through `rate()` so D16's 400 ms guard and the busy check apply; accept `key` "1"–"4" and codes `Digit1–4`, `Numpad1–4`. **Ctrl/⌘+Z** = Undo, fine pointers only, same guards. **Esc** closes the menu or a sheet.
- `aria-keyshortcuts` on the keys ("1"…"4") and on Show answer ("Space").

## 6. Interface (UI-19A, D135)

**Header** (`.session-bar { grid-template-columns: 1fr auto 1fr }`): left ✕ (48×48); centre the count (15px/600, stays centred); right a flex cell (`justify-content:end; gap:8px`) with Undo then ⋯ (48×48).
- **Undo:** `btn-text`, 15px/600, underlined, ≥48×48. Visible "Undo Good" from 24.375em (390px), "Undo" below; `aria-label="Undo Good rating"` at every width. Check: at 390 with "Undo Again" and "128 left", nothing wraps and the count's centre is within 1px of the bar's centre (else move the breakpoint to 26em).
- **⋯:** new `MoreIcon` (viewBox 24, three `<circle r="1">` at x 5/12/19, y 12, currentColor, with the icon stroke), `aria-label="More actions"`, `aria-haspopup="dialog"`, `aria-expanded`.
- States: question/answer with nothing to undo: ✕ · 12 left · ⋯. After a rating: ✕ · 11 left · Undo [Good] · ⋯. Waiting: ✕ · N left · Undo if possible (⋯'s slot stays empty). Done: no bar.
- The old header Edit button is removed (Edit is in the menu).

**Menu sheet** (the edit sheet's container: scrim, sheet, grip; 35rem centred dialog from 48em; review behind is `inert`): head "This card" (t-title, takes focus) with "Close" (btn-text). Rows: full-width buttons ≥56px, 1px rules, label 17px/600 ink, subline 15px secondary, pressed fill Rules.

| Label | Subline | Sign | Shown |
|---|---|---|---|
| Edit this card | Fix the front or back. | chevron | after Show answer only (D120) |
| Flag for later | Marks it on its deck page. | underline | always; when flagged: "Remove flag" / "This card is flagged." |
| Skip for this session | It stays due for next time. | underline | always |
| Set card aside | It stops coming up until you bring it back. | underline | always |
| (1px rule) | | | |
| Keyboard shortcuts | – | chevron | fine pointer only |

Set card aside stays ink (nothing is lost; red is for Delete, D125).

**Lines** (`.review-notice`, above Show answer, or replacing the hint after reveal, until the next tap; the live region says the same plus "11 left."; not on Done):
- Skip: "Skipped. That card stays due for next time."
- Set aside: "Set aside. Bring it back from its deck page."
- Flag: "Flagged. It's listed on its deck page." Unflag: "Flag removed."
- Undo: "Your Good rating is undone."
- Refused, changed: "Not undone. That card changed in another window, so your rating stays." (ink, not red)
- Refused, gone: "Not undone. That card isn't here anymore."
- A menu save fails: the sheet stays open with a red `.status` line above the rows, e.g. "Not saved. Tap Set card aside again." Undo fails: red "Not saved. Tap Undo again." and Undo stays.

**Focus:** closing the menu, toggling Flag or saving an edit → ⋯. Skip, Set aside and Undo → the next/restored card's Show answer. When Undo goes away (worked or refused): Show answer on a card, "Done for now" while waiting, Back to home on Done. D16's 400 ms guard re-arms whenever the menu or a sheet closes. Use a layout effect, not `requestAnimationFrame`, for focus after `inert` lifts (CR-3 B1).

**Key caps** (only `(hover:hover) and (pointer:fine)`): `<kbd class="k-cap" aria-hidden="true">` absolute, top 6px, left 8px, 13px/600 secondary, 1px secondary border, radius 2px, 18px tall, min-width 18px; on the rated key, colour and border `--primary-fg`. **Keyboard shortcuts sheet:** a `<dl>` with 48px rows, 15px caps: Space: Show answer · 1: Again · 2: Hard · 3: Good · 4: Easy · Ctrl/⌘ Z: Undo · Esc: Close a menu; then "1 to 4 work once the answer shows."

**Done:** `.actions` becomes a sticky bottom zone (page fill, 1px top rule, 12px top padding): outlined full-width "Undo last rating" (btn-secondary) when possible, 12px gap, then Back to home at the very bottom (it keeps its spot, so a double tap from the last key lands on Back to home). Undo follows D16's guard after Done appears. Same stack from 48em. `scroll-padding-bottom` equal to the zone (~145px). D114 still holds at 390×844: badge and name visible. The refusal line sits in the zone (role=status). An undo from Done returns to the restored card at its question.

**Today's Study tile:** "Continue Biology" / "Continue review" as the primary button; markup `<span>Continue</span> <span class="name">…</span>`, only the name truncates on one line (`min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap`), full name in the DOM. Line under it: "8 reviewed so far. 12 left, about 4 minutes." (replaces the minutes line; the stop-anytime line stays). "12" equals Review's header count on arrival. The desktop sidebar's Review button is unchanged.

**Deck page:** a section after the Practice row and before Cards, only when there are flagged or set-aside cards. Heading "Set aside", "Flagged", or "Flagged and set aside". Rows are the usual card rows (chevron, open the edit sheet), most recently marked first; the same cards stay in Cards with the same tags. **Tag:** `.tag`, inline-block third line, 15px/600 ink on `--rule`, radius 2px, padding 2px 6px, no motion; never the accent or a deck colour; words "Set aside", "Flagged" (both: 8px apart). **Edit sheet in deck mode:** a status block between the head and Front, then a 1px rule: the tags; if set aside, a 15px secondary line "It doesn't come up in reviews until you bring it back."; a wrapping row of compact outlined pills "Bring card back" and "Remove flag". Each saves at once, the sheet stays open, typed edits are untouched; the block's role=status line says "Brought back. It's in your reviews again." or "Flag removed."; focus moves to the next pill, or the sheet heading if none is left. A failed save: red "Not saved. Tap Bring card back again."

## 7. Unit tests (LS-19A; Vitest, fake-indexeddb, T0 = 2026-11-09T15:00Z)

1. Undo Good on a new card: the card row equals its pre-rating row (state 0, reps 0, lastReviewAt null, dueAt T0); 0 reviews.
2. Undo a lapse: lapses, stability, stabilityFast, difficulty exactly (`toBe`) the values before.
3. A second rating, a deleted card, a deleted review and a repeated undo each refuse and change nothing.
4. A text edit, flag or set-aside made after the rating survives the undo.
5. Re-rate Good at T0+20 s after undo: 1 review, reviewTime T0+20 s, dueAt equals `reviewCard(pre, Good, T0+20s).dueAt`; a tap before lastReviewAt saves at lastReviewAt.
6. Again at T0, undo at T0+5 s: due at/before T0+5 s; `returningSoon` empty.
7. Test 5 days ahead, new cards A–J: allowed {A,B}; after rating A, {B}; after undo, {A,B}; same through `withUndone`.
8. `withUndone(withSavedRating(S, r), u)` equals S (cards, review ids, `firstReviewAt`).
9. `xpOf`, `cardsPerDay` and the streak are equal before the rating and after the undo (the day's first review, and a midday one).
10. Skip A: the pick is B, held back stays {C–J}, "left" drops by 1, `dueByDeck` unchanged.
11. Set aside A: allowed becomes {B,C}. Fit check, 35 cards, 1 day left: 12 min; 10 min after setting 5 aside. Set aside then Bring back leaves the scheduling fields exactly equal.
12. A rating leaves `suspendedAt`, `flaggedAt`, `suspendedSpans` untouched.
13. Bonus with spans: a past day while set aside keeps its +20 after Bring back; today's +20 goes after Bring back.
14. Session count = in-scope reviews at/after `startedAt`; drops by 1 after an undo; the record is discarded when `now < startedAt` or on another day.
15. Resume: an unchanged current card shows at its question; one rated in the meantime isn't shown; 0 reviews written.
16. Backup: missing fields read as null / []; the fields round-trip; a bad date or a span with from > to is refused.
17. e2e (`e2e/j13-review-controls.spec.ts`): `event.repeat` ignored; 1–4 do nothing before reveal; Space never rates; the D16 guard applies to keys; typing "1 2 3 4" and spaces in the edit sheet only changes text.

## 8. Acceptance checks (QA, real browser, test data; seed Biology 4 new cards + Chemistry 2)

- **RA-1 Undo:** rate Biology card 1 Good, tap Undo: reviews go to 0, card 1's stored scheduling fields equal the copy captured before (IndexedDB), it shows at its question, "N left" back to its earlier value. A second Undo does nothing. Undo from Done returns to the card. Two tabs: tab B rates the card after tab A did → tab A's Undo is refused with the line, reviews unchanged. XP on Progress equals its pre-rating value after the undo.
- **RA-2 Keys:** at a question, Space shows the answer and writes 0 reviews; 3 after 500 ms writes exactly one rating 3; 1–4 before the answer write nothing; held keys (repeat) don't double-rate; in the edit sheet and the menu, "1 2 3 4" and Space are ordinary input; key caps show at 1440 and not at 390 (touch emulation).
- **RA-3 Skip / Set aside / Flag:** Skip card A: "N left" drops by 1, 0 reviews, Today's Biology due count unchanged after ✕. Set aside card B: "N left" drops, Today's count drops by 1, the deck page lists B under Set aside with its tag and "1 set aside"; Bring card back restores the count and B's scheduling fields are byte-identical. Flag C: listed under Flagged; no count changes. With a test 5 days away and 10 new cards, setting 5 aside makes the share 1 a day and the fit line names them. Backup export → restore keeps the marks.
- **RA-4 Continue:** rate 2 cards, show the answer on card 3, reload: Today shows "Continue Biology" with "2 reviewed so far. N left…"; it opens card 3 at its question (answer hidden), still 2 reviews; finishing says "4 cards reviewed". Move the clock to the next day: no Continue. Delete the current card in tab B, then Continue in tab A: the next card, no error, no duplicate. A double tap on a key after resume writes one review.
- **RA-5 Layout and focus:** header at 320/390/1440 in Snow and Midnight with "Undo Again" and a 3-digit count: no wrap or overflow, count centred; menu keyboard-only with visible focus, Esc returns focus to ⋯; Done with rank-up + goal + Undo at 390×844 keeps badge, name and Back to home visible; long deck name on Continue truncates on one line at 320.
- **Regression:** existing e2e (j1–j12) pass; build, typecheck, lint, unit, e2e all green.

## 9. States to render for the critique (Ink unless noted)

Review R1 question, nothing to undo (320, 390, 1440); R2 question with Undo after Again (320, 390, 1440, Midnight 390); R3 answer with key caps, Good rated (1440, Midnight); R4 menu before reveal (390, Mist); R5 menu after reveal on a flagged card (390, 1440 dialog); R6 focus on ⋯ after Esc (1440); R7–R11 lines after Skip, Set aside (Cream), Flag, Undo, refused Undo (390); R12 failed save in the menu; R13 waiting with Undo; R14 shortcuts sheet (1440). Done D1 with Undo (390); D2 rank-up + goal + Undo (390×844, 360×640); D3 refused Undo; D4 1440. Today T1 Continue Biology (390, 1440, 320 with "AP Biology unit 4: cellular respiration"); T2 Continue review (390). Deck page P1 section with one set aside, one flagged, one both (320, 390, 1440, Midnight); P2 cover and test lines with 2 set aside; P3 edit sheet with both pills (390, 1440); P4 after Bring card back. Test screen F1 fit line with set-aside cards (390).

## Out of R-A

Card details and status labels beyond the Set aside / Flagged tags (R-D); undo history, undo after reload, undoing skip / set aside / flag; bulk or whole-deck set aside; a flagged view across decks; typed-answer drafts (R-C); Tailwind/Watermelon (R-D, D134); toasts.
