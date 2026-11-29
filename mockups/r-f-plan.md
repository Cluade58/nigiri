# R-F: Nigi's onboarding as one full-screen story (settled plan, 2026-11-28)

Settled by chief-officer from UI-23 (ui-designer, written plan; frontend-design, Impeccable, apple-hig, ui-ux-pro-max loaded). Decisions D166 (the user's words), D167 (goal and subjects leave onboarding), D168 (this plan's settlements), D169 (clips and budget) in [PROJECT-STATE.md](../PROJECT-STATE.md). **This plan wins over [nigi-onboarding-plan.md](nigi-onboarding-plan.md) wherever they differ.** Only onboarding changes: Today, Settings, New deck and every other screen stay as they are.

## 0. What the student sees

A full-screen story, about 28–30 s, that plays by itself from the first frame: five shots of Nigi (forgetting, the idea, cards coming back), big captions that fade in on their own timing, a thin progress bar, Pause and Skip intro in the top corners. At the end the last frame holds, the question "Are you ready to remember everything you learn?" appears with one button, **I want to learn**. Pressing it fills the screen with Cobalt while Nigi cheers, then Today. Nothing is asked and nothing is saved except "onboarding done" (D167).

## 1. Full screen and which clip plays

- **Box:** each shot draws in one box with the clip's own aspect ratio, **as tall as the window** (100% of the onboarding root's height, `cqh`), centred left to right. The video and the drawn scene fill the same box, so the drawing is an exact poster. The page behind is the shot colour (Snow `#F5F7FC` or Ink `#17243C`, D106). Narrower window: the sides crop. Wider window: bands in the shot colour (invisible on flat art). Top and bottom never crop. No frame, no sticker line, no phone shape, no two-column layout, at any size.
- **Edge safety:** each clip's background is colour-corrected to its named colour (§6). Where the box meets a band, the video's edge gets a 24px opacity feather (`mask-image`, static), so a residual 1–2 level drift never shows as a line.
- **Set:** **wide** (16:9) when the window's aspect ratio is ≥ 4/3, otherwise **tall** (9:16). Chosen **at the start of each shot** (and the next shot's preload follows the current aspect). A resize or rotation mid-shot re-fits the box only; the playing shot keeps its set and timing; the next shot uses the new set.
- **Expected at each size:** 390×844 tall, 8.9% cropped per side · 320×568 tall, about whole · 844×390 wide, 693px box, 75px bands · 1024×768 wide, 12.5% per side cropped · 1440×900 wide, 5% per side · 2560×1080 wide, 320px bands · 768×1024 tall, 96px bands.
- **Safe rectangles (% of the clip):** tall: story content x 14–86%, y 9–53%; y 55–96% empty background (rain may cross). Wide: story x 12.5–87.5%, y 6–60%; y 63–96% empty. Controls in the top corners.
- **Drawn fallback, wide composition** (1920×1080 viewBox, from `nigi-refs/render-refs-wide.cjs` 59–86): Nigi box 540 at x 690, y 118.8 · bulb at (986, 58.8), 235×265 · cloud translate(960, 128.8) scale .87 · the 14 rain drops · shot 2 cards (470,200,160,−14), (1290,140,150,12) · shot 4 rest (420,300,160,−16), (1340,270,160,14), (1500,520,150,−4) · shot 5 stack (1270,560,150,−3), (1275,542,150,2), (1280,524,150,6). The tall composition stays as built. `poseRectIn` works per set.

## 2. Plays straight through (timing)

- **Reading rule:** every line stays on screen at least **0.6 s + 0.4 s per word, never under 2.0 s**, counted from the moment it starts to appear (D170: the 520 ms ease-out fade is legible within about 150 ms). A group leaves with a 150 ms opacity fade; the next line fades in over 520 ms with a 6px drift (D118).
- **One clock:** while a clip plays the story clock follows the clip's `currentTime` (rate 1); while the drawing runs, the wall clock. At hard cuts (2→3, 4→5) a caption carries straight across. Before lights out/on and before the end, the shot's last frame holds only if the reading rule needs it. Lights out 800 ms lead before shot 2, lights on 600 ms before shot 4 (D122 story moments).
- **Lines (D108's, shot 5's second line replaced by the end question):** 1 "Have you ever felt like you forget **everything**?" · 2a "You study all night for the test…" · 2b "…and a week later, it's gone." · 3 "Wait. What if you didn't have to forget?" · 4a "It's called **spaced repetition**." · 4b "Each card comes back right before you'd forget it." · 5a "Short gaps at first. Longer ones once it sticks." · End: "Are you ready to remember everything you learn?"
- **Starting times (seconds into each clip; re-fit to the delivered clips' beats, keeping the rule):**

| Shot | Wide (5/6/5/8/5 s) | Tall (4/6/5/8/5 s since D171) |
|---|---|---|
| 1 | 1 @0.6 | 1 @0.3; hold to 4.1 |
| 2 | 2a @0.2, 2b @3.6 (carries into 3) | same |
| 3 | 3 @1.2 | 3 @1.4; hold to 5.2 |
| 4 | 4a @1.65 (after the cards leave the caption band), 4b @3.85 (the second card's return; built) | 4a @0.8 (cards start fanning up), 4b @3.0 (first catch) (regenerated 8 s shot, D171) |
| 5 | 5a @0.2; end @4.55 | 5a @0.2; end @4.55 (Nigi still, no hold) |

- **Beats to check on the delivered clips:** 2b at the slump, 3 at the sniff/perk-up, 4b at the first card's return. Wide shot 4's cards pass through the caption band (y 80–90%) at about 0.9–1.6 s: 4a must not be on screen over them.
- The end heading appears at about 30.6 s (wide) or 29.75 s (tall, since D171); the button 0.4 s later. Built shot 3 line @1.9 in both sets (B16, at the perk-up).

## 3. Controls during the story

- **Skip intro:** top right, always visible during the story, **first focus** (focused on load, first in Tab order; D98 kept). Goes to Today, saves nothing but the onboarded flag. **Esc** = Skip everywhere, the end included (250 ms fade, no fill).
- **Pause / Play:** top left, second in Tab order. A pill with an icon and the word ("Pause" ↔ "Play"; `aria-pressed` not used, the name changes). Freezes the clip, the drawn scene (`animation-play-state`), the caption clock and the bar. **Space** toggles it only when focus is not on a control. A hidden tab pauses the story and it resumes on return, unless the student paused it.
- Both pills: 48px tall, white sticker style, 17px/600, fixed sticker focus ring; at env(safe-area-inset-top)+28px, sides max(16px, safe side + 8px).
- **Progress bar:** one continuous bar (no segments), env(safe-top)+12px, 6px tall, same sticker style; `aria-hidden`.
- **Removed:** Next, a tap on the scene (it now does nothing), Back, the stepper dots, TopBar.

## 4. Captions

- Bricolage Grotesque 800, line-height 1.12, Ink on Snow and Snow on Ink, bold words in Cobalt on Snow (story lines only). One size for every line: tall `clamp(24px, min(7cqw, 4cqh), 40px)`, wide `clamp(22px, 4.4cqh, 48px)`. Top edge at 55% (tall) or 63% (wide) of the window height, centred, `text-wrap: balance`, max width `min(100% − 48px, 20em)` tall, `30em` wide; bottom clearance max(16px, safe-bottom + 12px). Space for a group is reserved before it appears.
- Captions are real text, `aria-hidden` visually; a hidden h1 "Nigi's intro"; one polite, atomic status region holds only the newest line (the first prefixed "Nigi says: "). The video and the drawing are `aria-hidden`.

## 5. The end

- At the end time: line 5a, the bar, Pause and Skip fade out (150 ms); the clip holds its last frame (calm Nigi, the stacked cards). The heading **"Are you ready to remember everything you learn?"** fades in where the captions were (D118 motion) as the real h1, Ink, no Cobalt word. 400 ms later the button **I want to learn** fades in with an 8px rise (300 ms), 32px under the heading (tall: full width up to 22rem; wide: min-width 16rem), the theme's primary button (Cobalt), theme focus ring, `aria-describedby` the heading. **Focus moves to it** as it appears.
- **Press:** the button turns off at once (double-tap guard); `markOnboarded()`; everything behind the fill is inert; the Cobalt fill rises (600 ms); the drawn Nigi sits exactly over the clip's Nigi, above the fill, and cheers from 600 ms (700 ms); then the 250 ms fade into Today with focus on Today's h1. **No database write** (D167).
- **Reduced motion:** heading and button crossfade in together (150 ms); after the press D109's still: 150 ms crossfade to the filled page with Nigi's cheer pose, held 800 ms, then Today.

## 6. Clips (D169)

- **Sources:** wide `mockups/nigi-clips/wide/shot-{N}.mp4` (1920×1080, 60 fps); tall `mockups/nigi-clips/tall60/shot-{N}.mp4` (1080×1920, 60 fps). **Outputs:** `public/nigi/wide/shot-N.mp4` and `public/nigi/tall/shot-N.mp4`; the old `public/nigi/shot-N.mp4` go.
- **Encode:** H.264 High, `-preset slow -tune animation`, native size, **60 fps kept**, no audio, `+faststart`, BT.709 tags. **Budget: 150 KB per second of clip** (a 5 s shot ≤ 750 KB, the 8 s shot ≤ 1,200 KB; at most about 4.4 MB a set, and a device downloads only the set it plays). CRF starts at 23 and rises by 1 until it fits, **never above 28** (quality floor): a shot still over budget at 28 is kept and the script warns. Measured by chief on the masters: CRF 26 gives 627–745 KB with SSIM ≥ 0.9978 and no visible banding on the rain shot.
- **Colour:** per shot, sample the background (corners of the first, middle and last frames) and correct to its named colour; after encoding every sampled background is **within 2 levels per channel** of Snow (245,247,252) or Ink (23,36,60). Chief's samples of the masters (BT.709 decode): wide 1 245,247,249; wide 2 19,36,57; wide 4 242,244,245; tall 1 243,245,247; tall 2 18–20,34,58; tall 5 245–246,247–249,247–248.
- Per-shot failure isolation (a failed or over-floor encode never stops the other shots; rename inside the per-shot try with a copy fallback), stamp per set, skips cleanly without ffmpeg or a source, never fails `npm run build`. **mp4 stays out of the precache.**
- **Playback:** rate 1. The next shot preloads when the current one starts. At a shot's last frame the next clip starts playing under it and they swap on the next clip's first presented frame (`requestVideoFrameCallback`, `playing` as the fallback); end frame = start frame, so the decode gap never shows. A shot whose clip can't play through when its turn comes runs the drawn scene with the same captions (no spinner). Offline, Save-Data, `prefers-reduced-data`, `?clips=0`: the whole story is drawn.

## 7. Code motion (transform and opacity only, 60 fps)

- **Shot 4 drawn card arcs** (replaces `.ob-fly`'s four stops, which stop the card at 45% and 78% because CSS eases each keyframe interval): three nested `<g>` layers per card. X: one move launch → rest, `cubic-bezier(.37,0,.63,.8)` (R22: ends still moving into the catch). Y: launch → top of arc at 45% with `(.33,1,.68,1)`, then down to rest with `(.45,0,.55,1)`. Inner: scale .3 → 1 and opacity in over the first 20% (`--nigi-out`); rotate from r−18° to r over the flight. Each arc higher than the last, inside the safe rectangle. Tall (since D171, R22b): launches in the clip's order, middle 1.2 s, left 1.6, right 2.0, landing on the clip's hops at 3.07, 4.65 and 5.65 s; wide: start 0.9/1.3/1.7 s, lengths 2.0/3.2/4.8 s (re-fit to the delivered clips' beats).
- **Shot 5 stack:** move and rotate together from each card's shot-4 rest (no angle snap at the cut), 1000 ms, stagger 120 ms, `cubic-bezier(.45,0,.2,1)`.
- **Fill:** `translateY(100%) → 0`, 600 ms, `cubic-bezier(.32,.72,0,1)`; `will-change: transform` only while it runs.
- **Lights out / on:** a solid disk scaled with `transform` behind the drawn Nigi (no `clip-path`): 600 ms `--nigi-inout`, diameter twice the distance to the farthest corner. Out: scale 1 → 0 on Nigi's body (50%, 41% tall; 50%, 42% wide), then a 150 ms crossfade to shot 2's first frame. On: 0 → 1 from the bulb (65%, 24% tall; 57.5%, 17.7% wide).
- Captions as D118; they leave by opacity only. Nothing loops; the rain stays bounded.

## 8. Reduced motion

No video, no keyframes. Each shot is its end-pose still with all its lines together, held for the reading rule over all its words **+ 1.0 s** (about 4.8, 6.8, 4.8, 6.8, 5.2 s), changed with 150 ms crossfades (lights included); then the end (§5). Pause and Skip work the same.

## 9. Removed from onboarding

Goal and Subjects steps, the hold button and the question card, Anchor, the intro → Goal hand-off (FLIP and crossfade), Next / settle-now / frame tap, Back, stepper dots, TopBar, the framed and two-column CSS, `LAST_CAPTION_MIN_MS`, the 24 fps single clip set, and `saveOnboarding` if nothing else uses it. Kept: `?onboarding=1` (now saves nothing), `?clips=0`, FinaleFill (minus Nigi's travel), inert during the fill. Dev hooks: `?t=<s>` (start at a story time), `?end=1`, `?set=tall|wide`. Backup, restore and the settings schema keep `dailyGoalXp` and `subjects` exactly as now.

## Acceptance checks

1. **Full screen:** at 390×844, 320×568, 844×390, 1024×768, 1440×900 and 2560×1080 the story fills the window in the shot colour with no frame, line or phone shape; wide set at ≥ 4/3, tall below; Nigi and the story inside the safe rectangle; captions never over Nigi; at a band edge the video and band differ by ≤ 2 levels per channel.
2. **Plays through by itself:** from load, with no input, every line appears and meets the reading rule, the shots and both lights transitions run, and the end heading and **I want to learn** appear; no OK/Next/tap/hold anywhere; Skip intro visible and working through the whole story; Esc = Skip; Pause freezes clip, drawing, captions and bar, Play resumes from the same point.
3. **The end:** the button gets focus as it appears; one press turns it off, fills Cobalt with Nigi's cheer, and lands on Today with focus on its h1; the settings record is unchanged (no goal, no subjects written), the onboarded flag is set; nothing behind the fill is reachable.
4. **Smooth:** the app's clips are 60 fps (ffprobe) at rate 1; dropped video frames ≤ 1% per shot in Chrome (`getVideoPlaybackQuality`); onboarding CSS animates only transform and opacity; over drawn shots 4–5, lights and the fill, ≥ 95% of frames ≤ 20 ms and none over 50 ms (rAF deltas, no throttling; 4× CPU slowdown reported for information); drawn cards never stop mid-air; no frozen run of 3+ frames during motion in the app's clips except those already in the masters (reported).
5. **Accessible and safe:** Skip intro is first focus; captions are real text in one polite live region; reduced motion shows stills that move on at the reading pace + 1 s, with Pause and Skip; keyboard reaches everything; a missing clip (one removed), `?clips=0` and offline run the drawn scene with the same captions and no spinner; the whole-app render gate shows **only `onboarding-*` changed** (224 pairs vs `screenshots/rf/before/`); in all four stored themes onboarding stays Ink + Cobalt + Snow (D106) and Today after it shows in the stored theme.

**Not in this revision:** any change to Today, Settings or New deck; goal or subject pickers; sound; new packages; Higgsfield calls (the main conversation makes clips); commits or publishing.
