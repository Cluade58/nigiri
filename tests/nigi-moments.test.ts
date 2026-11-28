// Nigi on Done and Add card (D105 item 4) and the intro's timing (D113). The goal row reads XP only;
// "Daily goal done." only when this session crossed the goal; one Nigi line and one move; the first
// card's line once per device. The intro: 1.0x, take2 lengths, the last caption held at least 1.6 s.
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
import { LAST_CAPTION_MIN_MS, PLAYBACK_RATE, SHOTS, introLength, shotLength } from '../src/screens/onboarding/Intro';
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

describe('the intro at take2 (D113)', () => {
  it('plays at 1.0x with the take2 lengths', () => {
    expect(PLAYBACK_RATE).toBe(1);
    expect(SHOTS.map((s) => s.dur)).toEqual([4, 6, 5, 6, 4]);
  });
  it("keeps each shot's last caption at least 1.6 s, and every caption inside its clip", () => {
    SHOTS.forEach((s, i) => {
      const last = s.caps[s.caps.length - 1];
      const lastAt = s.lead + (last.at * 1000) / PLAYBACK_RATE;
      expect(shotLength(i) - lastAt).toBeGreaterThanOrEqual(LAST_CAPTION_MIN_MS);
      for (const c of s.caps) expect(c.at).toBeLessThan(s.dur);
    });
  });
  it('runs 26.4 s with nobody tapping', () => {
    expect(introLength()).toBe(26_400);
  });
});
