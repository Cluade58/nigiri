# Nigi intro background music (R-G, 2026-11-29, main conversation)

The user asked (2026-11-29): "In addition, add haptic feedback and light music in the backround so it isnt as boring,"

## Files
- `raw/music-take1.mp3`: the generated master. ElevenLabs Music v2.5 through Higgsfield (job 2c666cda-33bb-47d7-b2bd-177bcf4d7585), instrumental, 60.03 s, 44.1 kHz stereo, 128 kbps MP3.
- `music.m4a`: the web copy. AAC-LC 96 kbps, 44.1 kHz stereo, +faststart, no metadata, 60.03 s, 720 KB. A 0.25 s fade-in at the very start (against a click); nothing else changed.
  The builder copies it into `public/` wherever the chief decides.

## Prompt (summary)
Light, gentle, warm instrumental for a cute study-app intro: soft marimba and kalimba, plucked acoustic guitar,
felt piano, a very quiet brushed shaker; about 92 BPM, major key, playful, hopeful, calm. Low steady energy for
caption reading, with no drops, build-ups, loud drums or vocals. Starts softly and ends on a soft final chord.

## Measured (ffmpeg ebur128 / silencedetect / spectrum)
- Whole track: integrated loudness -17.5 LUFS, true peak -1.4 dBFS, loudness range 6.9 LU.
- 0 to 10.5 s: a sparse, soft intro (single melodic notes and chords, no beat). Short-term loudness about -23 LUFS.
  There's one near-silent gap (under -45 dB) at 4.92 to 5.24 s, between two phrases. That lands near the end of
  shot 1 (5 s), just before lights out.
- 10.5 s: the full arrangement comes in (light beat). From 14 s to 52 s it holds steady at about -17 LUFS.
- 56 to 60 s: it tapers off to a soft ending; under -45 dB from 58.96 s to the end.
- Not listened to by the main conversation (it has no ears): these are measurements only. The user judges the sound.

## Notes for the app
- The story is about 30 to 31 s, so the track outlasts it. Whether it continues under the questionnaire, loops or
  fades out is the chief's call. It isn't a seamless loop.
- Keep it quiet under the captions: a gain of about 0.3 to 0.5 on the element is a sensible start, since the master
  is already at -17.5 LUFS.
- Licence: generated through the user's Higgsfield plan with ElevenLabs Music. Check the commercial-use terms
  before a public release, the same as the open Watermelon licence check.
