# Nigi intro, tall (9:16) shots 4 and 5 regenerated (2026-11-28, main conversation)

Why: D169 found tall60/shot-4 (old take2, only interpolated) still pops its cards up from behind Nigi in about
100 ms with ghost frames, and QA-23A D1 found tall60/shot-5's card stack under the captions and end question
(Nigi drifts about 92 px down during that clip, and the stack reaches 56.8% height).

## Inputs (`mockups/nigi-refs/tall-r/`)
- `s4-start.png` = tall60/shot-4 first frame (so the lights-on transition from shot 3 is unchanged).
- `s4-end.png` = tall60/shot-4 last frame (= the new shot 5's start, so the 4 → 5 hard cut is unchanged).
- `s5-end.png` = tall60/shot-5 last frame moved up 92 px, so Nigi ends at shot 4's height. Its content
  stays above 52% height.
- Seedance 2.5, omni_reference, 9:16, 720p, high bitrate, no audio, plus the character sheet. Two takes
  per shot. Job IDs are in `jobs.json`. Raw takes and contact sheets are in `raw/`.

## Chosen takes
- **shot-4 = take 1 (8 s).** The three cards fan up from behind Nigi over about 1.2 s (0.9–2.4 s) in even
  steps. The side cards then fade out and back while the middle card comes down to Nigi, who hops and
  catches it with sparkles, twice. It ends cheering under the three cards (6.4–8 s). Exactly three cards
  throughout. One still beat: 0.54–0.79 s, right after the bulb goes.
  Take 2 was rejected because a fourth card appears for about half a second (2.3–2.8 s).
- **shot-5 = take 2 (5 s).** The cards tumble down one after another into a stack beside Nigi's right
  foot. Nigi hops once and settles calm at the same height. The last second is still (4.0–4.67 s) by
  design. Take 1 was rejected because of an odd arm line at about 2.5 s and a stiffer column drop.
- Both were upscaled to 1080×1920 and frame-interpolated to 60 fps (ByteDance upscaler, preset aigc).
  Those masters are `raw/shot-4-up60.mp4` and `raw/shot-5-up60.mp4`.
- **Aligned to shot 3:** the generated Nigi came out about 5% smaller and 17 px left / 20 px higher than
  tall60/shot-3's last frame. So both clips are scaled ×1.04 (lanczos) and cropped at (3, 6) back to
  1080×1920 (libx264 CRF 12, 60 fps).
  - Tuna slice, shot-3 end: centre x 523.5, y 644–733.
  - Tuna slice, new shot-4 start: centre x 524.5, y 642–735.
  - Hard cut shot-4 end → shot-5 start: SSIM 0.984.
  - Shot-5 last frame: content at y 635–1014 (52.8% height; old clip 56.8%), and Nigi at the same height
    as in shot 4 (tuna top 652 in both).
- **Frame cadence (measured):** the 60 fps masters hold about 48 distinct frames a second (388 of 480 in
  shot 4), so about every fifth frame repeats. The wide set is the same (391 of 480). That is still twice
  the old 24 fps.

## Notes for the app
- The lengths change: tall shot 4 goes from 6 s to 8 s, and tall shot 5 from 4 s to 5 s. So the tall
  caption timing and the finale Nigi box need re-measuring.
- Colour-check against Snow before encoding, as before. Keep 60 fps.
