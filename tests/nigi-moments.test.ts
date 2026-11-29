// Nigi on Done and Add card (D105 item 4) and the intro's timing (D166-D168, r-f-plan §2; shot 1 "forget", D178).
// The goal row reads XP only; "Daily goal done." only when this session crossed the goal; one Nigi line and one
// move; the first card's line once per device. The intro plays straight through: the reading rule, both timing
// tables, the holds and hard cuts, reduced motion's stills, the set chosen per shot, and shot 1's beats. The
// onboarding music's rules (D179).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NigiriDb } from '../src/lib/db';
import {
  doneGoalText,
  doneLayout,
  goalCrossed,
  loadGoalDay,
  markFirstCardShown,
  nigiDone,
  readFirstCardShown,
  saveDailyGoal,
  type GoalDay,
} from '../src/lib/onboarding';
import { addCard, createDeck } from '../src/lib/saves';
import {
  BEATS,
  COMPS,
  CLIP_S,
  END_BUTTON,
  END_LINE,
  FADE_MS,
  GROUPS,
  JOIN_BEHIND_MS,
  LEAD_MS,
  LINES,
  LINE_AT,
  buildStillStory,
  buildStory,
  canJoin,
  joinTooLate,
  plain,
  readMs,
  setFor,
  snapshot,
  wordCount,
  type SetName,
} from '../src/screens/onboarding/story';
import { FADE, MAX_GAIN, TRACK_LUFS, audible, gainFor, musicAllowed, musicState, type MusicFlags } from '../src/screens/onboarding/music';
import { at, freshDb, MIN, scheduler, T0 } from './helpers';

const day = (goal: GoalDay['goal'], xp: number, d = '2026-11-09'): GoalDay => ({ goal, xp, day: d });

describe("Done's Daily goal row (D89, D105)", () => {
  it('crosses only when this session took today from under the goal to it or past it', () => {
    expect(goalCrossed(day(100, 70), day(100, 100), 3)).toBe(true);
    expect(goalCrossed(day(100, 70), day(100, 210), 3)).toBe(true);
    expect(goalCrossed(day(100, 70), day(100, 90), 3)).toBe(false); // not reached
    expect(goalCrossed(day(100, 120), day(100, 150), 3)).toBe(false); // already done before the session
    expect(goalCrossed(day(null, 0), day(null, 150), 3)).toBe(false); // no goal, no row
    expect(goalCrossed(null, day(100, 150), 3)).toBe(false); // the start read failed: never a false celebration
    expect(goalCrossed(day(100, 120, '2026-11-08'), day(100, 110), 3)).toBe(true); // began yesterday: today from 0
  });
  it('needs at least one rating this session (LS L1): count 0 never says "Daily goal done."', () => {
    // Cards written in another tab took today past the goal while this session rated nothing.
    expect(goalCrossed(day(100, 70), day(100, 115), 0)).toBe(false);
    expect(goalCrossed(day(100, 70), day(100, 115), 1)).toBe(true);
  });
  it('words the row the same way crossed or not (D116)', () => {
    expect(doneGoalText(70, 100)).toBe('70 of 100 XP');
    expect(doneGoalText(80, 50)).toBe('80 of 50 XP');
  });
  it('under a rank-up: no Nigi and the goal as one ledger line (D114)', () => {
    const base = { count: 5, xpRead: true, goalSettled: true, rankUp: false, hasGoal: true };
    expect(doneLayout(base)).toEqual({ nigi: true, goal: 'row' });
    expect(doneLayout({ ...base, rankUp: true })).toEqual({ nigi: false, goal: 'line' });
    expect(doneLayout({ ...base, rankUp: true, hasGoal: false })).toEqual({ nigi: false, goal: null });
    expect(doneLayout({ ...base, hasGoal: false })).toEqual({ nigi: true, goal: null });
  });
  it("Nigi's line waits for the XP and goal reads to settle (CR m3), and a rating", () => {
    const base = { count: 5, xpRead: true, goalSettled: true, rankUp: false, hasGoal: true };
    expect(doneLayout({ ...base, goalSettled: false }).nigi).toBe(false);
    expect(doneLayout({ ...base, xpRead: false }).nigi).toBe(false);
    expect(doneLayout({ ...base, count: 0 }).nigi).toBe(false);
  });

  let db: NigiriDb;
  beforeEach(async () => {
    db = await freshDb();
  });
  afterEach(() => db.close());
  it("reads the goal and today's XP and stores nothing", async () => {
    const s = await scheduler();
    await saveDailyGoal(db, 50);
    const deck = await createDeck(db, { name: 'Biology', colour: 'green' }, T0);
    await addCard(db, s, { deckId: deck.id, front: 'Osmosis', back: 'Water' }, at(MIN));
    const before = await db.settings.toArray();
    const g = await loadGoalDay(db, at(2 * MIN));
    expect(g.goal).toBe(50);
    expect(g.xp).toBe(15);
    expect(await db.settings.toArray()).toEqual(before);
  });
});

describe('Nigi on Done: one line, one move', () => {
  const lines = ["That's how it sticks.", 'Nice session.', 'Your future self says thanks.'];
  it('cheers, with sparkles only on the day’s first Done', () => {
    const a = nigiDone({ count: 4, crossed: false, rankUp: false, firstDoneToday: true });
    expect(a.move).toBe('cheer');
    expect(a.sparkles).toBe(true);
    expect(lines).toContain(a.line);
    expect(nigiDone({ count: 4, crossed: false, rankUp: false, firstDoneToday: false }).sparkles).toBe(false);
  });
  it('is proud when the goal is crossed, and its line is not the celebration line', () => {
    const c = nigiDone({ count: 4, crossed: true, rankUp: false, firstDoneToday: true });
    expect(c.move).toBe('proud');
    expect(c.line).toBe('See you tomorrow.');
  });
  it('holds still with no sparkles when a rank-up shows', () => {
    const r = nigiDone({ count: 4, crossed: true, rankUp: true, firstDoneToday: true });
    expect(r).toMatchObject({ move: 'still', sparkles: false });
  });
  it('never uses "!"', () => {
    for (let n = 0; n < 6; n++) for (const crossed of [true, false]) expect(nigiDone({ count: n, crossed, rankUp: false, firstDoneToday: true }).line).not.toMatch(/!/);
  });
});

describe("Add card's first-card line: once per device", () => {
  // Node has no localStorage here: a small stand-in, like a browser's for this one key.
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());
  it('is marked once and stays marked', () => {
    expect(readFirstCardShown()).toBe(false);
    markFirstCardShown();
    expect(readFirstCardShown()).toBe(true);
    expect(localStorage.getItem('nigiri-nigi-first-card')).toBe('1');
  });
});

const every = (set: SetName): SetName[] => [set, set, set, set, set];

describe('the intro plays straight through (D166-D168, r-f-plan §2)', () => {
  it('keeps every line at least 0.6 s + 0.4 s a word, never under 2.0 s', () => {
    expect(wordCount('Have you ever felt like you forget **everything**?')).toBe(8);
    expect(readMs('Have you ever felt like you forget **everything**?')).toBe(3800);
    expect(wordCount("…and a week later, it's gone.")).toBe(6);
    expect(readMs("…and a week later, it's gone.")).toBe(3000);
    expect(readMs("It's called **spaced repetition**.")).toBe(2200);
    expect(readMs('Two words')).toBe(2000);
  });

  it('plays the delivered clips: wide and tall 5/6/5/8/5 s (D171, D178), lights out 800 ms and on 600 ms', () => {
    expect(CLIP_S.wide).toEqual([5, 6, 5, 8, 5]);
    expect(CLIP_S.tall).toEqual([5, 6, 5, 8, 5]);
    expect(LEAD_MS).toEqual([0, 800, 0, 600, 0]);
    expect(LINES).toHaveLength(7);
    expect(END_LINE).toBe('Are you ready to remember everything you learn?');
    expect(END_BUTTON).toBe('I want to learn');
  });

  it('5a is two sentence blocks, read as one line with the same reading time (D173)', () => {
    expect(LINES[6].text.split('\n')).toEqual(['Short gaps at first.', 'Longer ones once it sticks.']);
    expect(plain(LINES[6].text)).toBe('Short gaps at first. Longer ones once it sticks.');
    expect(readMs(LINES[6].text)).toBe(readMs('Short gaps at first. Longer ones once it sticks.'));
    // No other line is split.
    for (const l of LINES.slice(0, 6)) expect(l.text).not.toContain('\n');
  });

  it("a drawn shot's clip joins only once really playing, and never more than 200 ms behind the story (D173)", () => {
    const k = { framed: true, from: 0.3 };
    const playing = { paused: false, readyState: 4, currentTime: 0.35 };
    expect(canJoin(playing, k)).toBe(true);
    // A first or seek frame shown while still loading: play() was called (not paused), but no data to go on.
    expect(canJoin({ ...playing, readyState: 2 }, k)).toBe(false);
    // Data, but its time hasn't moved past where it was asked to start.
    expect(canJoin({ ...playing, currentTime: 0.3 }, k)).toBe(false);
    expect(canJoin({ ...playing, paused: true }, k)).toBe(false);
    expect(canJoin(playing, { ...k, framed: false })).toBe(false);
    expect(canJoin({ ...playing, readyState: 3 }, k)).toBe(true);
    // Its first own frame against the story clock (clip starts at story 4900 ms).
    expect(JOIN_BEHIND_MS).toBe(200);
    expect(joinTooLate(6000, 4900, 0.9)).toBe(false); // 200 ms behind: joins
    expect(joinTooLate(6000, 4900, 0.899)).toBe(true); // 201 ms behind: the drawing goes on
    expect(joinTooLate(6000, 4900, 1.2)).toBe(false); // ahead of the story
    // A clip whose data came 2.5 s late, at the frame it was asked for.
    expect(joinTooLate(4900 + 2800, 4900, 0.3)).toBe(true);
  });

  for (const set of ['wide', 'tall'] as const) {
    it(`${set}: each line shows on its clip beat, is read in full, and groups never overlap`, () => {
      const s = buildStory(every(set));
      LINES.forEach((l, k) => {
        // The table already fits the reading rule: nothing is pushed off its beat.
        expect(s.lines[k].show).toBe(s.shots[l.shot].clipStart + LINE_AT[set][k] * 1000);
        expect(s.leave[l.group] - s.lines[k].show).toBeGreaterThanOrEqual(readMs(l.text));
        const g = GROUPS[l.group];
        const n = g.indexOf(k);
        if (n > 0) expect(s.lines[k].show).toBeGreaterThanOrEqual(s.lines[g[n - 1]].readEnd);
      });
      for (let g = 1; g < GROUPS.length; g++) expect(s.lines[GROUPS[g][0]].show).toBeGreaterThanOrEqual(s.leave[g - 1] + FADE_MS);
      expect(s.endAt).toBe(s.leave[4] + FADE_MS);
    });
  }

  it('wide: holds 0.7 s on shot 3 for the reading rule, cuts at the clips elsewhere, and asks at 30.65 s', () => {
    const s = buildStory(every('wide'));
    expect(s.shots.map((x) => [x.start, x.clipStart, x.clipEnd, x.end])).toEqual([
      [0, 0, 5000, 5000],
      [5000, 5800, 11800, 11800],
      [11800, 11800, 16800, 17500],
      [17500, 18100, 26100, 26100],
      [26100, 26100, 31100, 30650],
    ]);
    expect(s.endAt).toBe(30_650);
    // 4a waits until shot 4's cards have left the caption band (y 63% and lower until 1.65 s).
    expect(s.lines[4].show - s.shots[3].clipStart).toBeGreaterThanOrEqual(1650);
  });

  it('tall: holds 0.7 s on shot 3, cuts at the clips elsewhere, and asks at 30.65 s (shot 1 is 5 s since D178)', () => {
    const s = buildStory(every('tall'));
    expect(s.shots.map((x) => [x.start, x.clipStart, x.clipEnd, x.end])).toEqual([
      [0, 0, 5000, 5000],
      [5000, 5800, 11800, 11800],
      [11800, 11800, 16800, 17500],
      [17500, 18100, 26100, 26100],
      [26100, 26100, 31100, 30650],
    ]);
    expect(s.endAt).toBe(30_650);
  });

  for (const set of ['wide', 'tall'] as const) {
    it(`${set} shot 1 "forget" (D178): cards rise, Nigi looks up, they fade one by one, line 1 stays through the fades`, () => {
      const b = BEATS[set];
      // No hop and no wave any more.
      expect(Object.keys(b)).not.toContain('hop');
      expect(Object.keys(b)).not.toContain('wave');
      expect(b.cardsUp).toHaveLength(3);
      expect(b.fades).toHaveLength(3);
      const settled = Math.max(...b.cardsUp.map((m) => m.at + m.len));
      // Nigi looks up once the cards are up, before the first one goes.
      expect(b.lookUp).toBeGreaterThanOrEqual(settled);
      expect(b.lookUp).toBeLessThan(b.fades[0].at);
      // One by one, left to right, each after its card has risen, all inside the 5 s clip.
      for (let i = 0; i < 3; i++) {
        expect(b.fades[i].at).toBeGreaterThan(b.cardsUp[i].at + b.cardsUp[i].len);
        if (i > 0) expect(b.fades[i].at).toBeGreaterThanOrEqual(b.fades[i - 1].at + b.fades[i - 1].len);
      }
      expect(b.fades[2].at + b.fades[2].len).toBeLessThan(CLIP_S[set][0]);
      // Line 1 is on screen from the cards' rise until the last card has gone, and read in full.
      const s = buildStory(every(set));
      expect(s.lines[0].show).toBeLessThanOrEqual(b.cardsUp[0].at * 1000 + 200);
      expect(s.leave[0]).toBeGreaterThanOrEqual((b.fades[2].at + b.fades[2].len) * 1000);
      expect(s.leave[0] - s.lines[0].show).toBeGreaterThanOrEqual(readMs(LINES[0].text));
      expect(s.shots[0].end).toBe(5000); // no hold: the line has left by the clip's end
    });
  }

  it('shot 1 draws three cards above Nigi, inside the safe rectangle, and clear of the pill row at 320x568', () => {
    for (const set of ['wide', 'tall'] as const) {
      const comp = COMPS[set];
      expect(comp.float).toHaveLength(3);
      // The tuna's top: 28 of Nigi's 64 units (wide y 358, tall y 656 on the clips' first frames, s1-forget/README.md).
      const nigiTop = comp.nigi.y + comp.nigi.size * (28 / 64);
      comp.float.forEach((c, i) => {
        const h = (c.w * 24) / 34;
        const lift = Math.abs(Math.sin((c.r * Math.PI) / 180)) * (c.w / 2); // a turned card's corner rises this much
        // Above the head once risen, below the safe line, inside the sides.
        expect(c.y + h + lift).toBeLessThan(nigiTop);
        expect(c.y - comp.hover[i] - lift).toBeGreaterThanOrEqual((set === 'tall' ? 0.09 : 0.06) * comp.h);
        expect(c.x).toBeGreaterThanOrEqual((set === 'tall' ? 0.14 : 0.125) * comp.w);
        expect(c.x + c.w).toBeLessThanOrEqual((set === 'tall' ? 0.86 : 0.875) * comp.w);
      });
    }
    // 320x568 plays the tall set at 568/1920 of its size: the pill row ends at 76 px, so a card's highest edge must
    // stay at 100 px or lower (24px clear).
    const k = 568 / 1920;
    COMPS.tall.float.forEach((c, i) => {
      const lift = Math.abs(Math.sin((c.r * Math.PI) / 180)) * (c.w / 2);
      expect((c.y - COMPS.tall.hover[i] - lift) * k).toBeGreaterThanOrEqual(100);
    });
  });

  it('tall shots 4 and 5 (D171): 4a as the cards fan up, 4b at the first catch, the question once Nigi has settled', () => {
    const s = buildStory(every('tall'));
    const into = (shot: number, ms: number) => (ms - s.shots[shot].clipStart) / 1000;
    // After the still beat (0.54-0.79 s), as the cards start to rise from behind Nigi (0.9 s).
    expect(into(3, s.lines[4].show)).toBe(0.8);
    // As the middle card comes back down to Nigi, before the top of the first catch's hop (3.2-3.3 s).
    expect(into(3, s.lines[5].show)).toBe(3.0);
    // 4b has left before the hard cut to shot 5; 5a just after it.
    expect(s.leave[3] + FADE_MS).toBeLessThanOrEqual(s.shots[4].start);
    expect(into(4, s.lines[6].show)).toBe(0.2);
    // The question: after Nigi is still (4.0 s), before the clip's last frame (no hold).
    expect(into(4, s.endAt)).toBeGreaterThanOrEqual(4.0);
    expect(s.endAt).toBeLessThanOrEqual(s.shots[4].clipEnd);
  });

  it('every set chosen per shot (all 32) shows each line on its beat, reads it in full, and never overlaps groups', () => {
    for (let m = 0; m < 32; m++) {
      const sets = [0, 1, 2, 3, 4].map((i) => ((m >> i) & 1 ? 'tall' : 'wide')) as SetName[];
      const s = buildStory(sets);
      LINES.forEach((l, k) => {
        // On its beat exactly: no combination pushes a line later.
        expect(s.lines[k].show).toBe(s.shots[l.shot].clipStart + LINE_AT[sets[l.shot]][k] * 1000);
        expect(s.leave[l.group] - s.lines[k].show).toBeGreaterThanOrEqual(readMs(l.text));
      });
      for (let g = 1; g < GROUPS.length; g++) expect(s.lines[GROUPS[g][0]].show).toBeGreaterThanOrEqual(s.leave[g - 1] + FADE_MS);
      expect(s.endAt).toBe(s.leave[4] + FADE_MS);
    }
  });

  it('carries a caption across a hard cut, keeps the lights layer up, then asks and offers the button 400 ms later', () => {
    const s = buildStory(every('tall'));
    expect(snapshot(s, s.shots[2].start + 500)).toMatchObject({ shot: 2, groups: [1], leaving: [] });
    expect(snapshot(s, s.shots[2].start + 1050)).toMatchObject({ shot: 2, groups: [1], leaving: [1] });
    expect(snapshot(s, s.shots[1].start + 100)).toMatchObject({ shot: 1, phase: 'lead', leadIn: true, lights: true });
    expect(snapshot(s, s.shots[1].start + 200)).toMatchObject({ leadIn: false, lights: true });
    expect(snapshot(s, s.shots[3].clipStart + 100).lights).toBe(true);
    expect(snapshot(s, s.shots[3].clipStart + 200).lights).toBe(false);
    expect(snapshot(s, s.endAt - 1)).toMatchObject({ ended: false, button: false });
    expect(snapshot(s, s.endAt)).toMatchObject({ ended: true, button: false });
    expect(snapshot(s, s.endAt + 400)).toMatchObject({ ended: true, button: true });
  });

  it('reduced motion: one still per shot, its reading time + 1 s, all its lines at once, then the end', () => {
    const s = buildStillStory(every('tall'));
    expect(s.shots.map((x) => x.end - x.start)).toEqual([4800, 6800, 4800, 6800, 5200]);
    expect(s.endAt).toBe(28_400);
    expect(s.lines[1].show).toBe(s.lines[2].show);
    expect(snapshot(s, s.endAt)).toMatchObject({ ended: true, button: true });
    expect(snapshot(s, 100).lights).toBe(false);
  });

  it('picks the wide set at 4:3 and wider, the tall set below', () => {
    expect(setFor(1440, 900)).toBe('wide');
    expect(setFor(1024, 768)).toBe('wide');
    expect(setFor(1023, 768)).toBe('tall');
    expect(setFor(844, 390)).toBe('wide');
    expect(setFor(390, 844)).toBe('tall');
    expect(setFor(768, 1024)).toBe('tall');
  });

  it("drawn shot 4: every card travels sideways, and no tall arc goes above the 9% safe line (D170)", () => {
    for (const set of ['tall', 'wide'] as const) {
      const comp = COMPS[set];
      comp.rest.forEach((c, i) => {
        // A card launched straight up (no sideways move) stood still at the top of its arc (QA D2).
        expect(Math.abs(comp.launch[i].x - (c.x + c.w / 2))).toBeGreaterThanOrEqual(70);
      });
    }
    for (const top of COMPS.tall.arcTop) expect(top).toBeGreaterThanOrEqual(0.09 * COMPS.tall.h);
  });

  it('drawn shots 4 and 5 follow their clips: each flight longer than the last, inside the clip, every card stacked once', () => {
    for (const set of ['tall', 'wide'] as const) {
      const b = BEATS[set];
      for (let i = 1; i < b.flights.length; i++) expect(b.flights[i].len).toBeGreaterThan(b.flights[i - 1].len);
      for (const f of b.flights) expect(f.at + f.len).toBeLessThanOrEqual(CLIP_S[set][3]);
      expect(b.cheer4).toBeLessThan(CLIP_S[set][3]);
      for (const m of b.stack) expect(m.at + m.len).toBeLessThanOrEqual(CLIP_S[set][4]);
      expect(b.calm5).toBeLessThan(CLIP_S[set][4]);
      expect([...COMPS[set].stackFrom].sort()).toEqual([0, 1, 2]);
    }
    // Tall: the cards land as Nigi hops at the clip's two catches (hop tops 3.2-3.3 s and 4.8 s; the drawn hop tops
    // out 180 ms after a landing) and as he starts to cheer.
    const lands = BEATS.tall.flights.map((f) => f.at + f.len);
    expect(lands.map((x) => +(x + 0.18).toFixed(2))).toEqual([3.25, 4.83, 5.83]);
  });
});

describe('the onboarding music (D179, r-g-plan §5)', () => {
  it('sits at about -24 LUFS: the track at -17.5 LUFS gets a gain of 0.47; 0.3 without a measure; never over 0.5', () => {
    expect(TRACK_LUFS).toBe(-17.5);
    expect(gainFor(TRACK_LUFS)).toBeCloseTo(0.473, 3);
    expect(gainFor(null)).toBe(0.3);
    expect(gainFor(-30)).toBe(MAX_GAIN);
  });

  it('is never fetched with ?music=0, Save-Data, reduced data, offline, or without Web Audio', () => {
    const ok = { search: '?onboarding=1', saveData: false, reducedData: false, online: true, audio: true };
    expect(musicAllowed(ok)).toBe(true);
    expect(musicAllowed({ ...ok, search: '?music=0' })).toBe(false);
    expect(musicAllowed({ ...ok, saveData: true })).toBe(false);
    expect(musicAllowed({ ...ok, reducedData: true })).toBe(false);
    expect(musicAllowed({ ...ok, online: false })).toBe(false);
    expect(musicAllowed({ ...ok, audio: false })).toBe(false);
  });

  it('is heard only when on, started, not paused, visible, not leaving and loaded', () => {
    const f: MusicFlags = { on: true, started: true, paused: false, visible: true, leaving: false, loaded: true };
    expect(audible(f)).toBe(true);
    for (const k of ['on', 'started', 'loaded'] as const) expect(audible({ ...f, [k]: false })).toBe(false);
    for (const k of ['paused', 'leaving'] as const) expect(audible({ ...f, [k]: true })).toBe(false);
    expect(audible({ ...f, visible: false })).toBe(false);
  });

  it('reports its state for the page (data-music)', () => {
    const f = { on: true, started: false, paused: false, visible: true, leaving: false, loaded: false, allowed: true, failed: false };
    expect(musicState({ ...f, allowed: false })).toBe('none');
    expect(musicState({ ...f, failed: true })).toBe('none');
    expect(musicState(f)).toBe('loading');
    expect(musicState({ ...f, loaded: true })).toBe('ready');
    expect(musicState({ ...f, loaded: true, started: true })).toBe('playing');
    expect(musicState({ ...f, loaded: true, started: true, paused: true })).toBe('paused');
    expect(musicState({ ...f, loaded: true, started: true, visible: false })).toBe('paused');
    expect(musicState({ ...f, on: false })).toBe('off');
  });

  it('fades as the plan says', () => {
    expect(FADE).toEqual({ start: 2000, pauseOut: 200, playIn: 400, offOut: 300, onIn: 1000, backIn: 400, skipOut: 250, fillOut: 1300, fillOutReduced: 950 });
  });
});
