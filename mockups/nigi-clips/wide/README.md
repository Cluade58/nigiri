# Nigi intro clips, R-F (2026-11-28, main conversation)

The user asked for a full-screen intro with smoother motion and authorized Higgsfield credits.

## Wide (16:9) set: `wide/shot-1.mp4` … `shot-5.mp4`
- Made with Seedance 2.5 (Higgsfield), 16:9, 720p, high bitrate, no audio, from start/end frames in
  `mockups/nigi-refs/wide/` (rendered by `mockups/nigi-refs/render-refs-wide.cjs`) plus the character sheet.
  Prompts: `wide/shots-wide.json`. Two takes per shot; all takes are in `wide/raw/` with contact sheets.
- Chosen takes: shot 1 take 1 (take 2 zoomed in on Nigi), shot 2 take 1, shot 3 take 2 (the bulb pop
  stops the rain), shot 4 take 2 (cards sweep up and return one at a time), shot 5 take 2.
- Then upscaled to 1920x1080 and frame-interpolated to 60 fps (Higgsfield/ByteDance upscaler, preset aigc).
- Lengths: 5, 6, 5, 8, 5 s (29 s). Backgrounds: shots 1, 4, 5 Snow #F5F7FC; shots 2, 3 Ink #17243C.
- Hard cuts: shot 2 end → shot 3 start (SSIM 0.97), shot 4 end → shot 5 start (SSIM 0.99).
  Shot 1 → 2 and 3 → 4 use the code lights-out / lights-on transitions.
- Nigi centred at about 40% height; lower third left empty for captions.

## Tall (9:16) set: `tall60/shot-1.mp4` … `shot-5.mp4`
- The same take2 clips the app already uses (same content and timing: 4, 6, 5, 6, 4 s), upscaled to
  1080x1920 and interpolated to 60 fps. Nothing re-generated.

## Notes for the encode
- These are masters (1.6–4.5 MB each). `tools/clips.mjs` should re-encode for the app with a budget
  the chief sets; keep 60 fps (dropping to 24 fps would bring the choppiness back).
- Colour-check the encodes against Snow and Ink as before (the old take2 needed a small lutrgb fix).
