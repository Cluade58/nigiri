# R-G: the questionnaire comes back, shot 1 forgets, music and haptics (settled plan, 2026-11-29)

Settled by chief-officer (frontend-design loaded, Impeccable used for the brief review; no PRODUCT.md, so the incumbent R-F code is the design authority). Decisions D175 (the user's words), D176 (the user's addition), D177 (questionnaire), D178 (shot 1), D179 (music and haptics) in [PROJECT-STATE.md](../PROJECT-STATE.md). **This plan wins over [r-f-plan.md](r-f-plan.md) where they differ; everything else in r-f-plan stays.** Untouched: story shots 2–5, their captions and timing, the end question, the button text "I want to learn", Today, Settings, New deck, every other screen.

## 0. What the student sees

The story plays exactly as in R-F, except shot 1: Nigi stands calm, three blank cards float up above its head, Nigi looks up at them, they fade one by one, and Nigi is left looking up at the empty space (then lights out, rain). At the end, **I want to learn** no longer goes to Today: Nigi steps out of the last frame into the questions. **Step 1, Goal:** "Pick a daily goal" with four options (50/100/200/300 XP a day), Nigi reacting to each pick. **Step 2, Subjects:** "What are you studying?" with the twelve chips and "Something else". **Start learning** saves both in one write; the page fills with Cobalt while Nigi cheers; then Today. Light music plays underneath from the first tap; Android phones give a light tick on each pick.

## 1. Flow and state (D177)

| From | Action | Goes to | Saves |
|---|---|---|---|
| Story, any time | **Skip intro** or **Esc** | Goal (story fades 150 ms, Nigi fades in at its spot and lands) | nothing, no flag |
| Story end | **I want to learn** | Goal (Nigi travels, §3) | nothing, no flag |
| Goal | **Continue** | Subjects | nothing |
| Subjects | **Back** | Goal, picks and typed subjects kept | nothing |
| Goal or Subjects | **Skip** | Today (250 ms fade) | **only the onboarded flag** |
| Subjects | **Start learning** | fill and cheer, then Today | **one write: `dailyGoalXp` + `subjects`** (restored `saveOnboarding`, D91), then the flag |

- **The flag** is set exactly as before R-F: after the one write succeeds, or on Skip from a step. "I want to learn" and Skip intro no longer set it. Closing the app mid-questionnaire shows onboarding again next time (from the story; Skip intro is first focus).
- **Save failure:** "Not saved. Try again." (`role="alert"`) under the button; the button turns on again and takes focus; Back and Skip are inert only while the save runs (CR-13 m5); nothing is written, no flag.
- **Goal** has no Back (its slot stays empty, so the bar never shifts). **Esc on the steps does nothing** (it would throw away picks; Skip is on screen).
- Goal starts on **100** (as before). Subjects may be left empty; Start learning then saves the goal and `[]`.
- Nothing else in the database changes. `?onboarding=1` replays it on any device; there, Start learning rewrites only the goal and subjects (D125(3), restored), both editable in Settings.

## 2. Layout: full screen, no frame (D177)

The page is the Snow page (Ink + Cobalt + Snow tokens, `data-theme="snow"`, D106) edge to edge at every size. No phone frame, no border, no card around the content, not D122's two-column layout. The questions read as the story's next scene: the heading uses the caption face (Bricolage Grotesque 800, Ink, no Cobalt word), the controls use the story's white sticker style.

```
Phone (default)                         Laptop (min-width 56em and min-height 34em)
[Back]       ● ━        [♪][Skip]       [Back]              ● ━                  [♪ Music][Skip]
  (Nigi 96) ┌ bubble ───────────┐
            │ First, a daily goal│                  (Nigi 20cqh) ┌ bubble ─────────┐
            └────────────────────┘                               └─────────────────┘
      Pick a daily goal                                     Pick a daily goal
  A goal you'll hit most days...                    A goal you'll hit most days beats...
        100 XP a day   (readout)              ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐
  ┌ ○ 50 XP a day ──────────────┐             │ ○ 50 │ │ ● 100│ │ ○ 200│ │ ○ 300│
  │   About 5 cards, 2 minutes  │             │XP/day│ │      │ │      │ │      │
  ├ ● 100 XP a day ─────────────┤             │eg    │ │eg    │ │eg    │ │eg    │
  ...                                         └──────┘ └──────┘ └──────┘ └──────┘
  Reviewing a card earns 10 XP...            Reviewing a card earns 10 XP. Writing one earns 15.
 ═══════════ [ Continue ] ═══════════                     [  Continue  ]
```

- **Top bar:** at the story's pill positions (env(safe-area-inset-top) + 28px; sides max(16px, safe side + 8px)), 48px sticker pills: **Back** (Subjects only) left; the Pop Stepper dots (D110) centred, `aria-hidden`, with sr-only "Step N of 2"; **Music** (§5, when ready) then **Skip** right. Under 360px wide: Music icon-only (name stays "Music") and 24px dot cells; nothing may overlap at 320.
- **Phone / portrait tablet / short landscape:** one column `min(100% − 48px, 36rem)` centred on the full-bleed page. Nigi 96px (64px under 700px tall) with its bubble beside it, the pair centred; heading `clamp(28px, 7.5vw, 36px)` and body centred; goal rows full column width, text left inside each row; readout (the ticking number, D110) only at heights ≥ 700px; Continue / Start learning sticky at the bottom as before (not sticky while the "Something else" field has focus, D122). 844×390 uses this layout and scrolls.
- **Laptop (min-width 56em and min-height 34em):** one centred composition, vertically centred under the top bar when it fits (otherwise top-aligned, scrolls). Nigi `clamp(120px, 20cqh, 200px)` with the bubble to its right, the pair centred; heading `clamp(36px, 5cqh, 56px)`; body max 40ch. Goal: **four tiles in one row** (each ≥ 10rem, max row width 52rem): radio mark top left, the number in Bricolage 800 at `clamp(40px, 6cqh, 64px)`, "XP a day" 17px/600, the cards-and-minutes line 15px Ink-2; white sticker fill, 1.5px Ink line, radius 20px; the checked tile takes the highlight fill (`--hl-done`) and the filled radio mark (never colour alone); no readout. Subjects: chips wrap centred (max 52rem), the "Something else" row max 28rem centred, label left above the field. The button is static, centred, 40px under the content, min-width 16rem.
- **Highlight:** the picked-option highlight slides (transform only, 220 ms) in both layouts (x and y; its size is set, not animated).
- Copy is a6bec33's, unchanged: GOAL_FIRST, GOAL_LINES, SUBJECTS_FIRST, the subject lines, MANY_LINE, OTHER_LINES, the helpers, "Pick a daily goal", "What are you studying?", the body lines and the XP note. New: **Start learning** (the last button), **Not saved. Try again.**, **Music**.

## 3. Motion (D177)

- **I want to learn → Goal (one orchestrated moment):** the button turns off at once. On that frame the anchor's Nigi (calm) is drawn opaque exactly over the end frame's Nigi (the same measured spot the R-F finale uses: `endNigi` under a clip, `nigi` when drawn) and the clip's and poster's own Nigi are hidden, so there is never a second Nigi or a jump. The story layer (inert) fades out over 150 ms from 60 ms (gone at 210 ms); Nigi waits 90 ms, crouches 60 ms and travels 300 ms (FLIP with `element.animate`, transform only, `--nigi-out`) into its anchor, then lands (the a6bec33 Anchor arrival). The top bar and the step content enter from 210 ms (12px slide, 240 ms, ending as Nigi lands): a fade-through, never two text layouts at once (D180). Focus goes to Goal's h1 on the press.
- **Skip intro / Esc → Goal:** no travel; the story fades out (150 ms), Nigi fades in at the anchor (240 ms) and lands.
- **Between steps:** content slides 12px (from the right forward, from the left on Back), Nigi and the top bar stay; a pose change comes with a nod-hop (D122). Picks: GOAL_LINES + nod-hop; chips burst (480 ms).
- **Start learning (saved):** the fill rises (600 ms, `cubic-bezier(.32,.72,0,1)`); Nigi, above the fill, travels from its anchor to the centre at `clamp(160px, 28vmin, 280px)` (300 ms from 300 ms) and cheers from 600 ms (700 ms); then the 250 ms fade into Today, focus on Today's h1. Everything behind the fill is inert.
- **Reduced motion:** no travel, slides, hops, bursts or ticking: 150 ms crossfades everywhere; after the save, D109's still (150 ms crossfade to the filled page with Nigi's cheer at the centre, held 800 ms), then Today.
- Transform and opacity only, as in R-F.

## 4. Shot 1 "forget" (D178)

- **Drawn (Scene.tsx, both sets):** Nigi calm the whole shot until it looks up; three blank cards (`#ng-card-plain`) rise into place above its head, staggered, scale/opacity in; Nigi turns to `lookup` as they settle; they fade out one by one (opacity, a small upward drift); Nigi ends in `lookup` at the empty space. No wave, no hop of joy, no sparkles. Cards stay inside the safe rectangle and at least 24px clear of the pill row at 320×568 and 844×390. Lights out (shot 2's lead) starts from the `lookup` end pose (LightsArt and the poster too). Provisional beats until the masters arrive; then re-fit to the README's measured beats (BEATS gains `cardsUp`, `lookUp`, `fades`; `hop`/`wave` go).
- **Reduced motion still:** `lookup`, no cards.
- **Clips:** `tools/clips.mjs` shot 1 sources become `mockups/nigi-clips/s1-forget/wide-shot-1.mp4` and `tall-shot-1.mp4`; the `FIT` entries and their code go (the masters are pre-aligned); same encode, colour and budget rules (D169). The masters arrived before the build (2026-11-29), so the old wave clips were replaced; a missing source keeps the existing clip, as before R-G (D180: the interim "remove until READY" gate was deleted because a fresh checkout would have deleted committed clips). `CLIP_S[*][0]` and `LINE_AT[*][0]` follow the README (line 0 on screen while the cards fade, reading rule kept). Verify on the clips: Nigi on the drawn spot (no jump at the lights-out crossfade), end pose = lookup.

## 5. Music (D179)

- **File:** `public/nigi/music.m4a` (about 60 s, from the main conversation; not in the precache). Fetched only while onboarding shows, 1 s after the story's first frame (at once when entering a step via `?ob=`), low priority. Never fetched with Save-Data, `prefers-reduced-data`, offline, `?music=0` or a stored "off" (then only when Music is pressed). A missing file, fetch or decode failure means no music and no Music control, silently. The story never waits for it.
- **Engine:** Web Audio (`AudioContext`, `GainNode`, `AudioBufferSourceNode`, `decodeAudioData`), no package. iPhone ignores a media element's `volume`, so only a gain node gives a low level and fades there; iOS plays Web Audio as "ambient" (it mixes with the student's own music and stays silent with the silent switch on), which suits background music. Where `navigator.audioSession` exists, set its type to `'ambient'`; never `'playback'`.
- **Start:** if the context runs without a gesture, the music starts with the story. Otherwise at the first tap or click inside onboarding: a tap anywhere on the story, Pause/Play, Skip intro, I want to learn, Continue, Back, a goal, a chip, Add, or Music. Never on bare keys (Tab, Space, arrows), so keyboard and screen-reader navigation never starts it unasked, and never on a step's Skip (it leaves). `resume()` is called synchronously inside the `pointerup`/`click` handler (touch activation comes on pointerup, not pointerdown).
- **Level and fades:** one constant gain, from the README's loudness to about −24 LUFS (0.3 if not given), max 0.5. Gain ramps: in 2.0 s; story Pause 200 ms out then suspend, Play resume + 400 ms in; Music off 300 ms out then suspend; Music on 1.0 s in; hidden tab suspends, return resumes if still on. Leaving: step Skip ramps out over 250 ms; Start learning over the fill and cheer (1.3 s; reduced 950 ms); then the context closes. A track that ends restarts from 0 with the 2 s fade-in while onboarding still shows. One `apply()` decides: audible = on and started and not paused and visible and not leaving.
- **Control:** a **Music** sticker pill with a note icon (sound waves when on, a slash when off), `aria-pressed` = on. **Always in the top-right corner (D180, from UI-CRIT-24A):** story `[Pause] … [Skip intro][Music]`, end screen `[Music]` alone in the same box (it stays while Pause and Skip intro fade, because music still plays there, WCAG 1.4.2), steps `[Back] … dots … [Skip][Music]`; same box in every state and no dip at the hand-off. Tab order: story Skip intro (first focus), Pause, Music; steps Back, Skip, Music. Shown (150 ms fade) only once the music is decoded; it never moves Pause or Skip. Pressed means "music on": not pressed before the first gesture, pressed once it plays.
- **Remembered:** `localStorage` `nigiri-music` = `on` | `off` on this device (like the theme): never exported, Restore leaves it alone. A stored "off" never starts it.
- **For tests:** the onboarding root carries `data-music="none|loading|ready|playing|paused|off"`.

## 6. Haptics (D179)

`haptic(pattern)`: `navigator.vibrate?.(pattern)` in a try/catch, only when `navigator.userActivation?.hasBeenActive` isn't false; a no-op where unsupported (iPhone, laptops). Fires on: **I want to learn** 15 ms; a goal pick 8 ms; a chip on or off 8 ms; Add that adds 8 ms; **Start learning** saved, as the fill starts, `[12, 80, 20]`. Nothing during the story's playback, on Pause, Music, Back, Skip, Continue or an error. The same with reduced motion; independent of Music. No iOS switch-input workaround (undocumented, untestable here, adds a hidden control).

## 7. Dev and test hooks

Kept: `?onboarding=1`, `?clips=0`, `?t=`, `?end=1`, `?set=`. New, in all builds like the others: `?ob=goal|subjects` (start on that step), `?music=0`.

## Acceptance checks (R-G)

1. **Questionnaire flow:** from the end, I want to learn → Goal with one Nigi (no double, no jump) and focus on its h1 → Subjects → Start learning → fill and cheer → Today with focus on its h1; the settings record changes only in `dailyGoalXp` and `subjects` (one write), the flag is set, every other store is byte-identical; Skip intro / Esc → Goal saving nothing; a step's Skip → Today with only the flag; a failed save says "Not saved. Try again." and writes nothing; nothing behind the fill is reachable.
2. **Full screen:** at 390×844, 320×568, 844×390, 1024×768 and 1440×900 the steps fill the window on Snow with no frame, no two columns, no overlap in the top bar, all controls ≥ 44px, keyboard focus visible; the laptop layout shows the four goal tiles in one row.
3. **Shot 1:** drawn (and with the new clips once delivered): calm → cards rise → look up → fade one by one → lookup; no wave or hop; line 0 meets the reading rule; reduced still = lookup; lights out from lookup; shots 2–5, their lines and the end unchanged (times shift only by shot 1's new length).
4. **Music and haptics:** no sound before a gesture unless the browser allows it; starts on the first tap/click, never on Tab; Pause, Music off/on (remembered), hidden tab, Skip and the fill fade it; missing file, `?music=0`, offline and Save-Data give no control and an unchanged story; `navigator.vibrate` is called only at §6's moments.
5. **Safe:** typecheck, lint, unit, build, e2e pass; the whole-app render gate shows only `onboarding-*` changed; transform/opacity only; no new packages; mp4 and m4a stay out of the precache.

**Not in this revision:** haptics or sound anywhere outside onboarding; a "No goal" option; changes to shots 2–5; new packages; commits or publishing; Higgsfield calls (the main conversation makes the clips and the music).
