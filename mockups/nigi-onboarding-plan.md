# Nigi: onboarding, everyday moments and motion (plan, 2026-11-26)

Planning only. Nothing is built, installed, generated or committed. Mockup: [nigi-onboarding.html](nigi-onboarding.html) (`?screen=1…5` for one screen at phone size, `?sheet=moments` for the everyday moments, `&theme=mist|cream|midnight`). Decisions D87–D96 in [PROJECT-STATE.md](../PROJECT-STATE.md). Draft by chief; reviewed by ui-designer (NIGI-1 plan review, NIGI-2 rendered review, one revision round).

## The user's decisions (2026-11-26)

- **Mascot A, "Nigi" the tuna nigiri.** B and C are dropped.
- **Nigi and the rank badges are separate.** Badges are earned with XP; Nigi is there to "motivate users, make them happy". Nigi never becomes a rank and never wears one.
- **The story:** the problem ("do you always forget flashcards?") with Nigi in a sad place, then "Nigiri will help you", then a daily goal (cards / XP), then subjects, with Nigi reacting at every step, then animations carry you into the app.
- **Sad Nigi on the first screen only.** This overrides D83's "never sad" for that one beat. Everywhere else Nigi never guilt-trips or nags.
- **Animation is a mix:** Higgsfield clips for the two big onboarding moments only; light CSS/SVG code for everyday reactions. Clips keep the flat sticker look.
- **Real emotion:** squash and stretch, hops, sparkles, chosen by chief.
- **Where:** the website's first run, since there are no accounts.

## Who sees onboarding

- A device with **no decks** that hasn't finished or skipped onboarding (`nigiri-onboarded` in localStorage, per device like the theme, never exported). Existing users with decks never see it. A restore brings decks, so it won't show after one.
- **Skip** (top right, every screen) goes straight to Today, saves no goal and no subjects, and marks onboarding done. Today's first-run tile still offers New deck.
- **4 progress bars** for screens 1–4 ("Step N of 4" for screen readers). Screen 5 is the hand-off and has no bars.
- Every screen: one filled button low on the screen, Nigi above the heading, Nigi's line in a speech bubble beside Nigi (`aria-live="polite"`, so a reaction is read once), body text in secondary ink. No "!" anywhere (brief rule).
- **The demo card from MASCOT-1 is dropped** (D84/D85 superseded): the user's story has no "try a card" step, and five screens is the ceiling for a first run.

## The screens

### 1. The problem (Nigi sad)
- **Nigi:** 160px, the **sad pose** (slumped, tuna slice drooping, eyes down) under a small grey rain cloud, with three blank flashcards on the floor. Code animation: the **sigh-droop** twice, then rest; raindrops fall through two cycles, then stop.
- **Bubble:** "I studied all of this. Where did it go?"
- **Heading:** "Do you always forget your flashcards?"
- **Body:** "You study, and a week later it's gone. That's normal: memories fade unless you look again at the right moment."
- **Button:** **Show me how**

### 2. The better way (clip 1: sad turns happy)
- **Nigi:** the framed **stage** (see Higgsfield) plays clip 1 once: the cloud pops into sparkles and Nigi perks up into a cheer. Without the clip (reduced motion, offline, slow, Save-Data), the stage shows the SVG and runs the code **perk-up** (or, under reduced motion, the final cheer pose at once).
- **Bubble (after the clip or the perk-up):** "Oh. That actually works."
- **Heading:** "Nigiri will help you."
- **Body:** "You write the cards. Nigiri brings each one back right before you'd forget it, so it sticks."
- **Button:** **Set my goal** (works at once; never waits for the clip).

### 3. Your daily goal
- **Nigi:** 96px, beside the heading, **listening** pose (head tilt). Reacts to each pick with a **nod-hop** and the line below.
- **Heading:** "Pick a daily goal"
- **Body:** "A goal you'll hit most days beats a big one you won't. You can change it in Settings."
- **Choices:** four ruled rows in a radio group (the Theme picker's pattern, D39b). Each row: the cards number in Bricolage, the XP and the time in secondary text. **Default: 10 cards** (pre-selected, so Continue always works).

| Row | Saved as | Second line | Nigi says |
|---|---|---|---|
| 5 cards a day | 50 XP | 50 XP · about 2 minutes | "Small steps stick. Good choice." |
| **10 cards a day** (default) | 100 XP | 100 XP · about 4 minutes | "That's a good idea. Steady wins." |
| 20 cards a day | 200 XP | 200 XP · about 7 minutes | "Ooh, serious. I like it." |
| 30 cards a day | 300 XP | 300 XP · about 10 minutes | "Big goal. I'll cheer for every card." |

- **Line under the rows (13→15px secondary):** "Reviewing a card earns 10 XP. Writing one earns 15."
- Minutes = cards × 20 s rounded up (D41's rule), so the numbers agree with Today.
- **Button:** **Continue**

### 4. Your subjects
- **Nigi:** 96px, **listening**; reacts to each newly picked subject with a **nod-hop** and that subject's line. Unpicking says nothing.
- **Heading:** "What are you studying?"
- **Body:** "Pick as many as you like. They'll be name ideas for your decks."
- **Chips** (toggle buttons, `aria-pressed`, 48px tall, ink border; picked = ink fill with page text, never the accent): Biology, Chemistry, Physics, Maths, History, Geography, English, Spanish, French, Psychology, Economics, Computer science.
- **Typed entry:** a field "Something else" with an **Add** button (Enter works). Trimmed, 1–40 characters, at most 12 subjects in all. A typed name that matches a chip or an alias picks that chip and gets its line; anything else becomes a new picked chip with a fallback line. A repeat says "Already on your list." Over 12 says "That's 12. Plenty to start with."
- **Button:** **Continue** (works with none picked: Nigi says "No problem. You can name decks later.").

### 5. You're set (clip 2: into the app)
- **Before the tap:** Nigi cheering at 120px, heading "You're all set", and a summary: "Daily goal: 10 cards (100 XP)." and "Subjects: Psychology, Biology." (or "No subjects yet."). Bubble: "Let's make it stick." **Button:** **Start Nigiri**.
- **The tap saves first:** goal and subjects in one write to the settings record. If it fails: "Not saved. Tap Start Nigiri again." and nothing moves.
- **Then the hand-off:** the stage plays clip 2 (Nigi hops onto a sushi plate on a conveyor belt and rides off to the right; the stage ends empty). A tap anywhere skips it. Then code takes over: the stage fades into the page (200 ms), Today slides up 16px and fades in (280 ms), and SVG Nigi rides in on its plate from the right into Today's Study tile and waves (500 ms). Total about 5.5 s with the clip, 0.8 s without.
- **Without the clip / reduced motion:** the code ride-in only, or under reduced motion a 150 ms crossfade to Today with Nigi already waving.
- Focus goes to Today's heading, which reads "Today".

## Nigi's lines for subjects

Shown in the bubble when a subject is picked. Short, warm, no "!", never a promise the app can't keep (no formulas or characters: v1 is plain text).

| Subject (aliases matched when typed) | Line |
|---|---|
| Biology (bio) | "Biology. Cells, genes, you. Good pick." |
| Chemistry (chem) | "Chemistry. Let's make the reactions stick." |
| Physics | "Physics. Big ideas in small cards." |
| Maths (math, mathematics) | "Maths. Rules and definitions stick well on cards." |
| History | "History. Names and dates love flashcards." |
| Geography (geo) | "Geography. Capitals, rivers, the whole map." |
| English (english lit, literature) | "English. Quotes and themes, coming right up." |
| Spanish (español) | "Spanish. Vocabulary is what cards do best." |
| French (français) | "French. Très bien." |
| Psychology (psych) | "Psychology is interesting. Brains studying brains." |
| Economics (econ) | "Economics. Supply, demand, and you." |
| Computer science (cs, comp sci, computing) | "Computer science. Terms and ideas, sorted." |
| German (typed) | "German. Long words, short cards." |
| Art, Music (typed) | "Art. Names, styles and movements." / "Music. Theory terms are great on cards." |

**Fallback for anything else typed** (rotates, never repeats twice in a row, and never echoes the typed text, so it reads well with any input): "That's a good idea." / "Love that. Let's make it stick." / "Nice. I'm in." / "Ooh, good one."

**After the 4th pick:** "That's a full plate. One card at a time." (once).

## What gets saved

| Data | Where | Export / Restore |
|---|---|---|
| `dailyGoalXp`: 50, 100, 200, 300 or `null` (no goal) | the settings record (IndexedDB) | **Exported.** Restore accepts `null` or one of the four; a missing field (older file) means `null`; any other value refuses the file and changes nothing (D12). |
| `subjects`: up to 12 trimmed strings, 1–40 characters, unique ignoring case | the settings record | **Exported.** Missing means `[]`; a bad list refuses the file. |
| `nigiri-onboarded`, `nigiri-met-nigi`, `nigiri-nigi-waved` (a date) | localStorage, per device | **Never exported**, Restore leaves them alone (like the theme, D39d). |

- **No schema version bump:** the settings store isn't indexed on these fields. Reading an older settings record fills the two fields with their defaults. Export **format stays 1**: the fields are additive and optional, so every existing backup still restores.
- **Backup check (for QA at build):** set a goal and three subjects, export, wipe, restore: both come back exactly. Restore an older file without the fields: goal off, no subjects, nothing else changes. Restore a file with `dailyGoalXp: 75` or a 41-character subject: refused, nothing changes. The onboarded flag and theme are unchanged by every restore.
- **XP doesn't change.** Today's progress toward the goal is today's XP by D73's rules (derived). Meeting the goal earns no bonus, so no XP rule, scheduler or streak rule changes. The streak still counts any review (D73).

## Where the daily goal shows

- **Today, Study tile:** Nigi at 64px sits in a **goal ring** in the tile's top-right corner: a 4px ring in the progress colour fills with today's XP, with "40 of 100 XP today" beside it in secondary text. The due count stays the one loud number. Goal met: ring full, "Goal done today". No goal: no ring, Nigi alone.
- **Done:** under the XP ledger one row: "Daily goal: 70 of 100 XP". When this session crosses the goal: "Daily goal done." in the Done highlighter (the one celebration line, D45), and Nigi does the **proud** move.
- **Settings:** a "Daily goal" tile with the same four rows plus "No goal".
- **Not shown:** never on Review, never as a warning, never "you missed your goal". Progress's calendar marking goal days is backlog.

## Subjects and decks

**Decided: subjects pre-fill New deck; they don't create decks** (D91). New deck shows "Your subjects" as chips above the name field; a tap fills the name, which you can still edit, and you still pick the colour. A chip disappears once a deck with that name exists. Onboarding finishes on Today, whose first-run tile offers New deck. **Why:** auto-made decks would be empty decks with colours you didn't pick, filling Decks before you've written anything; New deck stays the only way a deck is made, and the card flow (spec §1) doesn't change at all. Editing subjects in Settings is backlog (nobody needs it in month one: they're only name ideas).

## Nigi across the app

Never on the review card or the Review screen, never on Add card's form, never on the test screen, never beside a rank badge as if it were one.

| Where / when | Emotion and move | Line | Made with |
|---|---|---|---|
| Onboarding 1 | sad, sigh-droop + rain | "I studied all of this. Where did it go?" | code |
| Onboarding 2 | sad → happy | "Oh. That actually works." | **clip 1** (code perk-up fallback) |
| Onboarding 3–4 | listening, nod-hop per pick | goal and subject lines | code |
| Onboarding 5 → Today | cheer, ride off, ride in, wave | "Let's make it stick." | **clip 2** + code ride-in |
| Today, the very first time (after onboarding, or the first time an existing user meets Nigi) | wave ×2 | "Are you ready to learn?" (existing users: "Hi, I'm Nigi. Ready to learn?") | code |
| Today, first open of the day, cards due | wave ×1 | "Ready to learn?" | code |
| Today, cards due, later opens | still, one blink | none | code |
| Today, after 3+ days away | wave | carries D45's "Welcome back." line (not a second line) | code |
| Today, nothing due or goal done | sleepy, slow breathe + z | "All done for today. See you tomorrow." (nothing due, goal not met: "Nothing due. A good time to write a card.") | code |
| Today, 22:00–05:00 local | sleepy | "Studying late? I'll keep you company." | code |
| Done, any session with a rating | cheer + sparkle burst | rotates: "That's how it sticks." / "Nice session." / "Your future self says thanks." | code |
| Done, session crosses the goal | proud (double hop + sparkle ring) | "Daily goal done. See you tomorrow." | code |
| Add card, the first card you ever save | cheer, small | "Your first card. The hard part's done." (once; derived from 0 → 1 cards) | code |

**Bubble rules:** one line, at most about 48 characters, secondary-ink text on the Surface fill with a rule border and a tail toward Nigi. The bubble is the only place Nigi talks; a screen never has two Nigi lines. Lines priority on Today: very first time > welcome back > night > done/nothing due > first open of the day.

## Motion vocabulary

Nigi animates as an SVG with separately movable groups (body, tuna slice, arms, eyes, extras). All transforms and opacity only, from the feet (`transform-origin: 50% 100%`), so it never shifts layout.

**Easings:** `--nigi-out: cubic-bezier(.2,.8,.2,1)` (moves), `--nigi-back: cubic-bezier(.34,1.56,.64,1)` (landings and pops, a small overshoot), `--nigi-inout: cubic-bezier(.45,0,.55,1)` (breathing, droop).

| Move | Used for | What it looks like | Timing |
|---|---|---|---|
| **Blink** | arrival, idle | eyes scaleY 1 → .1 → 1 | 140 ms, once |
| **Wave** | hello | the right arm rotates −14° / +10° from the shoulder, body leans 2° toward it | 2 swings in 900 ms, `--nigi-inout` |
| **Nod-hop** | "good pick" reactions | squash (scaleX 1.05, scaleY .94, 80 ms), hop up 6px (160 ms, `--nigi-out`), land (120 ms, `--nigi-back`); one sparkle pops by the head | 360 ms |
| **Cheer** | Done, onboarding 5 | anticipation squash (scaleX 1.08, scaleY .9, 100 ms) → stretch and jump 14px (scaleY 1.08, 220 ms) → land squash (scaleY .94, 100 ms) → settle (160 ms, `--nigi-back`); arms up; sparkle burst at the peak | 580 ms |
| **Proud** | goal reached | two cheers, the second smaller (10px), with a ring of 5 sparkles | 1000 ms |
| **Sparkle burst** | with cheer and proud | 3–5 four-point stars scale 0 → 1.15 → 0 while moving 12–20px outward and turning 45°, staggered 40 ms | 520 ms each |
| **Sigh-droop** | sad (screen 1 only) | body scaleY 1 → .95 and down 2px, tuna slice tilts 5° down, eyes lower; then a slow rise back | 2.4 s per sigh, 2 sighs, `--nigi-inout`; rain: drops fall 14px and fade, 1.2 s, 2 cycles |
| **Perk-up** | code fallback for clip 1 | the cloud rises 12px and fades (240 ms), Nigi stretches (scaleY 1.08, 160 ms), the face swaps to cheer, then a cheer | 1000 ms |
| **Listening** | onboarding 3–4 idle | head tilt 6° and hold | 300 ms in, held |
| **Sleepy** | night, done for the day | slow breathe scale 1 → 1.03, one "z" rises 10px and fades | 3.2 s cycle, 3 cycles, then still |
| **Ride-in** | the hand-off to Today | Nigi on a plate slides in 40px from the right and lands (`--nigi-back`), then a wave | 500 ms + wave |

**Rules:** nothing loops forever (ambient moves stop after 2–3 cycles); one Nigi move at a time; a move never delays a button or a tap; Nigi sits in its own box, so motion never moves text.

**Sparkle colours:** fixed sticker colours, the same in every theme, never the accent: fill `#FFD45C` (sticker yellow, D86) and `#F28A92` (akami pink), with a 1px `#2B2530` sticker line and a 2px white die-cut, like the mascot. The line carries them on the three light pages, and the fill carries them on Midnight. **Measured (WCAG 2.x, Snow / Mist / Cream / Midnight):** sticker line 13.90 / 14.02 / 14.04 / 1.16; yellow fill 1.32 / 1.33 / 1.34 / 12.23; pink fill 2.22 / 2.24 / 2.24 / 7.28. So every sparkle has at least one edge at 7:1 or more on every page. The cream stage is only 1.06–1.07 against the light pages, which is why its 1.5px sticker line (13.90 or more) is required; on Midnight the stage itself stands out (15.22). No new tokens.

**Reduced motion:** every keyframe off. Nigi shows the move's final pose at once (cheer pose already includes two drawn sparkles). Clips don't play: the stage shows the SVG pose. Screen changes and the hand-off become a 150 ms opacity crossfade or none. Bubbles still appear.

## Higgsfield clips

**How many:** **2 clips** in the app. Budget about **6–8 generations** in all (each clip may need 2–3 retakes to hold the sticker look). Generating is the user's call (credits).

**Background across the four themes: one framed stage, not a render per theme** (D94). Each clip is rendered once on a fixed cream "stage" `#FBEFD9`, shown in a rounded frame (24px radius, 1.5px `#2B2530` sticker line, 1:1) that looks the same in every theme, like Nigi itself. **Why:** 2 renders instead of 8; AI video and H.264 compression drift by a few levels, so a clip "matching" a page colour would still show a visible seam; and the stage reads as Nigi's own little world on Snow, Mist, Cream and Midnight alike. The SVG fallback uses the same stage, so clip and no-clip look alike.

| Clip | Purpose | Length | Aspect / size | Start / end frames |
|---|---|---|---|---|
| **1. Sad turns happy** | onboarding 2, "Nigiri will help you" | 5 s (model minimum 4 s), plays once | 1:1, rendered at 1080, shipped at 720×720 | start: sad Nigi PNG (exported from the SVG) on the stage; end: cheer Nigi PNG |
| **2. Into the app** | onboarding 5, the hand-off | 5 s, plays once, tap to skip | 1:1, 720×720 | start: cheer Nigi PNG; end: the empty stage |

If the chosen model has no 1:1, render 9:16 with Nigi centred and crop to the square frame (`object-fit: cover`).

**Draft prompt, clip 1:**
> Flat 2D vector sticker animation, locked camera, centred. A kawaii tuna nigiri character: a cream rice body (#FFFBF2) with a plum-black outline (#2B2530), a red tuna slice (#D9434F) with two pink stripes (#F28A92) on top, two tiny feet, dot eyes, pink cheeks (#FF9BB0), and a thick white die-cut border around the whole character, like a sticker. Solid flat cream background (#FBEFD9), no texture, no gradient, no lighting; only a soft flat oval shadow under the feet. It starts slumped and sad under a small grey rain cloud, with three blank flashcards on the floor. One flashcard floats up and taps it; the rain cloud shrinks and pops into three yellow (#FFD45C) four-point sparkles; the character stretches up, hops twice with squash and stretch, and ends in a happy cheer with both arms raised. Simple shapes, constant line weight, the same limited palette throughout.
> Negative: 3D, realistic sushi, rice texture, gradients, glow, depth of field, text, letters, logos, extra characters, camera movement, background change.

**Draft prompt, clip 2:**
> Same character, style, palette and solid cream background (#FBEFD9), locked camera. It starts cheering, then a small round white sushi plate on a short conveyor belt slides in from the left. The character hops onto the plate with squash and stretch, waves once at the viewer, and the belt carries it smoothly off the right edge. The last second is the empty cream background only. Flat 2D vector sticker look, constant line weight.
> Negative: same as clip 1, plus a moving background or a visible floor texture.

**Files, size and loading:**
- **Budget:** each clip ≤ 500 KB (H.264 MP4, 720×720, 24 fps, no audio track); about 1 MB for both. A WebM (VP9) copy is optional.
- **Not in the offline app:** the clips sit outside the service worker's precache, so every user doesn't download 1 MB for a one-time screen. Clip 1 starts loading when screen 1 appears, clip 2 when screen 3 appears (`preload="auto"`, `muted`, `playsinline`, no controls, `aria-hidden`; the bubble and heading carry the meaning).
- **Never waits:** a clip plays only if it's ready (`canplaythrough`) when its screen appears; otherwise that screen uses the SVG and code motion for good, never swapping in halfway, never a spinner. Offline, failed, Save-Data or `prefers-reduced-data`: SVG and code.
- **Reduced motion fallback (a still frame):** the SVG pose on the same stage: clip 1 → the cheer pose; clip 2 → skipped, crossfade to Today. Zero extra bytes.

## Checks (for the mockup now, and for QA at build)

1. Each onboarding screen has one filled button in the lower third and fits 390×844 and 360×640 with no scroll (screen 4 may scroll its chips at 360×640; the button stays fixed).
2. Nigi, the stage and the sparkles look identical in all four themes, and none uses the accent; the goal ring uses the progress colour.
3. No "!" and none of the words lost, behind, missed, don't break; the sad copy appears only on screen 1.
4. Nigi never appears on Review or on Add card's form; the due count stays the loudest thing on Today.
5. Goal and subjects round-trip through Export and Restore; bad values refuse the file; older files restore with goal off.
6. Reduced motion: no keyframes, no clip, final poses, crossfades only.

## Open for the user

1. **The two clips:** generate them on Higgsfield now (about 6–8 generations with retakes; the onboarding gets the real sad-to-happy moment) or build with the code-only fallback first and add the clips later (no credits spent yet; the screens already work without them).
2. **Building it:** start implementing this plan (onboarding, goal, subjects, Nigi moments), or change something in the plan first.
