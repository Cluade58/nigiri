// Nigi's intro as one story that plays by itself (D166-D169, mockups/r-f-plan.md): the five shots, their lines,
// when each line shows and leaves, and the two drawn compositions. Pure data and arithmetic, no React, so the
// timing is unit-tested (tests/nigi-moments.test.ts).
//
// Times are milliseconds on one story clock that starts at 0 on shot 1's first frame. A shot's clip starts after
// its lead (lights out, 800 ms, before shot 2; lights on, 600 ms, before shot 4). Each line's time is written in
// seconds into its shot's clip (LINE_AT), re-fit to the delivered clips' beats, and then pushed later only if
// the reading rule needs it.

export type SetName = 'wide' | 'tall';
export type Bg = 'snow' | 'ink';
export type LeadKind = 'out' | 'on' | null;

export const SHOT_COUNT = 5;
/** D106: shots 1, 4 and 5 on Snow, shots 2 and 3 on Ink. */
export const SHOT_BG: readonly Bg[] = ['snow', 'ink', 'ink', 'snow', 'snow'];
/** D122's story moments: lights out before shot 2, lights on before shot 4. */
export const LEAD_MS: readonly number[] = [0, 800, 0, 600, 0];
export const LEAD_KIND: readonly LeadKind[] = [null, 'out', null, 'on', null];
/**
 * The delivered clips' lengths in seconds (mockups/nigi-clips/wide/README.md; tall shots 4 and 5 regenerated,
 * mockups/nigi-clips/tall-r/README.md, D171; shot 1 "forget" in both sets, mockups/nigi-clips/s1-forget/README.md, D178).
 */
export const CLIP_S: Record<SetName, readonly number[]> = { wide: [5, 6, 5, 8, 5], tall: [5, 6, 5, 8, 5] };

/**
 * D108's lines; shot 5's second line became the end question. **x** is drawn in Cobalt on Snow. A newline splits a
 * line into sentence blocks, stacked like a group's lines and shown together (5a, D173); it is read as one line.
 */
export const LINES: readonly { shot: number; group: number; text: string }[] = [
  { shot: 0, group: 0, text: 'Have you ever felt like you forget **everything**?' },
  { shot: 1, group: 1, text: 'You study all night for the test…' },
  { shot: 1, group: 1, text: "…and a week later, it's gone." },
  { shot: 2, group: 2, text: "Wait. What if you didn't have to forget?" },
  { shot: 3, group: 3, text: "It's called **spaced repetition**." },
  { shot: 3, group: 3, text: "Each card comes back right before you'd forget it." },
  { shot: 4, group: 4, text: 'Short gaps at first.\nLonger ones once it sticks.' },
];
/** The lines shown together (a shot's lines), in order. */
export const GROUPS: readonly (readonly number[])[] = [[0], [1, 2], [3], [4, 5], [6]];
export const END_LINE = 'Are you ready to remember everything you learn?';
export const END_BUTTON = 'I want to learn';

/**
 * Seconds into each line's clip, fitted to the delivered clips (frames checked with ffmpeg):
 * 1 as the cards rise (D178: wide 0.5 s, tall 0.45 s), so it stays on screen while they fade one by one (wide
 * 3.0-4.4 s, tall 2.9-4.2 s) and leaves as the last one goes (wide 4.4 s, tall 4.3 s), inside the 5 s clip; 2b at the slump (wide 3.7-4.1 s, tall 4.0-4.4 s); 3 at the sniff and perk-up (tall
 * 2.0-2.2 s, wide 2.1 s); wide 4a once the cards have left the caption band (y >= 63% from 0.77 to 1.65 s);
 * wide 4b straight after 4a's reading time, as the second card returns (4.2 s; the first returns at 3.0 s, before
 * 4a has had its time).
 * Tall shots 4 and 5 (regenerated, D171): nothing in shot 4 goes below y 966 (50.3%; the caption band starts at
 * 55%), so 4a comes at 0.8 s, after the still beat (0.54-0.79 s) as the cards start to fan up (0.9 s); 4b at 3.0 s, as the
 * middle card comes back down to Nigi for the first catch (hop top 3.2-3.3 s); 5a at 0.2 s after the hard cut,
 * so the question comes at 4.55 s, once Nigi has settled (still from 4.0 s) and before the clip ends (no hold).
 */
export const LINE_AT: Record<SetName, readonly number[]> = {
  wide: [0.6, 0.2, 3.6, 1.9, 1.65, 3.85, 0.2],
  tall: [0.5, 0.2, 4.0, 1.9, 0.8, 3.0, 0.2],
};

/** A line as it is read: no bold marks, its sentence blocks joined by a space. */
export const plain = (text: string) => text.replace(/\*\*/g, '').replace(/\n/g, ' ');
export const wordCount = (text: string) => plain(text).trim().split(/\s+/).filter(Boolean).length;
/** The reading rule (D168): every line stays fully shown at least 0.6 s + 0.4 s a word, never under 2.0 s. */
export const readMs = (text: string) => Math.max(2000, 600 + 400 * wordCount(text));
/** A group leaves with a 150 ms fade; the next line comes after it. Reduced motion's crossfades too. */
export const FADE_MS = 150;
/** D118: a line fades in over 520 ms with a 6px drift. */
export const CAPTION_IN_MS = 520;
/** The end: the button comes 400 ms after the heading. */
export const BUTTON_AFTER_MS = 400;
/** Reduced motion: each still holds the reading rule over all its words, plus this. */
export const STILL_EXTRA_MS = 1000;
/** A lead's first 150 ms: the layer fades in over the outgoing shot, which stays drawn under it. */
export const LEAD_IN_MS = 150;

export interface ShotTimes {
  set: SetName;
  /** When the shot (its lead first) starts. */
  start: number;
  clipStart: number;
  clipEnd: number;
  /** When the next shot starts; for shot 5, when the end question shows. */
  end: number;
}
export interface LineTimes {
  show: number;
  /** When its reading time is over. */
  readEnd: number;
}
export interface Story {
  still: boolean;
  shots: ShotTimes[];
  lines: LineTimes[];
  /** When each group starts its 150 ms fade-out. */
  leave: number[];
  /** When the heading shows; the button 400 ms later. */
  endAt: number;
}

/**
 * The story for the sets each shot plays in (chosen at each shot's start, D168). A line shows at its time,
 * or after the line before it in its group has had its reading time, or 150 ms after the group before it
 * left, whichever is latest; a group leaves when its last line's reading time is over. At a hard cut (2 to
 * 3, 4 to 5) the shot ends with its clip and its lines carry across; before lights out, lights on and the
 * end, the last frame holds only if the reading rule needs it.
 */
export function buildStory(sets: readonly SetName[]): Story {
  const shots: ShotTimes[] = [];
  const lines: LineTimes[] = [];
  const leave: number[] = [];
  let start = 0;
  let last = { group: -1, readEnd: 0 };
  for (let i = 0; i < SHOT_COUNT; i++) {
    const set = sets[i] ?? sets[sets.length - 1] ?? 'tall';
    const clipStart = start + LEAD_MS[i];
    const clipEnd = clipStart + CLIP_S[set][i] * 1000;
    LINES.forEach((l, k) => {
      if (l.shot !== i) return;
      const due = clipStart + LINE_AT[set][k] * 1000;
      const show = l.group === last.group ? Math.max(due, last.readEnd) : Math.max(due, last.group < 0 ? 0 : leave[last.group] + FADE_MS);
      const readEnd = show + readMs(l.text);
      lines[k] = { show, readEnd };
      leave[l.group] = readEnd;
      last = { group: l.group, readEnd };
    });
    let end: number;
    if (i === SHOT_COUNT - 1) end = leave[last.group] + FADE_MS;
    else if (LEAD_MS[i + 1] > 0) end = Math.max(clipEnd, leave[last.group]);
    else end = clipEnd;
    shots.push({ set, start, clipStart, clipEnd, end });
    start = end;
  }
  return { still: false, shots, lines, leave, endAt: shots[SHOT_COUNT - 1].end };
}

/** Reduced motion (r-f-plan §8): each shot is a still with all its lines together, held its reading time + 1 s. */
export function buildStillStory(sets: readonly SetName[]): Story {
  const shots: ShotTimes[] = [];
  const lines: LineTimes[] = [];
  const leave: number[] = [];
  let start = 0;
  for (let i = 0; i < SHOT_COUNT; i++) {
    const set = sets[i] ?? sets[sets.length - 1] ?? 'tall';
    const own = LINES.map((l, k) => ({ l, k })).filter(({ l }) => l.shot === i);
    const words = own.reduce((n, { l }) => n + wordCount(l.text), 0);
    const end = start + Math.max(2000, 600 + 400 * words) + STILL_EXTRA_MS;
    for (const { l, k } of own) {
      lines[k] = { show: start, readEnd: end };
      leave[l.group] = end;
    }
    shots.push({ set, start, clipStart: start, clipEnd: start, end });
    start = end;
  }
  return { still: true, shots, lines, leave, endAt: start };
}

export type Phase = 'lead' | 'clip' | 'hold';

/** Where the story is at time `t`: what to draw and which lines to show. */
export interface Snapshot {
  shot: number;
  phase: Phase;
  /** A lead's first 150 ms: the outgoing shot stays drawn under the fading-in lights layer. */
  leadIn: boolean;
  /** The lights layer is up (a lead, and lights on's 150 ms crossfade into shot 4's first frame). */
  lights: boolean;
  /** How many lines have shown (they show in order). */
  shown: number;
  /** Groups drawn now: a shown group until 150 ms after it starts leaving. */
  groups: number[];
  /** Those of them fading out. */
  leaving: number[];
  ended: boolean;
  button: boolean;
}

export function shotAt(story: Story, t: number): number {
  let shot = 0;
  for (let i = 1; i < SHOT_COUNT; i++) if (t >= story.shots[i].start) shot = i;
  return shot;
}

export function snapshot(story: Story, t: number): Snapshot {
  const shot = shotAt(story, t);
  const s = story.shots[shot];
  const kind = story.still ? null : LEAD_KIND[shot];
  const phase: Phase = t < s.clipStart ? 'lead' : t < s.clipEnd ? 'clip' : 'hold';
  const shown = story.lines.filter((l) => l.show <= t).length;
  const groups: number[] = [];
  const leaving: number[] = [];
  GROUPS.forEach((g, gi) => {
    if (story.lines[g[0]].show > t || t >= story.leave[gi] + FADE_MS) return;
    groups.push(gi);
    if (t >= story.leave[gi]) leaving.push(gi);
  });
  const ended = t >= story.endAt;
  return {
    shot,
    phase,
    leadIn: kind !== null && t - s.start < LEAD_IN_MS,
    lights: kind !== null && t < s.clipStart + (kind === 'on' ? FADE_MS : 0),
    shown,
    groups,
    leaving,
    ended,
    button: t >= story.endAt + (story.still ? 0 : BUTTON_AFTER_MS),
  };
}

export const snapshotKey = (s: Snapshot) => `${s.shot}|${s.phase}|${s.leadIn}|${s.lights}|${s.shown}|${s.groups.join(',')}|${s.leaving.join(',')}|${s.ended}|${s.button}`;

/** D168: the wide set when the window is at least 4:3 wide, otherwise the tall one. */
export const setFor = (width: number, height: number): SetName => (height > 0 && width / height >= 4 / 3 ? 'wide' : 'tall');

// ---------- When a drawn shot's clip may take over (Intro.tsx) ----------

/** A clip taking over from the drawing may show a moment at most this far behind the story clock (D173). */
export const JOIN_BEHIND_MS = 200;

/**
 * A drawn shot's clip, asked to play out of sight, may join only once it is really playing: not paused, with
 * data to go on (readyState 3, HAVE_FUTURE_DATA, or more) and its time moved past where it was asked to start.
 * A first frame or a seek's frame (`framed`) alone isn't enough: a clip still loading shows one, then waits.
 */
export function canJoin(v: { paused: boolean; readyState: number; currentTime: number }, k: { framed: boolean; from: number }): boolean {
  return k.framed && !v.paused && v.readyState >= 3 && v.currentTime > k.from;
}

/**
 * A joining clip whose first own frame shows a moment more than JOIN_BEHIND_MS behind the story (its seek or its
 * data came late) doesn't join: the picture would go back and the clock would hold until it caught up.
 */
export const joinTooLate = (storyT: number, clipStart: number, clipTime: number): boolean => storyT - (clipStart + clipTime * 1000) > JOIN_BEHIND_MS;

// ---------- The two drawn compositions (each the clip's own frame, so the drawing is its poster) ----------

export interface CardAt {
  x: number;
  y: number;
  w: number;
  r: number;
}
export interface Box {
  x: number;
  y: number;
  size: number;
}
export interface Comp {
  w: number;
  h: number;
  /** Nigi's square (its 64-unit drawing). */
  nigi: Box;
  /** Where the clip's last frame has Nigi (the questions' Nigi starts there over the clip, r-g-plan §3). */
  endNigi: Box;
  /**
   * Where shot 1's clip has Nigi on its last frame, for the lights-out art over it (D178). The masters were aligned on
   * their first frame; Nigi rises a little as it looks up.
   */
  outNigi: Box;
  /**
   * Where shot 3's clip has Nigi and the bulb on its last frame (shot 4's clip starts on the same spot), for the
   * lights-on art over it (R24): the composition's are about 20 px right and lower.
   */
  onNigi: Box;
  onBulb: { x: number; y: number; w: number; h: number };
  bulb: { x: number; y: number; w: number; h: number };
  cloud: { x: number; y: number; w: number; h: number };
  drops: readonly [number, number][];
  /**
   * Shot 1 (D178): three blank cards hover in an arc above Nigi's head (left, middle, right), each risen from
   * `riseFrom` (behind the head, the middle of each card), then drifting up `hover` px (and `hoverX` sideways)
   * until it fades.
   */
  float: readonly CardAt[];
  riseFrom: { x: number; y: number };
  hover: readonly number[];
  hoverX: readonly number[];
  /** Shot 2's two cards, falling away. */
  fall: readonly CardAt[];
  /** Shot 4's three cards at rest beside Nigi, and where each launches from (inside Nigi). */
  rest: readonly CardAt[];
  launch: readonly { x: number; y: number }[];
  /**
   * The top of each card's arc (its top edge), each higher than the last. A card whose arc top isn't above its
   * rest rises straight into place instead: tall card 3, which rests at y 146 (7.6%, where the clip's card sits),
   * above its arc top of 173, the 9% safe line.
   */
  arcTop: readonly number[];
  /** Shot 5's stack, bottom card first, and which shot-4 rest card each one comes from. */
  stack: readonly CardAt[];
  stackFrom: readonly number[];
  /** Lights out closes on Nigi's body; lights on opens from the bulb (fractions of the box). */
  lightsOut: readonly [number, number];
  lightsOn: readonly [number, number];
}

const TALL_NB = 620;
const TALL_NY = 1920 * 0.4 - TALL_NB * 0.62;
const WIDE_NB = 540;
const WIDE_NY = 1080 * 0.42 - WIDE_NB * 0.62;

export const COMPS: Record<SetName, Comp> = {
  // As built for the take2 clips (the tall set is take2 at 60 fps); shots 4 and 5 fitted to the regenerated clips
  // (tall-r, D171), measured on their frames at 1080x1920.
  tall: {
    w: 1080,
    h: 1920,
    nigi: { x: (1080 - TALL_NB) / 2, y: TALL_NY, size: TALL_NB },
    // The tall shot-5 clip's last frame (D171): Nigi 17 left, 1% smaller and a little higher than the composition's,
    // as in tall shots 2 to 5 (their cap's middle is at x 522-524.5, the drawing's at 541.5). R-G (the hand-off into
    // the questions starts on it): the clip's Nigi is about 3% taller than the drawing, so its head and its feet can't
    // both match; the head does: the tuna's middle fitted onto the clip's (519.6,698.3 against 519.4,698.3; y was 389,
    // 5.8 low), its top 1.8 px and bottom 3 px off; the feet 10 px higher than the clip's.
    endNigi: { x: 216, y: 383, size: 614 },
    // s1-forget/tall-shot-1.mp4's last frame: the tuna's middle at 537.1,696.0, the drawing's at 536.5,701.8.
    outNigi: { x: (1080 - TALL_NB) / 2 + 0.6, y: TALL_NY - 5.8, size: TALL_NB },
    // tall60/shot-3.mp4's last frame (and tall-r/shot-4's first): the tuna 322-725 x 644-733 (middle 523.5,688.5), the
    // drawing's 334-750 x 657-747 (542,702), so 3.1% smaller; the bulb 634-730 x 380-478 (682,429), the drawing's
    // 655-754 x 390-490 (704.5,440), 2.5% smaller. Fitted on those middles and sizes.
    onNigi: { x: 221.3, y: 380.1, size: 600.6 },
    onBulb: { x: 550.8, y: 305.8, w: 263.3, h: 296.4 },
    bulb: { x: 1080 / 2 + 30, y: TALL_NY - 70, w: 270, h: 304 },
    // As the tall clip draws it (D170): the cloud 1.25 times the first drawing, its middle at 17.5% of the height
    // (x 540, y 336; the symbol's cloud is 88 x 48 of its 108 x 64, from (10, 0)), the rain starting under it.
    cloud: { x: 302.5, y: 230.4, w: 475, h: 281.25 },
    drops: [400, 450, 505, 560, 615, 665, 430, 590].map((x, i) => [540 + (x - 540) * 1.25, 455 + (i % 3) * 18] as [number, number]),
    // Shot 1 (s1-forget/tall-shot-1.mp4): the clip's arc, in x and size (cards 171 wide, centres 270 / 538.5 / 807 at
    // 2.6 s), set lower than the clip's (its middle card tops out near y 215) so the drawn cards' highest edge stays
    // at y 338 or lower: 24px under the pill row at 320x568 (r-g-plan §4). The tuna's top is at y 656.
    float: [
      { x: 185, y: 450, w: 171, r: -8 },
      { x: 453, y: 378, w: 171, r: 2 },
      { x: 722, y: 450, w: 171, r: 8 },
    ],
    riseFrom: { x: 540, y: 720 },
    hover: [24, 32, 30],
    hoverX: [-6, 0, 6],
    fall: [
      { x: 180, y: -60, w: 170, r: -14 },
      { x: 730, y: -120, w: 160, r: 12 },
    ],
    // tall-r shot 4's last frame: each card's outline fitted with its smallest rectangle (centre, width, angle).
    rest: [
      { x: 166, y: 319, w: 158, r: -16 },
      { x: 721, y: 288, w: 158, r: 14 },
      { x: 444, y: 146, w: 158, r: -4 },
    ],
    // From behind Nigi. Card 3 launches 73 left of its rest so it travels sideways like the others (D170).
    launch: [
      { x: 540, y: 720 },
      { x: 540, y: 720 },
      { x: 450, y: 720 },
    ],
    // Every arc top at or under the 9% safe line (173).
    arcTop: [220, 180, 173],
    // tall-r shot 5's last frame: the top card fitted whole, the two under it from their lower edges (angles -3.4,
    // 2.2 and 6.3 degrees), beside Nigi's right foot, lowest pixel at y 1014. They land right card first (2.2 s),
    // then the middle one (2.6 s), then the left one on top (3.0 s).
    stack: [
      { x: 722, y: 911, w: 148, r: -3 },
      { x: 724, y: 892, w: 148, r: 2 },
      { x: 730, y: 874, w: 148, r: 6 },
    ],
    stackFrom: [1, 2, 0],
    lightsOut: [0.5, 0.41],
    lightsOn: [0.65, 0.24],
  },
  // mockups/nigi-refs/render-refs-wide.cjs lines 59-86: the frames the wide clips were made from.
  wide: {
    w: 1920,
    h: 1080,
    nigi: { x: (1920 - WIDE_NB) / 2, y: WIDE_NY, size: WIDE_NB },
    // wide/shot-5's last frame: Nigi 2.5% smaller, 17 left and 15 up (outline box measured).
    endNigi: { x: 680, y: 112, size: 527 },
    // s1-forget/wide-shot-1.mp4's last frame: the tuna's middle at 956.0,397.7, the drawing's at 957.1,395.8.
    outNigi: { x: (1920 - WIDE_NB) / 2 - 1.1, y: WIDE_NY + 1.9, size: WIDE_NB },
    // wide/shot-3.mp4's last frame (and wide/shot-4's first): the tuna 766-1123 x 345-421 (middle 944.5,383), the
    // drawing's 780-1142 x 357-435 (961,396), 1.4% smaller; the bulb 1042-1127 x 121-205 (1084.5,163), the drawing's
    // 1060-1146 x 126-212 (1103,169), 1.7% smaller. Fitted on those middles and sizes.
    onNigi: { x: 677.3, y: 109.6, size: 532.5 },
    onBulb: { x: 969.5, y: 54.7, w: 231, h: 260.5 },
    bulb: { x: 1920 / 2 + 26, y: WIDE_NY - 60, w: 235, h: 265 },
    cloud: { x: 760, y: 5, w: 400, h: 237 },
    drops: [
      [700, 160], [860, 210], [1060, 150], [1220, 200], [560, 330], [1360, 300], [640, 520],
      [1290, 500], [480, 700], [1440, 690], [760, 860], [1170, 880], [380, 930], [1540, 910],
    ],
    // Shot 1 (s1-forget/wide-shot-1.mp4): the clip's arc as it settles (2.3 s; centres 711,279 / 958.5,219 /
    // 1206.5,280, cards 152 wide), drifting up about 40 px a second until each fades, as the clip's do.
    float: [
      { x: 635, y: 225, w: 152, r: -8 },
      { x: 882, y: 165, w: 152, r: 1 },
      { x: 1130, y: 226, w: 152, r: 8 },
    ],
    riseFrom: { x: 960, y: 430 },
    hover: [36, 64, 84],
    hoverX: [-8, 0, 20],
    fall: [
      { x: 470, y: 200, w: 160, r: -14 },
      { x: 1290, y: 140, w: 150, r: 12 },
    ],
    rest: [
      { x: 420, y: 300, w: 160, r: -16 },
      { x: 1340, y: 270, w: 160, r: 14 },
      { x: 1500, y: 520, w: 150, r: -4 },
    ],
    launch: [0, 1, 2].map(() => ({ x: 960, y: WIDE_NY + WIDE_NB * 0.55 })),
    arcTop: [150, 110, 70],
    stack: [
      { x: 1270, y: 560, w: 150, r: -3 },
      { x: 1275, y: 542, w: 150, r: 2 },
      { x: 1280, y: 524, w: 150, r: 6 },
    ],
    stackFrom: [0, 1, 2],
    lightsOut: [0.5, 0.42],
    lightsOn: [0.575, 0.177],
  },
};

/** A move: when it starts and how long it takes, in seconds. */
export interface Move {
  at: number;
  len: number;
}

/**
 * The drawn scenes' beats, in seconds into each clip, so a drawn shot moves with the clip it stands in for.
 * Shot 1 (D178, s1-forget/README.md): each card rises from behind Nigi's head (`cardsUp`: start and length, left,
 * middle, right), Nigi turns from calm to `lookup` (`lookUp`, where the clip's face changes), and the cards fade one
 * by one, left to right (`fades`). No hop, no wave.
 * Shot 4: the bulb goes (`bulbOut`), Nigi's idea pose turns calm (`calm4`), and the cards fly on nested arcs, start
 * and flight length per card (r-f-plan §7); Nigi hops as each lands and cheers at `cheer4`. Shot 5: the cards
 * stack (`stack`, bottom card first), Nigi hops at `hop5` (if the clip has one) and turns calm at `calm5`.
 */
export const BEATS: Record<
  SetName,
  {
    cardsUp: readonly Move[];
    lookUp: number;
    fades: readonly Move[];
    fall: readonly [number, number];
    sad: number;
    perk: number;
    pop: number;
    rain2: number;
    rain3: number;
    bulbOut: Move;
    calm4: number;
    flights: readonly Move[];
    cheer4: number;
    stack: readonly Move[];
    hop5: number | null;
    calm5: number;
  }
> = {
  // Shots 4 and 5 from the regenerated clips (D171): the bulb is gone by 0.5 s and the arm down by 1.0 s; the middle
  // card rises from behind Nigi first (1.2 s), then the left (1.6 s) and the right (2.0 s), in even steps; they
  // land as Nigi hops at the clip's catches (hop tops 3.2-3.3 and 4.8 s) and as he starts to cheer (5.75 s). Each
  // flight is longer than the last; card 3, the slowest, still moves at 27 px/s or more at 390x844. In shot 5
  // the cards leave their rests at 0.5-0.6 s and land at 2.2, 2.6 and 3.0 s; Nigi's hop tops out at 2.9-3.0 s
  // and he is calm from 3.65 s.
  // Shot 1 (tall-shot-1.mp4): the cards fade in as they rise from 0.45 s and are in their arc by about 0.8 s (here
  // a little staggered, and a little longer, as they rise less far); the face changes between 2.4 and 2.8 s; the
  // cards go at 2.9-3.0, 3.5-3.7 and 4.1-4.2 s; empty from 4.2 s.
  tall: {
    cardsUp: [
      { at: 0.5, len: 0.7 },
      { at: 0.45, len: 0.75 },
      { at: 0.55, len: 0.7 },
    ],
    lookUp: 2.6,
    fades: [
      { at: 2.88, len: 0.15 },
      { at: 3.5, len: 0.2 },
      { at: 4.07, len: 0.15 },
    ],
    fall: [0.3, 0.9],
    sad: 4.0,
    perk: 2.2,
    pop: 3.2,
    rain2: 7,
    rain3: 5,
    bulbOut: { at: 0.1, len: 0.4 },
    calm4: 0.9,
    flights: [
      { at: 1.6, len: 1.47 },
      { at: 2.0, len: 2.65 },
      { at: 1.2, len: 4.45 },
    ],
    cheer4: 5.75,
    stack: [
      { at: 0.6, len: 1.6 },
      { at: 0.5, len: 2.1 },
      { at: 0.6, len: 2.4 },
    ],
    hop5: 2.75,
    calm5: 3.65,
  },
  // Shot 1 (wide-shot-1.mp4): left and middle rise from 0.5 s, right from 0.9 s, all settled by about 2.3 s; the face
  // changes between 2.4 and 2.8 s; the cards go at 3.0-3.2, 3.7-3.9 and 4.2-4.4 s; empty from 4.4 s.
  wide: {
    cardsUp: [
      { at: 0.5, len: 1.8 },
      { at: 0.5, len: 1.8 },
      { at: 0.9, len: 1.4 },
    ],
    lookUp: 2.6,
    fades: [
      { at: 3.0, len: 0.2 },
      { at: 3.7, len: 0.2 },
      { at: 4.2, len: 0.2 },
    ],
    fall: [1.0, 2.4],
    sad: 3.8,
    perk: 2.1,
    pop: 3.4,
    rain2: 9,
    rain3: 5,
    bulbOut: { at: 0.1, len: 0.8 },
    calm4: 0.7,
    flights: [
      { at: 0.9, len: 2.0 },
      { at: 1.3, len: 3.2 },
      { at: 1.7, len: 4.8 },
    ],
    cheer4: 6.8,
    stack: [
      { at: 1.0, len: 1.0 },
      { at: 1.12, len: 1.0 },
      { at: 1.24, len: 1.0 },
    ],
    hop5: null,
    calm5: 3.2,
  },
};

/** A square in the composition, in window pixels, for a box drawn at `box` (height-fit, so one scale). */
export function placeIn(box: { left: number; top: number; height: number }, comp: Comp, b: Box) {
  const k = box.height / comp.h;
  return { left: box.left + b.x * k, top: box.top + b.y * k, size: b.size * k };
}
