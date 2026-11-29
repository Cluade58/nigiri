# Nigi intro, new shot 1 "forgetting" (R-G, 2026-11-29, main conversation)

The user (2026-11-29): "At the start, Nigi waves and is happy when it talks about forgetting fashcards. That doesnt
make sense. It should be antother animation." The old shot 1 had Nigi hop and wave with a big smile under
"Have you ever felt like you forget **everything**?". The new shot 1 shows the forgetting instead.

## What happens (both sets, 5.0 s, 60 fps)
Nigi stands calm on Snow. Three blank flashcards rise from behind its head into an arc above it and hover.
Then they fade away one by one, left to right, and Nigi's face goes from a small smile to puzzled ("o" mouth on
the phone take) to a little worried. It ends still, looking up at the empty space with a flat mouth: the 'lookup'
pose, which is also how shot 2 starts on Ink. No hop, no wave, no cheer.

Beats, measured on the final files (10 fps samples of the card pixels above Nigi, plus close-up strips):

| | wide-shot-1.mp4 (1920×1080) | tall-shot-1.mp4 (1080×1920) |
|---|---|---|
| Cards appear (rising from behind the head) | 0.5 s (left and middle), 0.9 s (right) | 0.45 s (all three fade in as they rise) |
| Cards in their arc | settle by about 2.3 s | by about 0.8 s |
| Left card fades | 3.0–3.2 s | 2.9–3.0 s |
| Middle card fades | 3.7–3.9 s | 3.5–3.7 s |
| Right card fades | 4.2–4.4 s | 4.1–4.2 s |
| Empty, Nigi in the lookup pose | 4.4–5.0 s | 4.2–5.0 s |

Where the content sits: wide from 14.9% to 55.8% of the height (cards at the top, Nigi's shadow at the bottom).
Tall from 13.2% to 49.1%. Nothing goes into the caption band. On the phone the cards stay under the Pause/Skip bar.

## Alignment (no FIT needed)
Both clips are pre-aligned to the drawn composition, `mockups/nigi-refs/s1-forget/*-start.png`. Those use the
same layout as `nigi-refs/wide/s1-start.png` and the tall 1080×1920 layout in `render-refs.cjs`.
- Wide, first frame: tuna x 780–1143, y 358–435. Reference: x 780–1142, y 357–435.
- Tall, first frame: tuna x 334–750, y 656–747. Reference: x 334–750, y 657–747.
- So `tools/clips.mjs` should drop the FIT entries for shot 1 and encode these as delivered.
- How (from the upscaled masters in `raw/`):
  - wide: ×1.0135, pad 4 px left and 8 px top in the background colour, crop 1920×1080.
  - tall: the generated Nigi came out about 180 px too low, so it's ×1.022, shifted up 202 px and left 6 px,
    with the bottom 160 px filled in the background colour (flat Snow-ish, 0xF3F4F9), then cropped to 1080×1920.
  - Both: libx264 CRF 12, tune animation, 60 fps.
- The background still has the masters' faint grain and is a few levels off Snow (about 243,244,249).
  clips.mjs corrects that as it does for the other Snow shots.

## Frame cadence
300 frames in each, with about 241–243 distinct (about 48 a second), like the other 60 fps clips (upscaler interpolation).

## Inputs and takes
- Seedance 2.5, omni_reference, 720p, high bitrate, no audio, 5 s. Media used:
  - start / end frames: `nigi-refs/s1-forget/*-start.png` (calm) and `*-end.png` (lookup);
  - the character sheet (08151176-086c-4077-8a30-5ffa35ce7f37);
  - a cards-above-Nigi style reference, `*-mid.png`.
  Two takes per set. Job IDs are in `jobs.json`; raw takes and contact sheets are in `raw/`.
- **wide = take 2.** Take 1 was rejected: Nigi breaks into a big closed-eye grin at 1.5–2 s, which is the
  mismatch the user complained about.
- **tall = take 1.** Take 2 was rejected: its first frame already shows card outlines behind Nigi's head,
  so it doesn't start on the start image.
- Upscaled to 1080p at 60 fps with the ByteDance upscaler (preset aigc): `raw/wide-up60.mp4`, `raw/tall-up60.mp4`.
