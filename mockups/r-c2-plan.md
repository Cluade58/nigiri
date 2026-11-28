# R-C2: typed answers (nineteenth request, 2026-11-27)

Decisions D127, D144, D145 in [PROJECT-STATE.md](../PROJECT-STATE.md). Inputs: PLAN-19C §5 (product-planner), LS-19G (learning-specialist), UI-19D (ui-designer, frontend-design loaded). v3 brief p7, checks A07, A11. Conventions as in [r-a-plan.md](r-a-plan.md), [r-b-plan.md](r-b-plan.md), [r-c1-plan.md](r-c1-plan.md). **Typed answers are an answer mode, not a card type**; scheduling is unchanged (one rating = one review).

**Who uses it in month one:** language students (accents, spelling), chemistry and maths students who want to produce the exact symbol or expression before seeing it.

## 0. Carried from R-C1 (do first; all Low)

1. `needsRepair` (repair.ts ~36–43) also flags a note with no 'fwd' card and a note whose kind doesn't match its cards (O(N)), so the live snapshot repairs them before a row is shown (CR-19H, QA-19G).
2. `loadSnapshot` (~39): re-read whenever `needsRepair` was true and the repair didn't throw, even if another caller already repaired (CR-19H opt 1).
3. `exportFile.ts` ~55: if the repair throws, catch it and let `checkBackup` on the file decide (CR-19H opt 2).
4. `planRepair`: group cards by note once instead of filtering per note (CR-19H opt 3).
5. Export line: "Not exported. Nigiri needs to repair some cards first: close any other Nigiri windows, reload this one, then tap Export backup again." (UI-CRIT-19F).
6. Test screen on test day: under the plan line, "Reverse cards wait a day." (secondary text) when some unseen cards rest (UI-CRIT-19F).

## 1. Data (D144)

Optional note fields: `answerMode?: 'type'`, `acceptBack?: string[]`, `acceptFront?: string[]` (each entry a non-empty trimmed line; ≤10 per list). No Dexie bump; backup stays format 2. `exportBackup` writes them when set; `parseNote` carries them and refuses `answerMode` other than 'type', non-string entries, or more than 10 entries. `repairNotes`' lone-'rev' swap also swaps `acceptFront`/`acceptBack`. `saveCards`' `CardDraft` and `saveNoteText` carry `type`, `acceptBack`, `acceptFront`; `isRetry` compares them too. Unticking keeps the lists stored (hidden), so nothing typed is lost (D145).

## 2. Compare (D144) — `src/lib/answerCheck.ts`, pure

- `expectedOf(note, slot)`: fwd → `{ answer: note.back, accept: acceptBack ?? [] }`; rev → `{ answer: note.front, accept: acceptFront ?? [] }`.
- `compareTyped(attempt, expected, accept[]) → { level: 'match' | 'case' | 'accents' | 'compare', via: string | null } | null`.
- **Normalise both sides:** CRLF → LF; drop `**` pairs line by line via `boldPieces` (an unclosed `**` stays); NFC; fold ’ ‘ ʼ → ', “ ” → ", U+2010–2015 and U+2212 → -; every whitespace run (tab, NBSP, newline) → one space; trim.
- **Levels**, each tried against the answer and every accept entry before the next level: equal → 'match'; equal after `toLowerCase()` → 'case'; equal after lower case + NFD + removing `\p{M}` → 'accents'; else 'compare'. `via` = the accept entry that produced the best level, or null when it was the answer itself.
- Punctuation, signs, units, digits significant; no number parsing, no NFKC, no fuzzy match.
- **null (no status, side-by-side only)** when `isShortAnswer(expected)` is false (the existing rule: ≤80 plain characters, one line, no list), the normalised expected answer is empty, or the attempt is empty.

## 3. Add card and edit sheet (UI-19D, D145)

- **Type the answer:** a second checkbox with BothBox's markup and CSS, 12px under Both directions' helper. Helper: "In reviews, you type your answer first, then compare it with the card's answer." Keeps its state for the visit; the D24 draft stores `type`, `acceptBack`, `acceptFront`.
- **Also accept** shows only while the box is ticked, inside its group, indented 34px: "Also accept for Back", plus "Also accept for Front" when Both directions is on (15px/600). Each is an auto-growing textarea (one line 52px, up to 5 lines, 17px); Enter makes a new line; Ctrl/⌘+Enter saves. One helper after the last field, every field `aria-describedby` it: "Other ways to write it, one per line. Up to 10." (two fields: "…Up to 10 each."). More than 10 lines: nothing saves; that field gets `aria-invalid`, a red line under it "Up to 10 lines. This has 12." and focus. Blank lines are dropped; entries trimmed.
- Bold and List are `aria-disabled` while an Also accept field has focus (plain lines).
- Tab order: Front, Back, Both directions, Type the answer, Also accept fields, format bar, Save. The Save label doesn't change. Ticking leaves its top where it was whenever the page or sheet scrolls; a sheet that fits grows upward and Save changes stays still (UI-CRIT-19G).
- Keyboard open (390×470): the existing `--kb-offset` zone and scroll padding keep a focused field ≥12px clear of the zone.
- **Edit sheet, deck mode:** the same group under Both directions; a changed box or list counts as a change for the scrim/Escape rule. **Review mode (D145):** for a typed note, the Also accept field(s) show without the box (text only; structure stays locked, D120).
- Paste a list: no Type the answer control in R-C2 (rows are Basic/Both directions; set it per card in the edit sheet).

## 4. Review (UI-19D, D144, D145)

- **Answer mode fixed when the card appears** (a background re-read never swaps the field for Show answer).
- **Before Check, the action zone top to bottom:** the notice line; the label "Your answer" (15px/600, `for` the field); the field (`.input`, 52px, 17px, no placeholder); 12px; **Check answer** in Show answer's element and spot (`aria-keyshortcuts="Enter"`).
- **The field:** `<input>` when the expected answer is one line; an auto-growing `<textarea>` (2–5 lines) when it has several (Shift+Enter makes a new line there). Attributes: `autocapitalize="off" autocorrect="off" spellcheck={false} autocomplete="off"`, no `name`, `enterkeyhint="done"`; `aria-describedby` = the question heading and the cue. The "Reverse card" cue stays in the band.
- **Enter** checks (ignores `repeat` and IME composition: `isComposing` or keyCode 229). Space and 1–4 type while the field has focus (R-A treats it as editable). Space outside the field moves focus to it and never checks.
- **Check** reuses `show()`: writes nothing (no review, no card, no session-record change beyond what Show answer does today), restarts D16's 400 ms guard. Works with an empty field.
- **The attempt** lives in the card phase in memory only and starts empty whenever a card arrives at its question (first card, after a rating, Skip, Undo, reload, resume, ✕). Never in reviews, the session record, localStorage or the export.
- **Focus when a card arrives:** the field on fine pointers; Check answer on touch (tapping the field opens the keyboard).
- **Phone keyboard:** Review joins the `--kb-offset` hook: `.session.is-review { height: calc(100dvh − var(--kb-offset, 0px)) }`; card-stack top padding `max(12px, calc(clamp(16px, 6dvh, 56px) − var(--kb-offset, 0px)))`; the card body scrolls, the page never does. Phone landscape (≥48em wide, <30em tall): the field and Check answer share one row (button ≥10rem).
- **After Check:** a `<dl>` under the ink rule: "Your answer" / "Expected answer" (labels 15px/600 ink-2; values at the expected answer's size: 22px/500 when short, else 17px). Grid `repeat(auto-fit, minmax(min(100%, 14rem), 1fr))`, gaps 16px × 24px (stacks at 320–390, side by side at 768/1440). Your answer is plain text (`pre-wrap`, `overflow-wrap: anywhere`); empty or spaces only shows "Nothing typed" (17px ink-2). When `via` is set: one 15px ink-2 line under Expected answer "Also accepted: 2(x + 1)" (D145).
- **Status:** one `<p>` 16px under the list, 15px/600 body ink, no icon, colour or highlighter: **"Matches."** / **"Same words, different capitals."** / **"Check the accents."** / **"Compare your answer."** (D145: full stops); none when `compareTyped` returns null. Never right/correct/wrong/perfect; never names a rating; no key pre-selected. Not a live region (read once with the focused wrapper).
- **Focus after Check:** the wrapper around the list and status (tabIndex −1, like the answer today); the keyboard closes; 1–4 rate. The hint line and keys as usual.
- Shortcuts sheet: add "Enter: Check answer". Undo/Skip/resume behave as R-A (the field comes back empty). Edit in review: the status is computed at render from the current note. Practice ignores the mode (reveal only).
- Deck page and Added this time: tag **"Type the answer"** after "Both directions", before mark tags.

## 5. Tests (LS-19G; Vitest + e2e)

compareTyped: T1 Paris/Paris, "  Paris "/Paris, "New␣␣York"/"New York"/"New\nYork" vs "New York", sé/sé, Paris/`**Paris**` → match. T2 paris/Paris → case. T3 si/sí, sí/si, Si/sí → accents. T4 si/sí with accept ["si"] → match (via "si"). T5 paris/Lyon with accept ["Paris"] → case; Paris/paris with accept ["Paris"] → match. T6 Paris./Paris, 5kg/5 kg, -5/5, 2x+2/2(x+1), H2O/H₂O, m2/m², 0,5/0.5, Lodz/Łódź → compare. T7 don’t/don't, 1914-1918/1914–1918 → match. T8 null for an expected list "- a\n- b" (even typed identically), an 81-character expected answer, an empty attempt, an expected answer of `** **` (empty once normalised; a lone `**` stays text, §2). T9 every non-null result maps to one of the four status strings.
Writes: W1 type and Check: reviews, cards, notes deep-equal before/after; `nigiri:session` byte-identical; no stored value or export contains the typed text. W2 Check then one rating adds exactly one review; two taps on Check within 400 ms add none. W3 reload after typing: at its question, empty field. W4 Undo: same card back with an empty field. W5 repair of a lone typed 'rev' card swaps the lists; a second run writes nothing. W6 export → restore keeps the fields; `answerMode: 'x'` and 11 entries refused.
Plus §0's items (needsRepair flags; re-read; export survives a throwing repair; the two lines).

## 6. Acceptance checks (QA, real browser + IndexedDB)

- **RC2-1 Hidden and preserved:** on a typed card the expected answer is not in the DOM before Check; typing " Paris " and Enter shows both sides, "Matches.", and "Your answer" exactly as typed; IndexedDB has no review after Check and exactly one after Good; a double tap/held Enter on Check writes nothing.
- **RC2-2 Compare:** capitals, si/sí ("Check the accents."), an Also accept entry ("Also accepted: …"), "5 m" vs "5 km" ("Compare your answer."), a long answer (no status), an empty attempt ("Nothing typed", no status); the words right/correct/wrong never appear.
- **RC2-3 Keys and keyboard:** Space and 1–4 type while the field has focus and rate once after Check; at 390×470 the field and Check answer sit above the (emulated) keyboard with the question's first line visible; the attribute set is on the field.
- **RC2-4 Nothing kept:** reload, Undo, the session record and an export contain no attempt text; a reverse typed card expects the front with the Front list; Add card and edit sheet save the mode and lists (≤10, error at 11), unticking keeps them.
- **RC2-5 Regression and carry-overs:** §0 items observed (live repair of a lone reverse card; export line); R-A, R-B, R-C1 core journeys; build, typecheck, lint, unit, e2e green; no overflow at 320/390/1440 in Snow and Midnight.

## 7. States to render (Ink unless noted; seeds `rc2` Spanish 2 typed yes→sí, Spain's capital→Madrid; `rc2-math` Algebra 1, "Factor 2x + 2"→"2(x+1)" with acceptBack ["2(x + 1)"]; `rc2-list` Biology typed card with a 3-line list back; `rc2-rev` a typed reverse card due)

Add card/edit sheet A1 box ticked (320, 390, 1440, Midnight); A2 both boxes, two fields; A3 390×470 Also accept focused; A4 the 11/12-line error; A5 Added this time tags; E1 deck-mode sheet (390, 1440). Review R1 question, empty field (320, 390, 1440, Midnight); R2 390×470 "si" typed, long question (Mist); R3 Check the accents (Cream); R4 capitals; R5 Matches via accept (390, 1440); R6 Compare at 1440 with focus on the wrapper and key caps; R7 Nothing typed; R8 the list card (320, 1440); R9 reverse typed card question and revealed; R10 after Undo; R11 844×390. Deck page P1 tags (320, 390). Test screen T1 test day with "Reverse cards wait a day." (from §0).

## Out of R-C2

Typed answers in Practice or Cloze; Type the answer on Paste a list; explanation/source fields; storing attempts or match results; number/expression equivalence; Tailwind/Watermelon (R-D).
