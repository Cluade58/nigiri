# Nigi: intro story, onboarding, hold finale and everyday moments (plan, revised 2026-11-26)

Planning and asset preparation only. Nothing is built, installed, generated or committed. Mockup: [nigi-onboarding.html](nigi-onboarding.html) (`?sheet=intro` the intro storyboard, `?` the onboarding sheet, `?sheet=moments` the everyday moments; one screen at phone size with `?intro=1…5`, `?screen=goal|subjects|hold`; `&theme=mist|cream|midnight`). Shot list: [nigi-intro-shots.json](nigi-intro-shots.json). Reference frames: [nigi-refs/](nigi-refs/). Decisions D87–D95 (first version) and **D96–D104 (this revision)** in [PROJECT-STATE.md](../PROJECT-STATE.md).

> **Superseded in part on 2026-11-28 (R-F, D166–D169):** the intro is now one full-screen story that plays by itself and ends with one button, "I want to learn"; the goal and subjects steps and the hold finale are gone from onboarding. [r-f-plan.md](r-f-plan.md) wins over this file wherever they differ.

## Build changes (2026-11-26, after the clips; these win over anything below)

The user said "lets go for the full onboarding version" and changed five things. Decisions D105–D112 in [PROJECT-STATE.md](../PROJECT-STATE.md).

1. **Backgrounds (D106):** shots 1, 4, 5 on **Snow `#F5F7FC`**, shots 2, 3 on **Ink `#17243C`** (Morning cream, Night and Sunlight are gone). Lights out Snow → Ink, lights on Ink → Snow. Questions and finale on the page colour; onboarding always uses Ink + Cobalt + Snow.
2. **Rain (D107):** shot 2 has a grey cloud and rain; it keeps raining at the start of shot 3 and stops when the bulb pops. The fallback draws it in code.
3. **Captions (D108):** big bold app text, no bubble, word-by-word pop. Lines: 1 "Have you ever felt like you forget **everything**?" · 2 "You study all night for the test…" / "…and a week later, it's gone." · 3 "Wait. What if you didn't have to forget?" · 4 "It's called **spaced repetition**." / "Each card comes back right before you'd forget it." · 5 "Short gaps at first. Longer ones once it sticks." / "Let's set you up." Clips at 1.25×. Tap moves on, Skip stays.
4. **Finale (D109):** hold → "Are you ready to remember everything you learn?" → Yes (saves) → the page fills upwards with Cobalt → Nigi pops in cheering → Today. Replaces the circle from Yes and the fly-into-ring.
5. **Effects (D110), plain CSS/TS, no new dependency:** Frequency Selector feel for the goal, chips bursting into yellow and pink sparkles, Pop Stepper dots, Morphing Button from the hold button into the question card.
6. **Clips (D111):** `tools/clips.mjs` holds the one source constant (take1 now, take2 later) and re-encodes to `public/nigi/`, at most 450 KB each; the drawn fallback works with none.

## What changed on 2026-11-26 (the user's review)

1. **An animated intro story comes first**, longer than 5 s, "an animation video type of thing at the start": Nigi waves hello; the scene goes dark; Nigi is sad, "always forgetting your information for tests, never remembering"; Nigi discovers spaced repetition ("I just found out I can create a spaced repetition system to help you"), for short- and long-term memory; then it hands off into the onboarding.
2. **The onboarding questions stay** (goal, subjects), with Nigi happy, saying good job and motivating you.
3. **The finale replaces the conveyor-belt clip:** a "Hold here" button in the centre with Nigi; it grows as you hold; then "Are you ready to remember everything you learn?"; **Yes** goes to Today.
4. Motion energy taken from unrot.com and appcues.com (lessons below), not their style. Nigi keeps the flat sticker look and stays separate from the rank badges (D87).

**Replaced:** the old screens 1 (problem) and 2 (clip 1, sad turns happy) are now the intro; the old screen 5 and clip 2 (the conveyor-belt ride) are replaced by the hold finale (D96, D100). The ride-in move is retired.

## The whole first run (about 60 s)

| Part | What | Length |
|---|---|---|
| Intro story | 5 video shots stitched by the app, captions as app text | about 32 s (skippable at any moment) |
| Goal | Step 1 of 2 | the user's pace |
| Subjects | Step 2 of 2 | the user's pace |
| Hold finale | Hold here → the question → Yes | 1.5 s hold + one tap |
| Into Today | Nigi flies into the goal ring | 0.5 s |

Lesson from the references: Linear's onboarding is "about seven steps in about sixty seconds" (appcues), and Unrot's 5-minute, 31-step flow is flagged as a drop-off risk. So about 60 s in all, and the story never blocks the setup.

**Who sees it:** unchanged (D88): a device with no decks that hasn't finished or skipped onboarding (`nigiri-onboarded` in localStorage, never exported). A restore brings decks, so it won't show after one.

## Intro story

### Format (D97)

- **Several short shots, not one long clip:** 5 shots of 5–7 s, each generated separately with locked start and end frames. Each shot's end frame is the next shot's start frame, so the cuts don't jump. **Why:** short shots keep the character consistent, a bad shot is retaken alone, and the app can fall back shot by shot.
- **9:16, full screen on a phone.** The video fills the screen with `object-fit: cover`; at 390×844 that crops about 9% off each side, so **everything important stays in the middle 70% of the width** (the prompts say so). 3:4 is declined: it would crop about 38% of the width on a phone.
- **720p (720×1280)**, 24 fps, H.264 MP4, **no audio track**.
- **Desktop, tablet and landscape phones (landscape, or wider than 700px and taller than 600px; NIGI-4 fix 6, NIGI-5):** the intro plays in a centred 9:16 frame, `height: min(100dvh − 48px, 900px)`, 28px radius, 1.5px `#2B2530` sticker line, and the page around it is filled with the current shot's background colour (it changes with a 400 ms crossfade). The sticker line is the edge, so compression drift in the video never shows as a seam. Captions and Skip sit inside the frame. When the frame would be narrower than 360px (a landscape phone), Skip and the caption move outside it, beside the frame on the page colour.

### Storyboard

Backgrounds are fixed colours, the same in every theme, like Nigi itself: **Morning cream `#FBEFD9`** (the old stage colour), **Night `#232A40`**, **Sunlight `#FFF1C9`**. Camera locked in every shot. Seconds are our own estimates (no reference timing was observed).

| Shot | s | On screen | Nigi: emotion and motion | Captions (app text, time in the shot) | Into the next shot |
|---|---|---|---|---|---|
| **1. Hello** | 5 | Nigi centred on Morning cream | happy; blinks, small hop, waves twice at you, smiles | 0.4 s "Hi. I'm Nigi." · 2.6 s "Can I tell you something?" | **Lights out (code):** a circle closes on Nigi to Night, 600 ms, then 200 ms of Night |
| **2. Forgetting** | 6 | Nigi on Night; blank flashcards drift down around it and fade into the dark | confused → sad; tries to catch a card, it fades; slumps, tuna slice droops, one tear | 0.4 s "You study all night for a test." · 3.2 s "A week later, it's gone. Again." | hard cut (end frame = shot 3's start frame) |
| **3. Discovery** | 6 | Night throughout; a lightbulb pops on above Nigi (flat yellow, no glow effect) | sad → perks up, eyes wide, one arm up pointing at the bulb | 0.3 s "Wait." · 2.5 s "I just found a way to help you." | **Lights on (code, NIGI-4 P2):** a circle opens from the bulb to Sunlight, 600 ms, mirroring lights out; shot 4 starts on the same pose and bulb on Sunlight |
| **4. Spaced repetition** | 7 | Sunlight; the bulb fades out in the first second; three blank cards fly out in arcs and come back to Nigi one by one, each gap longer than the last; ends with the three cards floating beside Nigi | happy; catches each returning card with a little hop and one sparkle | 0.3 s "It's called spaced repetition." · 3.6 s "Each card comes back right before you'd forget it." | hard cut |
| **5. Let's start** | 6 | Sunlight; the three cards stack neatly beside Nigi | cheers, hops a little, then settles calm and looks at you | 0.3 s "Short gaps at first, longer ones once it sticks." · 3.4 s "Let's set you up." | **Hand-off (code):** the video fades (200 ms) while drawn Nigi moves from the centre into the goal screen's Nigi spot (400 ms, `--nigi-out`), and the goal screen fades in under it |

Total: 30 s of video plus about 1.6 s of code transitions (lights out 0.8, lights on 0.6, hand-off 0.4), **about 32 s**.

**Composition in every shot (NIGI-4 P2):** Nigi centred at about 40% of the height, inside the middle 70% of the width; the lower 30% of the frame is empty background (the caption sits there); every card is blank with no marks. One flat background colour per shot, never changing inside a shot: colour changes happen only in the code transitions.

**Copy rules held:** no "!", no grades, percentages or guarantees; the sad beat is shot 2 only (and the start of shot 3); "short gaps at first, longer ones once it sticks" is the short-term / long-term idea in plain words (scheduler words never reach the screen, except "spaced repetition", which the user asked for as Nigi's discovery; it names the method, not a setting).

### Captions and controls (D98)

- **Captions are app text over the video, never text in the video.** One caption at a time, in a fixed sticker bubble: white `#FFFFFF`, 1.5px `#2B2530` line, ink `#2B2530`, 20px Atkinson Hyperlegible Next, at most 2 lines and 30ch, centred in the lower third above the safe-area inset. The same in every theme and on every shot colour (13.9:1 or more). A caption fades in and rises 6px (200 ms), the previous one fades out (120 ms). **Whole lines, not a typewriter** (readable, and screen readers get the full line). Each caption stays at least 2.2 s.
- **Screen readers:** the videos are `aria-hidden`; each caption is also written into one `aria-live="polite"` region, prefixed "Nigi says:". The intro's region is labelled "Nigi's intro".
- **Skip is always visible**, top right, a 48px white pill with the sticker line, and it is the first focus. **Skip intro goes to the goal screen**, not Today: it skips the story, not the setup. The goal and subjects screens keep their own Skip (to Today, as before).
- **Tap (NIGI-4 P1):** the frame is a real `<button>` named "Next line", second in tab order after Skip. A tap (or Enter / Space / →) shows the shot's next caption and seeks the video to that caption's time; on the shot's last caption it goes to the next shot. So no tap sequence ever hides a caption. Escape = Skip. Lesson from Unrot's chat framing: let the person set the pace.
- **Story bar:** 5 thin segments at the top (Unrot-style stories), each fills during its shot. Fixed colours: 4px, a white `#FFFFFF` track with a 1px `#2B2530` line and a 1.5px white die-cut outside it (so the filled part still reads on Night), filling with `#2B2530`; 8px below the safe-area inset, with Skip below them. `aria-hidden` (the live region carries the content).
- **Focus on the fixed-colour scenes:** Skip, Next line and Next use a fixed ring, 2px `#2B2530` inside a 2px white ring, because the theme accent fails on some shot colours (Sky on Sunlight).
- **Moving content over 5 s** (WCAG 2.2.2): Skip stops and hides it, and tap advances; no pause button needed on a 30 s one-time story.

### Sound (D99)

**Silent, with captions. No music in version one.** Browsers block autoplay with sound, a music toggle would be a second control on a one-time screen, and nobody in the first month has asked for it. Revisit only if testers ask; the clips are generated without audio either way (`generate_audio: false`), so music would be a separate file.

### Loading, size and fallback (D100)

- **Budget: at most 450 KB per shot, about 2.3 MB for all five.** Flat sticker art compresses well at 720×1280 (roughly 600–700 kbps). Encode with no audio track and `+faststart`.
- **Not precached:** the shots sit outside the service worker's precache, so nobody downloads 2 MB for a one-time screen twice. Shot 1 starts loading as soon as the app decides to show onboarding; each next shot starts loading when the previous one starts playing (`preload="auto"`, `muted`, `playsinline`, no controls).
- **Under each video sits the drawn Nigi (inline SVG, zero extra bytes) in that shot's start pose on the shot colour.** The video stays hidden until `playing`, so there is never a black flash, and the SVG acts as the poster.
- **A shot plays only if it can play through when its turn comes.** Otherwise that shot runs its **code fallback**: the SVG poses with the existing code moves (wave, sigh-droop, perk-up, nod-hop, cheer) and the same captions on the same timing. The next shot tries video again. Never a spinner, never a wait.
- **Offline, failed, Save-Data or `prefers-reduced-data`:** the whole intro runs as the code fallback.
- **Reduced motion:** no video and no keyframes. Each shot shows its end pose as a still on its colour, **both captions shown together** (the bubble allows 4 lines here), and a **Next** button at the bottom (Skip stays; focus stays on Next across stills). Shot 4's still shows the three cards on an arc with widening gaps, so the method still reads. Changes between shots are a 150 ms crossfade. The person reads at their own pace.

## The onboarding questions (revised)

Every screen: one filled button low on the screen, Nigi above the heading, Nigi's line in a speech bubble beside Nigi, Back (text button, top left) and Skip (top right, goes to Today, saves nothing). **2 progress bars** ("Step N of 2" for screen readers). Screen reader and bubble rules unchanged from the first version: the opening line is plain text with a hidden "Nigi says:", reactions go to one debounced `role="status"` region, the bubble keeps a fixed 2-line box (3 under 360px), lines crossfade in 120 ms.

Lesson from appcues (Notion, Clay): every answer visibly changes something. Here, every pick gets Nigi's move and a new line at once.

### Goal (step 1 of 2)

- **Arrival:** drawn Nigi lands in its spot from the intro hand-off (or fades in after Skip intro), does a **nod-hop**, and says **"First, a daily goal. What feels doable?"**
- Rows, XP naming, default 100 XP, the note and the minutes rule: **unchanged** (D89).
- **Each pick:** nod-hop plus that row's line: 50 "Small steps add up. Good choice." · 100 "That's a good idea. Steady wins." · 200 "Ooh, serious. I like it." · 300 "Big goal. Stop whenever you need to."
- **Button:** Continue.

### Subjects (step 2 of 2)

- **Arrival:** Nigi does a small **cheer** (the "good job" beat) and says **"Good job. Now, what are you studying?"**
- Chips, typed entry, limits, errors and scrolling rules: **unchanged** (D90 and the first version's NIGI-2 fix 2). Each new pick gets a nod-hop and its subject line (table below).
- **Button:** Continue (works with none picked; the finale then opens with "No problem. You can name decks later.", NIGI-4 fix 8).

## The hold finale (D101)

**Screen (no progress bars, Back top left, no Skip):** Nigi 120px centred in the upper half with its bubble **"Nice. One last thing."** (with no subjects picked: "No problem. You can name decks later."); below it, centred, the **hold button**: a 144px circle (`--primary-bg`, `--primary-fg` text, the app's primary button, so it is app UI, not a sticker) with the words **"Hold here"**, and a 4px ring track (`--rule`) **10px outside it** that fills with `--progress`; the gap keeps the ring apart from the button even when they share a colour. Button and ring sit in a **reserved 250px box** and scale together as one unit (transform only), so nothing around them moves. Under it one 15px secondary line, the helper slot, a `role="status"` region (empty at first).

**Mobile long-press guard (NIGI-4 P3):** the button has `touch-action: none; user-select: none; -webkit-touch-callout: none` and blocks the context menu, so a phone never opens text selection or a menu during the hold. `pointercancel` or `pointerleave` counts as an early release.

| Moment | What happens |
|---|---|
| **Press (pointer)** | The ring starts filling clockwise; button and ring grow together from 1 to **1.3×** (172 → 224px across the ring) over the hold (`--nigi-inout`); Nigi crouches (anticipation squash grows to scaleY .9). At half: Nigi's bubble says "Keep going." Haptic tick (`navigator.vibrate(8)`) at 1/3 and 2/3 where supported (Android); iOS gets the visual only. |
| **Hold length** | **1.5 s.** Long enough to feel like a small promise (Unrot's "micro-commitment"), short enough not to annoy. Our own number; Unrot's wasn't observed. |
| **Early release** | The ring drains and the button shrinks back in 250 ms (`--nigi-back`), Nigi stands up, nothing else changes. The helper says **"Keep holding until the ring fills."** After a **second** early release, a plain text button appears under it: **"Tap to continue instead"** (48px tap area), which completes at once. It also covers screen readers that send pointer events (iOS VoiceOver), so the plan doesn't rely on `detail === 0` alone. |
| **Complete** | Haptic 20 ms; the button pops (1.3 → 1.45 and fades, 200 ms) into a sparkle burst; Nigi **cheers**. Then (150 ms later) the bubble row and button give way to the question: heading **"Are you ready to remember everything you learn?"** and one filled button **Yes** in the foot. |
| **Keyboard** | The hold button is a real `<button>`. Enter or Space **completes at once** (a plain press, no hold needed), with the same pop. |
| **Screen reader** | Name "Hold here", description (hidden) "Press and hold, or press to continue." A click with no pointer hold (assistive-tech activation, `detail === 0`) completes at once. On complete, focus moves to **Yes**, which is described by the question heading, so it reads "Yes, button. Are you ready to remember everything you learn?" |
| **Reduced motion** | The ring still fills (it answers your finger, so it's feedback, not decoration); no growth, no squash, no burst; the question crossfades in 150 ms. |
| **Yes** | Saves goal and subjects in one write (as D91). If it fails: **"Not saved. Try Yes again."** under the button, and nothing moves. |
| **Into Today** | Today is revealed by a circle growing from the Yes button's centre (`clip-path`, 480 ms, `--nigi-out`) while drawn Nigi flies from the finale into its goal ring in Today's header (520 ms) and waves. Focus goes to Today's heading. Reduced motion: a 150 ms crossfade, Nigi already in the ring. |

**No "Not yet" (D101):** "Not yet" would have nowhere useful to go: the setup is already done, and the app is the only next step. Back (top left) stays for anyone who wants to change a pick. So **Yes is the only way forward**. The question is the user's line and stays as written; it is a feeling, not a promise of a grade.

**Today's very first line changes** (D92 amended): "Are you ready to learn?" would repeat the question just answered, so the first-time line is **"Let's make your first deck."** (next to the first-run tile's New deck). Existing users meeting Nigi still hear "Hi, I'm Nigi. Ready to learn?"

## Lessons from the two references

Sources opened by competitor-researcher (NIGI-R1): appcues.com's article (text claims) and unrot.com (text only, no onboarding on the page); Unrot's onboarding was read from screensdesign.com's chapter list and analysis of a 5:19 recording. **No motion was observed directly**; timings are from chapter timestamps or ours.

1. **Short opening beat, then move.** Unrot's mascot greeting runs about 5 s before Continue. → Shot 1 is 5 s and Skip is live from the first frame.
2. **Tell the problem as a conversation, one line at a time.** Unrot frames the problem as a chat with its mascot. → Nigi's captions arrive one whole line at a time, and a tap moves on.
3. **Commit with a hold, then pay off straight away.** Unrot has a hold-to-confirm "micro-commitment" right before its payoff. → The hold finale goes straight into the question and Today, with no loader in between.
4. **Every answer visibly changes something** (appcues on Notion and Clay). → Nigi reacts to every pick at once.
5. **Keep the whole thing short and end in the real product** (appcues on Linear, about 60 s; Unrot's 5 min flagged as a drop-off risk). → About 60 s, ending on the real Today, not a summary screen (the old "You're all set" screen is gone).

## Nigi's lines for subjects

Unchanged from the first version. Short, warm, no "!", never a promise the app can't keep.

| Subject (aliases matched when typed) | Line |
|---|---|
| Biology (bio) | "Biology. Cells, genes, you. Good pick." |
| Chemistry (chem) | "Chemistry. Let's make the reactions stick." |
| Physics | "Physics. Big ideas in small cards." |
| Maths (math, mathematics) | "Maths. Rules and definitions stick well on cards." |
| History | "History. Names and dates love flashcards." |
| Geography (geo) | "Geography. Capitals, rivers, the whole map." |
| English (english lit, literature) | "English. Quotes and themes fit cards well." |
| Spanish (español) | "Spanish. Vocabulary is what cards do best." |
| French (français) | "French. Très bien." |
| Psychology (psych) | "Psychology is interesting. Brains studying brains." |
| Economics (econ) | "Economics. Supply, demand, and you." |
| Computer science (cs, comp sci, computing) | "Computer science. Terms and ideas, sorted." |
| German (typed) | "German. Long words, short cards." |
| Art, Music (typed) | "Art. Names, styles and movements." / "Music. Theory terms are great on cards." |

**Fallback for anything else typed** (rotates, never echoes the typed text): "Love that. Let's get writing." / "Nice. I'm in." / "Ooh, good one." **After the 4th pick:** "Lots to write about. Nice." (once).

## What gets saved

Unchanged (D91), except that the write happens on **Yes** instead of Start Nigiri.

| Data | Where | Export / Restore |
|---|---|---|
| `dailyGoalXp`: 50, 100, 200, 300 or `null` | the settings record (IndexedDB) | Exported. Missing (older file) = `null`; any other value refuses the file and changes nothing (D12). |
| `subjects`: up to 12 trimmed strings, 1–40 characters, unique ignoring case | the settings record | Exported. Missing = `[]`; a bad list refuses the file. |
| `nigiri-onboarded`, `nigiri-met-nigi`, `nigiri-nigi-waved` | localStorage, per device | Never exported; Restore leaves them alone. |

No schema version bump; export format stays 1. Backup checks for QA at build are unchanged. **XP doesn't change** (D73): meeting the goal earns no bonus.

## Where the daily goal shows

Unchanged from the first version: Nigi inside a 56px goal ring in Today's header (the Study tile and its due count stay the loudest thing); one row on Done ("Daily goal done." as the one celebration line when crossed); a "Daily goal" tile in Settings with "No goal". Never on Review, never a warning.

## Subjects and decks

Unchanged (D90): subjects pre-fill New deck as name chips; they never create decks.

## Nigi across the app

Never on the review card or the Review screen, never on Add card's form, never on the test screen, never as a rank.

| Where / when | Emotion and move | Line | Made with |
|---|---|---|---|
| Intro shot 1 | happy, wave | "Hi. I'm Nigi." / "Can I tell you something?" | **video** (code fallback) |
| Intro shot 2 | confused → sad | "You study all night for a test." / "A week later, it's gone. Again." | **video** (sigh-droop fallback) |
| Intro shot 3 | sad → idea | "Wait." / "I just found a way to help you." | **video** (perk-up fallback) |
| Intro shot 4 | happy, catches returning cards | "It's called spaced repetition." / "Each card comes back right before you'd forget it." | **video** (nod-hop fallback) |
| Intro shot 5 | cheer → calm | "Short gaps at first, longer ones once it sticks." / "Let's set you up." | **video** (cheer fallback) |
| Goal | nod-hop on arrival and per pick | "First, a daily goal. What feels doable?" + goal lines | code |
| Subjects | small cheer on arrival, nod-hop per pick | "Good job. Now, what are you studying?" + subject lines | code |
| Hold finale | calm → crouch while holding → cheer | "Nice. One last thing." (none picked: "No problem. You can name decks later.") / "Keep going." | code |
| Today, the very first time | fly-in, wave ×2 | "Let's make your first deck." (existing users: "Hi, I'm Nigi. Ready to learn?") | code |
| Today, first open of the day, cards due | wave ×1 | "Ready to learn?" | code |
| Today, later opens | still, one blink | none | code |
| Today, after 3+ days away | wave | D45's "Welcome back." | code |
| Today, goal done | still, content | "Goal done today." | code |
| Today, 22:00–05:00, cards due | sleepy | "Studying late? I'll keep you company." | code |
| Today, nothing due | sleepy | "All done for today. See you tomorrow." (goal set, not met: "Nothing due. A good time to write a card.") | code |
| Done, any session | cheer; sparkle burst only on the day's first Done | "That's how it sticks." / "Nice session." / "Your future self says thanks." | code |
| Done, session crosses the goal | proud; still if a rank-up shows | "See you tomorrow." | code |
| Add card, the first card ever | small cheer beside "Added this time" | "Your first card. The hard part's done." | code |

**Bubble rules:** unchanged (one line, about 48 characters at most, ink on Surface with a rule border; one Nigi line on a screen; Today's line priority as before with "Let's make your first deck." as the very-first-time line). The intro's caption bubble is the fixed white sticker version, because it sits on video.

## Motion vocabulary

Unchanged moves: blink, wave, nod-hop, cheer, proud, sparkle burst, sigh-droop (intro fallback only), perk-up (intro fallback only), listening, sleepy. Easings `--nigi-out`, `--nigi-back`, `--nigi-inout` as before. **Added:** *lights out* (circle close to Night, 600 ms, code), *lights on* (circle opens from the bulb to Sunlight, 600 ms, code), *hold crouch* (scaleY 1 → .9 over the hold, released with `--nigi-back`), *fly-in* (FLIP from the finale or intro into its spot, 400–520 ms, `--nigi-out`). **Retired:** ride-in.

**Rules:** transforms and opacity only (the circle reveals use `clip-path`); nothing in the app loops or runs past 5 s **except the intro story, which is skippable at every moment**; one Nigi move at a time, a new one cancels the current one; a move never delays a button. Sparkle colours and their measured contrast: unchanged (D94).

**Reduced motion:** every keyframe off; final poses; 150 ms crossfades; intro as stills with Next; the hold ring still fills.

## Higgsfield shots

**What gets generated:** the **5 intro shots** in [nigi-intro-shots.json](nigi-intro-shots.json), nothing else (the old clip 1 and clip 2 are dropped). **Model:** Seedance 2.5 (Higgsfield's default; 4–30 s, start and end images, image references, 720p). **Budget:** about **10–15 generations** (2–3 takes per shot). The main conversation runs them (the user authorized it once this plan is reviewed); it should confirm the exact parameter names with the model's own settings before the first call.

**Reference frames** (in `nigi-refs/`, 1080×1920, background filled, exported from the same SVG drawings the app uses, so the video and the drawn fallback match):

| File | Pose | Background | Used as |
|---|---|---|---|
| `nigi-sheet.png` | all five poses in a row, 2880×1440 | Morning cream (so the white die-cut shows) | image reference for every shot (character lock) |
| `s1-start.png` | calm | Morning cream | shot 1 start |
| `s1-end.png` | wave | Morning cream | shot 1 end |
| `s2-start.png` | calm, looking up, two blank cards falling | Night | shot 2 start |
| `s2-end.png` | sad, one tear | Night | shot 2 end, shot 3 start |
| `s3-end.png` | idea: wide eyes, arm up, lit lightbulb | Night | shot 3 end |
| `s4-start.png` | the same idea pose and bulb | Sunlight | shot 4 start (after the lights-on transition) |
| `s4-end.png` | cheer, three cards floating beside | Sunlight | shot 4 end, shot 5 start |
| `s5-end.png` | calm, three cards stacked beside | Sunlight | shot 5 end |

**Acceptance for a take** (the main conversation checks each before keeping it): the character matches the sheet (tuna slice with two stripes, cream rice, white die-cut, dot eyes); no letters or text anywhere; the background stays one flat colour (or the one planned change in shot 3); the camera doesn't move; the first and last frames match the start and end images closely enough that the cut doesn't jump; Nigi stays in the middle 70% of the width and the lower 30% stays empty. Re-encode to ≤ 450 KB. **Colour match (NIGI-4 fix 5):** sample the first, middle and last frame of each encoded shot as the browser renders it; if the background differs from its named colour by more than ΔE 2, correct it in the re-encode and tag it BT.709, so the page fill, the circle transitions and the SVG underlay don't show a step.

## Checks (for the mockup now, and for QA at build)

1. The intro: Skip visible and reachable on every shot (first focus), Skip goes to the goal screen, tap advances, captions are app text and announced; total about 32 s.
2. A missing or slow shot falls back to the drawn Nigi with the same captions and no spinner; reduced motion shows stills with Next and no video.
3. The hold: 1.5 s pointer hold, early release drains and shows the helper, the second early release shows "Tap to continue instead", Enter / Space / assistive click complete at once; Yes is the only way forward and focus lands on it.
4. Nigi, the stage colours, captions and sparkles look identical in all four themes and never use the accent; the hold ring uses the progress colour.
5. No "!", no grades or guarantees; the sad beat only in intro shots 2–3; goal and subjects round-trip through Export and Restore (D91).

## Review record

- **First version:** NIGI-1 (plan review, FIX, all applied), NIGI-2 (rendered review, FIX, 3 required applied), NIGI-3 (recheck, PASS). Final shots of the first version: `screenshots/nigi/r1/`.
- **This revision:** NIGI-R1 (competitor-researcher, the two reference sites). **NIGI-4 (ui-designer plan review): FIX**, 3 priority changes and 8 corrections, all applied: P1 a tap shows the next caption and never skips one; P2 shot 3 stays on Night with a code "lights on" transition, props carry across cuts (new `s4-start.png`, three cards), and a fixed composition in every prompt; P3 the hold button and its ring scale together in a reserved box, with the mobile long-press guard. Corrections: shot 3 and 5 caption timing (shot 5 now 6 s), story bar colours, a fixed focus ring on the intro, the colour-match check, the landscape-phone rule, 4-line reduced-motion stills, the "No problem" line moves to the finale. Optional taken: "Can I tell you something?", "Try Yes again", a calmer finale line ("Nice. One last thing."). Optional declined: tap the left third to go back (one more gesture to explain on a one-time screen). **NIGI-5 (rendered review): FIX**, 3 required, applied by chief and verified on re-shot screenshots (not re-reviewed, as NIGI-5 allowed): the character sheet is on Morning cream with poses 1.5× larger, and the prompts name the three tan rice marks ("realistic rice grain texture" stays banned); the helper, "Tap to continue instead" and the save error have reserved slots, so the hold button and Yes stay put (measured: within 1px); story bar segments use a border plus a white outline, so the fill reads on Night at 360px. Optional taken: framed mode on landscape phones. Build notes: white die-cut on all sparkles on Midnight; widening card gaps in shot 4's reduced-motion still; drawn Nigi above the lights-on wipe layer. Final shots: `screenshots/nigi/r2/`.

## Open for the user

See the chief's report; recorded in PROJECT-STATE.md.
