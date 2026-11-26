# Mascot and onboarding: design plan (ui-designer MASCOT-1, chief's settlements, 2026-11-26)

Design only. Implementation isn't authorized. The mockup is [onboarding-mascot.html](onboarding-mascot.html): the comparison sheet. Add `?screen=1|2|3&m=a|b|c` (plus `&answer=1` or `&theme=…`) to see one screen at full size.

The user's request (2026-11-26): "An Onboarding, with a ui mascot. I think this is an idea. Draw a few options."

## The mascot
**Shared style:**
- A kawaii sticker in the rank badges' style: 64×64 viewBox, a `#2B2530` line, a white die-cut, the `--rk-*` colours.
- It's never the accent, it looks the same in every theme, and it's `aria-hidden`.

**Mood:** it waves, cheers, or gets sleepy at most. It's never sad and never nags.

**Where it appears:**
- In onboarding only. It never goes on the review card.
- Empty states, Done and the app icon are possible later uses.

**The options:**
- **A. Nigi:** an akami (lean tuna) nigiri standing on feet.
  - Strength: the most personality, and it can't be mistaken for a rank.
  - Cost: two new fixed colours, `--mc-akami #D9434F` and `--mc-akami-l #F28A92`, plus new drawings.
- **B. Tama:** a tamago nigiri with a pencil, cut out as a contour sticker.
  - Strength: the pencil says "you write every card", and it needs no new colours.
  - Cost: it gets busy at 32px.
- **C. Rice Grain grows up:** the current rank badge gets arms.
  - Strength: it ties to progress.
  - Cost: gestures are limited by the plate, it's a speck at 32px, and growing it through every rank means about 30 drawings.

**Poses:** wave, cheer and sleepy, for each option.

**Undecided, the user's choice:**
- A standalone character (A or B).
- The badge that grows up (C).

## Onboarding: three screens, then the existing New deck
**Who sees it:** only a device with no decks that hasn't seen it before. Skip, or finishing, ends it for good.

**Every screen has:**
- 3 progress bars, with "Step N of 3" for screen readers.
- Skip, top right, which goes to Today's "Make your first deck" tile.
- One filled button, low on the screen.

**Screen 1, Welcome.** Mascot at 144px, waving.
- **Heading:** "Remember what you study"
- **Body:** "You write the cards. Nigiri brings each one back right before you'd forget it."
- **Button:** **Try a card**

**Screen 2, Try a card.** Mascot at 72px, beside the card and never on it.
- **Card:** "What does a plant need for photosynthesis?" with the note "Just a demo. This card isn't saved." Button: **Show answer**.
- **After Show answer:**
  - The mascot cheers and the answer appears.
  - The note becomes "It's a demo, so nothing is saved."
  - The real rating row appears, with the hint: "Tap how well you knew it. Forgot it? Tap Again. Right but slow? Hard."
  - Focus moves to Again, and the row turns off after a tap.
  - Any rating goes to screen 3.

**Screen 3, Make your first deck.** Mascot at 144px, cheering.
- **Body:** "One for each class or unit. Then you write your first card."
- **Button:** **New deck**, which opens the existing New deck screen and then Add card. The card flow (spec §1) is unchanged.

**Motion:**
- Screen 1: one arm wave.
- Screen 2: a 6px hop on Show answer.
- Screen 3: one blink.
- Nothing loops. Reduced motion shows the final poses at once.

**Small phones (height below 700px):** the mascot shrinks to 112 and 56px.

## Checks (MASCOT-1, all passed in MASCOT-3 on screenshots)
1. One filled button per screen in the lower third, or the rating row on screen 2. Nothing scrolls at 390×844 or 360×640.
2. The mascot is identical in every theme. Its edge shows on Snow and on Midnight. It never uses the accent.
3. The progress bars show the step by fill, and focus is visible.
4. The copy has no "!" and none of the words lost, behind, missed or don't.
5. New deck goes to the existing New deck screen, Skip goes to Today's first-run tile, and the review screen has no mascot.

**Not provable from screenshots:**
- keyboard focus after a live tap
- screen-reader announcements
- reduced motion

QA checks these once the screens are built.
