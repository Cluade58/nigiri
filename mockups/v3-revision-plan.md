# v3 revision 1 (seventeenth request, 2026-11-26): plan for the build

Decisions D119–D124 in [PROJECT-STATE.md](../PROJECT-STATE.md). Inputs: PLAN-17 (product-planner), LS-6 (learning-specialist), UI-17B (ui-designer), chief's Part A interface spec (frontend-design loaded). This file is what frontend-builder builds and what QA, code review and the rendered critique check against.

## Part A: look after your decks and your data

**Who uses it in month one:** every student who mistypes a deck name, ends a unit, or wants a copy of their cards.

### A1. Edit deck (rename, colour)

- **Entry:** the deck page cover's top bar, right slot (`DeckPage.tsx` ~92), a text button **Edit deck**. Route `#/deck/:deckId/edit`, a task screen like New deck: no tab bar, centred column on wide screens.
- **Screen:** Back (to the deck page) and the heading **Edit deck**. The name field pre-filled, the six colour swatches with the current one checked, the existing New deck row preview, **Save changes** (the one filled button; sticky on phones exactly like New deck). After a rule at the end of the form: **Delete deck**, a text button in the error colour (words, never a filled block, D39e), placed like Remove test (D36), never in the sticky bar.
- **Save changes:** one `rw` transaction over `decks`: re-read the deck; if missing, go to `#/decks`; else `update(id, { name, colour })`. Never `put()` a stale Deck object (it would bring back a deck deleted in another tab). Touches no card, review, test or schedule.
- **Rules:** empty or spaces-only name → "Write a name for the deck." under the field, focus there, nothing saves (D60 2). Duplicate names allowed. No length cap (New deck and Restore have none); long names wrap with no overflow on the deck page, Decks tab, Today, sidebar and the review band. Button off while saving; a failure keeps the input and shows `notSaved('Save changes')` or `OUT_OF_SPACE`.
- **After saving:** back to the deck page (replace), focus on the deck heading; the new name and colour are the confirmation (no extra line, like the theme picker, D39b).

### A2. Safe deck delete

- **Delete deck** opens an in-app dialog (a sheet on phones, a centred dialog from 48em, like the edit sheet and Restore's confirm), `role="alertdialog"`, focus starts on **Cancel** (as Restore's confirm does), Escape and the scrim cancel, focus returns to Delete deck on cancel.
- **Counts are read when the dialog opens.** Copy (no "lost", "behind", "go down", no XP preview):
  - Title: **Delete AP Bio unit 4?** (the deck's name, wrapping)
  - "This deletes:" then a list: "12 cards and their review history" (0 cards: "the deck, which has no cards yet"), and, only with a test that still applies or is saved: "the test on Friday, Nov 28".
  - "Your XP, level, streak and days studied are counted from what's saved, so they can change. Your other decks stay as they are."
  - "This can't be undone. To keep a copy, export a backup first."
  - Buttons, in this order: **Export backup** (outlined; its result line directly under it, the same lines as Settings), then **Delete deck** (styled like Restore's "Replace everything"), then **Cancel**.
- **The delete:** `deleteDeck(db, deckId)` in `saves.ts`: one `rw` transaction over `decks`, `cards`, `reviews`, `tests`; read the deck's card ids **inside** it; delete reviews by `cardId` (D5), then cards, the test, the deck. A missing deck is a no-op, not an error. After it commits: `clearDraft(deckId)`, then `navigate('/decks', { replace: true, state: { deleted: name } })`; Decks shows one polite status line **"Deleted AP Bio unit 4."** at the top, and focus goes to the Decks heading.
- **Guards:** a busy ref set in the tap's tick, so a double tap deletes once; button off while deleting. Failure: the dialog stays, everything stays, and the line under the button says **"Not deleted. Nothing changed. Tap Delete deck again."**
- **Other tabs:** a review there hits the existing stale path (rating writes nothing; a deck session goes home). Add card there gets `MissingDeckError`. No new code needed beyond what exists; QA checks it.

### A3. Backup status and honest storage copy (Settings → Backup)

- **Shared export helper** (`src/lib/exportFile.ts` or similar): builds the file, hands it to the browser's download (moved out of `Settings.tsx` ~41–52, 86–103), and **only after `download()` returns without throwing** writes `localStorage['nigiri:last-export']` = ISO time. Settings and the delete dialog both use it. The key is per device, never exported, untouched by Restore (like `nigiri:theme`); unreadable storage → treat as none.
- **Tile copy:** "Your cards are saved only in this browser, on this device. Export a backup now and then to keep a copy." Under it, a secondary status line: **"Last exported today at 4:05 PM."** / "Last exported yesterday at 9:12 AM." / "Last exported Nov 20." (local calendar day, the phone's own clock format via `Intl`, D58), or **"Not exported from this browser yet."** It updates right after an export. The existing result line ("Exported. Look for nigiri-backup-….json in your downloads.") stays under the button. Restore's helper text "Replaces every deck and card on this phone." becomes "…in this browser."
- Honesty rule (v3 p16): the wording only claims the export happened, never that the file is safe.

### A4. Edit this card during review

- **Entry:** after **Show answer** only (D120), a text button **Edit** in the review header's empty right slot (`Review.tsx` ~362), `aria-label="Edit this card"`. Before reveal, on waiting and on Done the slot stays empty (keep the slot so nothing shifts).
- Opens the existing `EditSheet` in a review mode **without Delete card**. The review behind is inert (as on the deck page). Save writes text only (`saveCardText`): no review, no schedule change.
- **After Save:** update the current card's front/back in place; keep `snap`, the revealed state, the card key and the queue (don't call `advance()`); re-arm D16's 400 ms guard when the sheet closes; focus returns to Edit. Return times are unchanged.
- **'missing'** (deleted elsewhere): `EditSheet` must stop treating it as saved (today `EditSheet.tsx` ~75 ignores it, a defect on the deck page too). In Review: close the sheet, show "That card isn't here anymore." in the existing status line, and move on (`refreshAndAdvance`). On the deck page: close and let the list refresh.
- Rated in another tab meanwhile: the text saves; this tab's rating goes stale by the existing path (one review in total).

### A5. Small data-safety fixes found in planning

1. **Onboarding after deleting the last deck (PLAN-17, LS-6):** at startup, when there is at least one deck and no `nigiri-onboarded` flag, set the flag. Otherwise an existing user who deletes every deck would get onboarding, and its Yes would overwrite their goal and subjects.
2. **`loadSnapshot` reads in one `r` transaction** (LS-6; `snapshot.ts` ~24–31), so a refresh during a delete never counts deleted reviews.
3. Unit tests (Vitest, fake-indexeddb, fixed clock), from LS-6: deleteDeck leaves no ids of the deck and the export passes `checkBackup`; XP/streak/totals/last-seven-days equal a database seeded with the other deck only; a throw inside the transaction changes nothing; a missing id is a no-op; delete vs rating race both ways; the neglected-card bonus case (XP can rise); rename/colour leave cards, reviews, tests and XP deep-equal and don't recreate a missing deck; saveCardText adds no review and leaves `pickSched`/`previewDue` equal; old snap still saves after a text edit; 'missing' after delete; last-export key written only after a successful download call and absent from the export file.

**Out of this revision:** undo (next revision, D121), Delete card inside Review, the review menu (skip, suspend, flag, details), Space/1–4 shortcuts, status badges, per-deck stats, deck search/sort/filter, session resume, paste list, Bold/List buttons, AI, backup and install reminders, merge import.

### Part A acceptance checks (QA runs them in a real browser with test data)

- **A-1 Rename and colour:** rename a deck to an 80-character name and change it to purple, reload. The deck page, Decks tab, Today, the desktop sidebar and the review band show the new name and colour, with no sideways overflow at 320, 390 and 1440. Every card's `dueAt`, `stability` and `reps` are unchanged in IndexedDB. An empty name shows the error and saves nothing.
- **A-2 Safe delete:** deck A (3 cards, 4 reviews, a test, an Add card draft) and deck B (2 cards, 2 reviews). Delete A: the dialog lists 3 cards with their history and the test date, with no blame words; Export backup works from the dialog; you land on Decks with "Deleted A." After reload: no cards, reviews or test of A, B unchanged, A's draft gone, the export passes Restore's check. Delete B and reload: Today, not onboarding, also on a profile whose decks predate onboarding.
- **A-3 Guards:** a double tap on Delete deck deletes once with no error; with storage forced to fail the dialog stays, the line names the tap, and every record is intact after reload; a second tab reviewing A while the first deletes it writes no review and goes home.
- **A-4 Backup status:** a fresh profile shows "Not exported from this browser yet."; an export from Settings and one from the delete dialog each update the line, which survives a reload; the file has no last-export field; restoring it leaves the status line and the theme unchanged.
- **A-5 Edit in review:** reveal a card, tap Edit, change the front, Save: the new text shows, the answer stays visible, focus is on Edit, the review count and the card's schedule fields are unchanged; while the sheet is open the rating keys can't be reached by Tab or tapped; a Good afterwards writes exactly one review; deleting the card in tab 2 then saving in tab 1 shows the next card and writes no review. Edit isn't offered before Show answer.

## Part B: onboarding as one sequence, Nigi kept in place (UI-17B, settled by chief in D122)

**Who uses it:** every new student, once.

### Settled conflicts (D122)

- **No auto-advance** (amends D98/D113): each intro shot plays once with its timed captions, then settles; nothing moves until the student acts. **Next** is present from each shot's first frame (never re-keyed, so focus holds). Mid-shot, Next / a frame tap / Enter / Space / → settles the shot at once (remaining lines fade in); on a settled shot they go to the next shot. Esc = Skip intro.
- **Skip on every step, including Hold and the question** (amends D101): saves nothing, marks onboarding done, goes to Today. The intro's button reads **Skip intro** (goes to Goal, D98); the questions' and finale's read **Skip**.
- **Back on Goal** (amends D116): shot 5 shows already settled and drawn, the intro controls fade in (240), Nigi travels back (300) and settles, focus on Next. No replay.
- **Kept as story moments, not interface transitions:** captions 520 ms (D118, the user's), lights out / lights on 600 ms, the Cobalt fill 600 ms, the finale cheer 700 ms.
- **D109 amended:** after Yes, the same Nigi travels (300) to the centre at 160px above the fill instead of popping in; timing unchanged.
- **Greeting once:** shot 1's greeting (drawn: 900 ms) is the greeting. Arriving on Today straight from onboarding, Nigi doesn't wave again (its line stays); later days' first-open wave is unchanged.
- **D49 amended:** the onboarding has its own two-column desktop layout (the user: "DESIGN FOR PC").
- The app-wide `.btn` press (80 ms) is unchanged outside onboarding (backlog).

### 1. Motion tokens (in `nigi.css`, used inside `.ob-root`; "out" = `--nigi-out`, "inout" = `--nigi-inout`)

| Token | Value | Use |
|---|---|---|
| `--t-press` | 120ms, out | Buttons and chips: scale .97 plus the colour change (was 80 ms). |
| `--t-fade` | 150ms, inout | Exits, and the reduced-motion crossfades. |
| `--t-step` | 240ms, out | Incoming step content fades in with a 12px shift: from the right going forward, from the left on Back. Old content unmounts at once (was a 150 ms fade). |
| `--t-travel` | 300ms, out | Nigi's FLIP move. |
| `--t-settle` | 180ms, out | Nigi's landing: scale(1.035,.965) at 35%, then back. |
| `--t-react` | 360ms, out | Nod-hop: 18% scale(1.05,.95); 50% up 6% at scale(.98,1.03); 78% scale(1.03,.97). |
| `--t-greet` | 900ms | Drawn shot 1, from 1.2 s: a nod-hop, the pose switches to wave on landing, then a 540 ms wave with two swings. |
| `--t-caption` | 520ms | Unchanged (D118). |
| `--t-scene` | 600ms | Lights out, lights on and the Cobalt fill, unchanged. On desktop the page colour changes with the lights (was a 400 ms linear fade). |
| `--t-cheer` | 700ms | The finale cheer only. |

**Shortened:** goal highlight 300 → 220 ms on `--nigi-out`; number tick 320 → 240; dot pop 420 → 300; chip burst 560 → 480; morph 420 → 300. The cheers on arriving at Subjects and on completing the hold become nod-hops. **Unchanged:** 1500 ms hold, 250 ms drain, 200 ms pop, 120 ms clip fade, 250 ms fade into Today.

### 2. Sequences (t0 = the student's input; focus moves at t0; any new input first `.finish()`es running animations)

| Moment | What happens (ms) |
|---|---|
| Shot N | Plays once; captions at their SHOTS times; the story-bar segment fills over `shotLength`; then settled and nothing runs. |
| Next on a settled shot | Captions exit (150); the lead transition runs (lights, 800, or a cut); the next shot starts. |
| Shot 5 → Goal | t0 clip fades (120) to the drawn calm pose; captions, Next, story bar and cards fade (150); desktop frame line fades (240). t90 Nigi crouches scaleY .96 (60). t150 Nigi travels (300) while Goal content enters (240). t450 settle (180), bubble appears (200). Still by 650. |
| Skip intro | Intro fades (150), Goal enters (240), Nigi fades in at the anchor and settles. |
| Goal pick | Highlight (220), tick (240), nod-hop, bubble text (120). |
| Goal → Subjects | Content enters (240); text changes inside the same bubble; t120 pose → cheer with a nod-hop; dot pop (300). |
| Subjects pick | Burst (480), pose → calm with a nod-hop, new bubble text. Unpicking: Nigi stays still. |
| → Hold | Content enters (240) with the new line; focus to the hold button. |
| Hold complete | Pop (200), nod-hop and sparkles (420); t150 bubble fades (150) and the card morphs in (300); focus to Yes. |
| Yes saved | Fill (600). t300 Nigi, drawn above the fill, travels (300) to the centre at 160px. t600 cheer (700). t1300 fade into Today (250). |
| Back | Content enters from the left (Back on Goal: see above). |

A pose change always comes with a nod-hop; a change of line alone never moves Nigi.

### 3. Nigi continuity

- Move `key={step}` off `.ob` (`Onboarding.tsx` ~377, which remounts Nigi every step) onto a new `.ob-step`. TopBar and one `.ob-anchor` (Nigi plus bubble) sit outside it, so Goal, Subjects and Hold share one Nigi element.
- FLIP with `element.animate` in plain TS (D110): Intro's `onDone` passes the rect of the drawn Pose's `<svg>`; the anchor measures itself in `useLayoutEffect`; the Intro stays mounted 150 ms as an inert overlay while it fades. If `animate` is missing, Nigi doesn't travel.
- **Phones and portrait tablets:** the anchor row sits under the top bar: Nigi in an 88px box (64px under 700px tall) at the left padding, bubble beside it, **including Hold**. At 390×844 Nigi travels from a 273px box at 40% height to the 88px box.
- **Desktop and landscape phones:** Nigi's stage is the intro frame's box, kept as an empty layout box; Nigi's box is 57.4% of the stage width, top at 20% of its height, centred: exactly where the drawn Pose sits in the intro, so the frame dissolves around a Nigi that barely moves. Bubble centred under Nigi, tail up, 17px.

### 4. Layouts

**Desktop `(min-width: 64em)`**, intro and questions on the same grid:

```
[stage = frame box]  gap clamp(3rem,6vw,6rem)  [content ≤34rem: Back · dots · Skip]
[  NIGI, bubble   ]                            [captions or heading, then content  ]
[                 ]                            [Next or Continue, in flow          ]
```

- `--frame-h: min(100dvh − 96px, 760px, min(30vw, 27rem) × 16/9)`; stage width `frame-h × 9/16` (427×760 at 1440×900; 307×546 at 1024×768). Grid centred; stage sticky.
- Intro: the page keeps the shot's colour; captions sit in the content column, left-aligned, Bricolage 800 at `clamp(30px, 2.6vw, 44px)`, height reserved; Next (the white sticker pill) 32px below; Skip intro is a `.btn-text` in currentColor in the same spot as Goal's Skip; intro controls keep the fixed sticker focus ring.
- Questions: no sticky footer; the primary button auto width (min 16rem), left-aligned, 32px after the content; the hold button and question card centred in the column.

**Tablet portrait (48–63.99em):** the phone layout in a 35rem column; the intro stays framed and centred.

**Phones (390, 360, 320):** intro full-bleed, Skip intro pill top right; captions above a full-width Next pill, 24px side insets, 24px + safe area from the bottom. Questions: top bar, anchor row, content, sticky Continue.

**Landscape phone (≤500px tall):** the same two columns, stage about 192px wide, Nigi about 110px.

**Keyboard open on Subjects:** while `#ob-other` has focus, `.ob-foot` stops being sticky and sits after the add row; `.ob-add` gets `scroll-margin-bottom: 16px`; after Add, focus stays in the field.

### 5. Intro without auto-advance

- Remove the timer advance (`Intro.tsx` ~543–551). At `shotLength` the shot is settled: end pose (the clip holds its last frame; after a "settle now" tap the drawn end state shows at `--seek: shotLength`), all of the shot's captions shown, the story-bar segment full.
- Captions accumulate: two-line shots reserve space for both lines at the `is-both` size; line 2 fades in at its time, so nothing shifts on settle.
- Focus order: Skip intro, then Next. The full-frame button becomes pointer-only (`tabIndex=-1`, `aria-hidden`).
- **Rain:** `.ob-drop` gets `animation-iteration-count: var(--n)` and delay `calc(var(--at) + var(--d) − var(--seek))`. Shot 2: starts at 800 ms, 7 cycles, gone by 6.39 s (the shot settles at 6.8 s; use the real take2 timings if they differ). Shot 3: 5 cycles, cut off by the burst at 3.2 s. Each cycle ends transparent, so settled shot 2 shows the cloud with no drops. No `infinite` anywhere in onboarding.

### 6. Reduced motion and fallback

- Reduced motion: no clips, keyframes, travel or transforms; each shot shows its settled state; every change is a 150 ms opacity crossfade; Nigi waits at the anchor; the hold ring still fills; the finale follows D109's reduced rule.
- Missing or failed clips: the drawn scene plays the same beats, captions and settled states.

### Part B acceptance checks (QA)

- **B-1 No auto-advance, and it stops:** wait 15 s on each intro shot: it never moves on by itself, and Next is visible. About 1.5 s after any step settles, `document.getAnimations()` inside `.ob-root` returns nothing running and nothing infinite (also with `?clips=0`, including shot 2's rain).
- **B-2 Timings:** measured with `getAnimations()`: greeting 700–1,000 ms, once; step transitions 200–300 ms; press feedback 100–150 ms; story moments as listed above.
- **B-3 Navigation:** keyboard only, with a visible focus ring: Skip on every step including Hold and the question goes to Today, saves no goal (Settings shows none), and a reload stays on Today. Back on Goal returns to shot 5 settled, focus on Next. Skip intro goes to Goal.
- **B-4 One Nigi, deliberate desktop:** at 390×844, 360×640 and 1440×900, Nigi's box is the same size and within ±4px across Goal, Subjects and Hold; at 1440×900 and 1024×768 the layout is two columns with no sideways scroll and the primary button within 48px of the content.
- **B-5 Who sees it:** a fresh profile sees it; finishing or skipping saves the flag, and a reload lands on Today; a profile with decks lands on Today; reduced motion shows stills only (nothing over 150 ms apart from the hold ring); `?clips=0` (and a failed clip) runs the drawn intro to the end.
