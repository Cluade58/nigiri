// Nigi's onboarding data (D91, D112, D177): the goal and subjects round-trip through Export and Restore; an
// older file restores with no goal and no subjects; a bad value refuses the whole file and changes
// nothing. Start learning saves both in one write (D91, back in R-G); who sees onboarding. The goal only reads
// today's XP (D73, D89). Today's one Nigi line (D92). Nigi's subject lines.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getSettings, SETTINGS_ID, type DailyGoal, type NigiriDb } from '../src/lib/db';
import { checkBackup, exportBackupText, readAll, restoreBackup } from '../src/lib/backup';
import { goalLabel, nigiToday, saveDailyGoal, saveOnboarding, shouldShowOnboarding, xpToday, type NigiTodayInput } from '../src/lib/onboarding';
import { addCard, createDeck } from '../src/lib/saves';
import { MANY_LINE, OTHER_LINES, SUBJECT_CHIPS, cleanSubject, isValidSubjectList, sameSubject, subjectLine, subjectsWithoutDeck } from '../src/lib/subjects';
import { at, DAY, freshDb, MIN, scheduler, T0 } from './helpers';

let db: NigiriDb;
beforeEach(async () => {
  db = await freshDb();
});
afterEach(() => {
  db.close();
});

/** A goal and subjects in the settings record, as a restored backup leaves them. */
async function seedSettings(d: NigiriDb, goal: DailyGoal | null, subjects: string[]) {
  await d.settings.put({ ...(await getSettings(d)), id: SETTINGS_ID, dailyGoalXp: goal, subjects });
}

async function withData(d: NigiriDb) {
  const s = await scheduler();
  const deck = await createDeck(d, { name: 'Biology', colour: 'green' }, T0);
  await addCard(d, s, { deckId: deck.id, front: 'Osmosis', back: 'Water through a membrane' }, at(MIN));
}

describe('goal and subjects in the backup (D91)', () => {
  it('round-trip through Export and Restore', async () => {
    await withData(db);
    await seedSettings(db, 200, ['Biology', 'German', 'A subject that is exactly forty chars..']);
    const text = await exportBackupText(db, T0);
    const file = JSON.parse(text);
    expect(file.format).toBe(3);
    expect(file.settings.dailyGoalXp).toBe(200);
    expect(file.settings.subjects).toEqual(['Biology', 'German', 'A subject that is exactly forty chars..']);
    const other = await freshDb();
    expect((await restoreBackup(other, text)).ok).toBe(true);
    const after = await readAll(other);
    expect(after.settings.dailyGoalXp).toBe(200);
    expect(after.settings.subjects).toEqual(['Biology', 'German', 'A subject that is exactly forty chars..']);
    other.close();
  });

  it('an older file without them restores with no goal and no subjects', async () => {
    await withData(db);
    const file = JSON.parse(await exportBackupText(db, T0));
    delete file.settings.dailyGoalXp;
    delete file.settings.subjects;
    const other = await freshDb();
    await seedSettings(other, 300, ['Maths']);
    expect((await restoreBackup(other, JSON.stringify(file))).ok).toBe(true);
    const after = await readAll(other);
    expect(after.settings.dailyGoalXp).toBeNull();
    expect(after.settings.subjects).toEqual([]);
    other.close();
  });

  describe('a bad value refuses the whole file and changes nothing', () => {
    const cases: [string, (settings: Record<string, unknown>) => void, RegExp][] = [
      ['dailyGoalXp: 75', (st) => void (st.dailyGoalXp = 75), /daily goal Nigiri doesn't know/],
      ['dailyGoalXp as text', (st) => void (st.dailyGoalXp = '100'), /daily goal/],
      ['a 41-character subject', (st) => void (st.subjects = ['x'.repeat(41)]), /subjects list/],
      ['13 subjects', (st) => void (st.subjects = Array.from({ length: 13 }, (_, i) => `Subject ${i + 1}`)), /subjects list/],
      ['an empty subject', (st) => void (st.subjects = ['']), /subjects list/],
      ['the same subject twice, ignoring case', (st) => void (st.subjects = ['Biology', 'biology']), /subjects list/],
      ['an untrimmed subject', (st) => void (st.subjects = [' Biology']), /subjects list/],
      ['subjects that are not a list', (st) => void (st.subjects = 'Biology'), /subjects list/],
    ];
    for (const [name, mutate, message] of cases) {
      it(name, async () => {
        await withData(db);
        await seedSettings(db, 100, ['Chemistry']);
        const file = JSON.parse(await exportBackupText(db, T0));
        mutate(file.settings);
        const before = await readAll(db);
        const res = await restoreBackup(db, JSON.stringify(file));
        expect(res.ok).toBe(false);
        if (!res.ok) expect(res.message).toMatch(message);
        expect(await readAll(db)).toEqual(before);
      });
    }
  });

  it('12 subjects of 1 and 40 characters pass the check', async () => {
    await withData(db);
    const file = JSON.parse(await exportBackupText(db, T0));
    file.settings.subjects = ['A', 'y'.repeat(40), ...Array.from({ length: 10 }, (_, i) => `S${i}`)];
    file.settings.dailyGoalXp = null;
    expect(checkBackup(JSON.stringify(file)).ok).toBe(true);
  });
});

describe('saving (one write on Start learning, D91, D177; Settings tile)', () => {
  it('saves the goal and subjects together and keeps every other setting', async () => {
    await db.settings.update('settings', { minutesPerDay: 30 });
    const before = await readAll(db);
    await saveOnboarding(db, { goal: 50, subjects: ['Physics', 'German'] });
    const after = await readAll(db);
    expect(after.settings).toEqual({ ...before.settings, dailyGoalXp: 50, subjects: ['Physics', 'German'] });
    // Nothing else in the database changes.
    expect({ ...after, settings: null }).toEqual({ ...before, settings: null });
  });

  it('a replay (?onboarding=1) rewrites only the goal and the subjects (D125(3))', async () => {
    await seedSettings(db, 300, ['Maths']);
    await db.settings.update('settings', { minutesPerDay: 45 });
    await saveOnboarding(db, { goal: 100, subjects: [] });
    expect((await readAll(db)).settings).toMatchObject({ minutesPerDay: 45, dailyGoalXp: 100, subjects: [] });
  });

  it('refuses a bad goal or list and writes nothing', async () => {
    await expect(saveOnboarding(db, { goal: 75 as never, subjects: [] })).rejects.toThrow();
    await expect(saveOnboarding(db, { goal: 100, subjects: ['a', 'A'] })).rejects.toThrow();
    expect((await readAll(db)).settings).toMatchObject({ dailyGoalXp: null, subjects: [] });
  });

  it('Settings can change the goal or set No goal, leaving subjects alone', async () => {
    await seedSettings(db, 100, ['Maths']);
    await saveDailyGoal(db, 300);
    expect((await readAll(db)).settings).toMatchObject({ dailyGoalXp: 300, subjects: ['Maths'] });
    await saveDailyGoal(db, null);
    expect((await readAll(db)).settings).toMatchObject({ dailyGoalXp: null, subjects: ['Maths'] });
  });

  it('a settings record from before the goal reads as no goal and no subjects', async () => {
    await db.settings.put({ id: 'settings', minutesPerDay: 15, lastWhatsNewSeen: null } as never);
    expect((await readAll(db)).settings).toMatchObject({ dailyGoalXp: null, subjects: [] });
  });
});

describe('who sees onboarding (D112)', () => {
  it('a new device with no decks that has not finished or skipped it', () => {
    expect(shouldShowOnboarding({ deckCount: 0, onboarded: false, force: false })).toBe(true);
  });
  it('never once finished or skipped', () => {
    expect(shouldShowOnboarding({ deckCount: 0, onboarded: true, force: false })).toBe(false);
  });
  it('never for an existing user with decks, even without the flag', () => {
    expect(shouldShowOnboarding({ deckCount: 3, onboarded: false, force: false })).toBe(false);
  });
  it('always with ?onboarding=1, for QA', () => {
    expect(shouldShowOnboarding({ deckCount: 3, onboarded: true, force: true })).toBe(true);
  });
});

describe("the goal reads today's XP and adds none (D73, D89)", () => {
  it('counts 15 for each card written today and 10 for each card reviewed today', async () => {
    const s = await scheduler();
    const now = at(2 * 60 * MIN);
    const old = { id: 'a', noteId: 'a', dueAt: at(-DAY), createdAt: at(-2 * DAY) };
    const fresh = { id: 'b', noteId: 'b', dueAt: at(DAY), createdAt: at(MIN) };
    expect(s).toBeTruthy();
    // a was reviewed today (10, plus the 20 bonus: everything waiting was reviewed); b was written today (15).
    const reviews = [{ id: 'r1', cardId: 'a', reviewTime: at(30 * MIN), dueAt: at(-DAY) }];
    expect(xpToday([old, fresh], reviews, [old, fresh], now)).toBe(10 + 20 + 15);
    // Tomorrow nothing counts toward the new day.
    expect(xpToday([old, fresh], reviews, [old, fresh], at(DAY + 60 * MIN))).toBe(0);
  });
  it('labels the ring', () => {
    expect(goalLabel(40, 100)).toBe('40 of 100 XP');
    expect(goalLabel(120, 100)).toBe('Goal done');
  });
});

describe("Today's one Nigi line (D92 as amended)", () => {
  const base: NigiTodayInput = { firstMeeting: false, firstOfDay: false, welcome: false, decks: 2, cards: 10, dueCount: 5, goal: 100, todayXp: 0, hour: 10 };
  it('the very first time after onboarding', () => {
    // D115: it confirms the goal; after Skip (no goal), a hello.
    expect(nigiToday({ ...base, firstMeeting: true, decks: 0, cards: 0, dueCount: 0 }).line).toBe('Goal set: 100 XP a day.');
    expect(nigiToday({ ...base, firstMeeting: true, decks: 0, cards: 0, dueCount: 0, goal: 300 }).line).toBe('Goal set: 300 XP a day.');
    expect(nigiToday({ ...base, firstMeeting: true, decks: 0, cards: 0, dueCount: 0, goal: null }).line).toBe("Hi, I'm Nigi.");
    expect(nigiToday({ ...base, firstMeeting: true }).line).toBe("Hi, I'm Nigi. Ready to learn?");
  });
  it('welcome back takes the slot', () => {
    expect(nigiToday({ ...base, welcome: true, firstMeeting: true }).line).toBeNull();
  });
  it('first open of the day with cards due', () => {
    expect(nigiToday({ ...base, firstOfDay: true }).line).toBe('Ready to learn?');
    expect(nigiToday(base).line).toBeNull();
  });
  it('goal done, late at night, nothing due', () => {
    expect(nigiToday({ ...base, todayXp: 100 }).line).toBe('Goal done today.');
    expect(nigiToday({ ...base, hour: 23 }).line).toBe("Studying late? I'll keep you company.");
    expect(nigiToday({ ...base, dueCount: 0 }).line).toBe('Nothing due. A good time to write a card.');
    expect(nigiToday({ ...base, dueCount: 0, todayXp: 150 }).line).toBe('All done for today. See you tomorrow.');
    expect(nigiToday({ ...base, dueCount: 0, goal: null }).line).toBe('All done for today. See you tomorrow.');
  });
  it('never says "!"', () => {
    for (const v of [true, false]) {
      const l = nigiToday({ ...base, firstMeeting: v, decks: v ? 0 : 2 }).line ?? '';
      expect(l).not.toContain('!');
    }
  });
});

describe('subjects and New deck (D90)', () => {
  it('lists the subjects without a deck yet, ignoring case and spaces', () => {
    expect(subjectsWithoutDeck(['Biology', 'Maths', 'German'], [' biology ', 'Chem'])).toEqual(['Maths', 'German']);
  });
  it('checks the list rules', () => {
    expect(isValidSubjectList([])).toBe(true);
    expect(isValidSubjectList(['ok'])).toBe(true);
    expect(isValidSubjectList(['x'.repeat(41)])).toBe(false);
  });
});

describe("the Subjects step's chips and Nigi's lines (back in R-G, D177)", () => {
  it('offers the twelve chips in order', () => {
    expect(SUBJECT_CHIPS).toHaveLength(12);
    expect(SUBJECT_CHIPS[0]).toBe('Biology');
    expect(SUBJECT_CHIPS[11]).toBe('Computer science');
  });
  it('keeps a typed subject trimmed with single spaces, and compares ignoring case', () => {
    expect(cleanSubject('  Marine   biology ')).toBe('Marine biology');
    expect(sameSubject('german', 'German')).toBe(true);
  });
  it('has a line for known subjects and none for others; the other lines never echo the typed text', () => {
    expect(subjectLine(' maths ')).toBe('Maths. Rules and definitions stick well on cards.');
    expect(subjectLine('German')).toBe('German. Long words, short cards.');
    expect(subjectLine('Astrophysics')).toBeNull();
    for (const l of [...OTHER_LINES, MANY_LINE]) expect(l).not.toMatch(/!/);
  });
});
