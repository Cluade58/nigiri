// J21, R-E (D131, D162, D163, D164; mockups/r-e-plan.md): Today's "T2: true bento". On a phone the tiles are one
// column in DOM order Study, Tests, Decks, Streak, Goal + rank; Last 7 days and the 4-week calendar have left Today
// (the streak's 7-day strip instead); the rank row is one link to Progress at least 56px tall; Tab follows §7 and the
// Decks heading starts above the tab bar. From 48em the study column spans grid columns 1–2 and the You column is one
// top-aligned stack (D164): Study and the Streak tile share their top edge, Goal + rank starts 20px under Streak,
// each tile is its own height (the strip 16px under Best), each column's tiles sit 20px apart, and Tab follows §7;
// at 768 column 3 is 240px and the count sits over its full-width button. The decks come in through Restore (the
// app's own path), built here with the real ts-fsrs 6.0.0, as J20 does.
import { writeFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { Rating } from 'ts-fsrs';
import { checkBackup } from '../src/lib/backup';
import { createScheduler, newCardFields, reviewCard, SCHEDULER_STAMP, type Grade, type SchedFields } from '../src/lib/scheduler';
import { RANKS } from '../src/lib/xp';
import { MONDAY_10AM, installClock } from './helpers';

const DAY = 86_400_000;
const NOW = MONDAY_10AM.getTime();
const at = (agoMs: number) => new Date(NOW - agoMs);
const COLOURS = ['green', 'blue', 'pink', 'orange', 'yellow', 'purple'];
const NAMES = [
  'AP Bio unit 4',
  'US History unit 2',
  'Spanish verbs',
  'Gatsby vocab',
  'Chem unit 3',
  'Geometry proofs',
  'French food',
  'World capitals',
  'Physics forces',
  'Art history',
  'Music theory',
  'Latin roots',
];
/** Tests today, tomorrow and in 3 days (Monday 9 November is today). */
const TEST_DAYS = ['2026-11-09', '2026-11-10', '2026-11-12'];

type Row = Record<string, unknown>;

/**
 * A backup with `decks` decks of two cards each (one answered Good 6 days ago, one new: both due), a test on each
 * of the first `tests` decks, a daily goal of 50 XP, and one answer on each of the last 3 days (a 3-day streak,
 * nothing yet today).
 */
async function todayBackup(decks: number, tests: number): Promise<string> {
  const s = await createScheduler();
  const out = { decks: [] as Row[], notes: [] as Row[], cards: [] as Row[], reviews: [] as Row[] };
  let n = 0;
  const card = (deckId: string, id: string, front: string, plan: [number, Grade][]) => {
    const createdAt = at(30 * DAY);
    out.notes.push({ id, deckId, kind: 'basic', front, back: 'Answer', createdAt });
    let c: SchedFields = newCardFields(s, id, createdAt);
    for (const [daysAgo, grade] of plan) {
      const r = reviewCard(s, c, grade, at(daysAgo * DAY));
      out.reviews.push({ ...r.revlog, id: `r${String(++n).padStart(3, '0')}`, cardId: id, deckId });
      c = r.card;
    }
    out.cards.push({ ...c, id, deckId, noteId: id, slot: 'fwd', createdAt, suspendedAt: null, flaggedAt: null, suspendedSpans: [] });
  };
  for (let i = 0; i < decks; i++) {
    const id = `d${String(i + 1).padStart(2, '0')}`;
    out.decks.push({ id, name: NAMES[i], colour: COLOURS[i % COLOURS.length], createdAt: at((40 - i) * DAY) });
    card(id, `${id}-a`, `${NAMES[i]} card 1`, [[6, Rating.Good]]);
    card(id, `${id}-b`, `${NAMES[i]} card 2`, []);
  }
  [1, 2, 3].forEach((d) => card('d01', `streak-${d}`, `Streak card ${d}`, [[d, Rating.Good]]));
  const file = {
    app: 'nigiri',
    format: 3,
    exportedAt: new Date(NOW),
    scheduler: { ...SCHEDULER_STAMP },
    ...out,
    tests: TEST_DAYS.slice(0, tests).map((date, i) => ({ deckId: `d${String(i + 1).padStart(2, '0')}`, date })),
    settings: { minutesPerDay: 120, lastWhatsNewSeen: null, dailyGoalXp: 50, subjects: [] },
  };
  const text = JSON.stringify(file, null, 2);
  const checked = checkBackup(text);
  if (!checked.ok) throw new Error(`fixture refused: ${checked.message} ${checked.detail}`);
  return text;
}

async function restoreToday(page: Page, path: string) {
  await page.goto('./#/settings');
  await page.locator('input[type="file"]').setInputFiles(path);
  const dialog = page.getByRole('dialog', { name: 'Replace everything in this browser?' });
  await dialog.getByRole('button', { name: 'Replace everything' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Restored.' })).toBeVisible();
  await page.goto('./#/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // The tiles that wait on the review history are drawn (the link to Progress is in one of them).
  await expect(page.getByRole('main').locator('a[href="#/progress"]')).toBeVisible();
}

async function setUp(page: Page, testInfo: { outputPath: (name: string) => string }, decks: number, tests: number) {
  await installClock(page, MONDAY_10AM);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const path = testInfo.outputPath(`today-${decks}-${tests}.json`);
  writeFileSync(path, await todayBackup(decks, tests));
  await page.goto('./#/');
  await restoreToday(page, path);
}

/** One focusable thing, as text: its tag, where it goes and its words. */
const keyOf = (l: Locator) =>
  l.evaluate((el) => `${el.tagName}|${el.getAttribute('href') ?? ''}|${(el.textContent ?? '').replace(/\s+/g, ' ').trim()}`);
const keysOf = async (l: Locator) => Promise.all((await l.all()).map(keyOf));
const focusedKey = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement!;
    return `${el.tagName}|${el.getAttribute('href') ?? ''}|${(el.textContent ?? '').replace(/\s+/g, ' ').trim()}`;
  });
const focusInMain = (page: Page) => page.evaluate(() => !!document.activeElement?.closest('main'));

/** The tiles' names in DOM order: each section's labelling heading. */
const tileNames = (page: Page) =>
  page
    .locator('main section.tile')
    .evaluateAll((els) => els.map((el) => (document.getElementById(el.getAttribute('aria-labelledby') ?? '')?.textContent ?? '').replace(/\s+/g, ' ').trim()));

/**
 * A tile's empty space under its content: its bottom edge minus (its lowest child's margin edge + its bottom padding
 * and border). 0 when the tile is its own height; more when the grid stretches it (sr-only children are left out;
 * the rank row's −8px bleed counts as its margin).
 */
const slackOf = (l: Locator) =>
  l.evaluate((el) => {
    const kids = [...el.children].filter((k) => getComputedStyle(k).position !== 'absolute');
    const content = Math.max(...kids.map((k) => k.getBoundingClientRect().bottom + parseFloat(getComputedStyle(k).marginBottom)));
    const cs = getComputedStyle(el);
    return el.getBoundingClientRect().bottom - (content + parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth));
  });

/** The Streak tile's 7-day strip: how far it sits under the Best line (D164: 16px). */
const stripUnderBest = (page: Page) =>
  page
    .getByRole('region', { name: /in a row/ })
    .evaluate((el) => el.querySelector('.week-cal')!.getBoundingClientRect().top - el.querySelector('.st-best')!.getBoundingClientRect().bottom);

/**
 * D164's You stack, from 48em: Study and the Streak tile share their top edge, Goal + rank starts 20px under Streak,
 * and Streak, Goal + rank and Study are each their own height (no stretched tile, no hole), the strip 16px under Best.
 */
async function expectYouStack(page: Page, h1: string, rankName: string) {
  const study = page.getByRole('region', { name: h1 });
  const streak = page.getByRole('region', { name: /in a row/ });
  const rank = page.getByRole('region', { name: rankName });
  const [s, k, r] = [(await study.boundingBox())!, (await streak.boundingBox())!, (await rank.boundingBox())!];
  expect(Math.abs(s.y - k.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(r.y - (k.y + k.height + 20))).toBeLessThanOrEqual(1);
  for (const tile of [study, streak, rank]) expect(Math.abs(await slackOf(tile))).toBeLessThanOrEqual(1);
  expect(Math.abs((await stripUnderBest(page)) - 16)).toBeLessThanOrEqual(1);
}

/** Tabs from Today's h1 through `count` stops; returns each stop's key. */
async function tabWalk(page: Page, count: number): Promise<string[]> {
  await page.locator('#today-title').focus();
  const seen: string[] = [];
  for (let i = 0; i < count; i++) {
    await page.keyboard.press('Tab');
    seen.push(await focusedKey(page));
  }
  return seen;
}

test.describe('J21 phone (390×844)', () => {
  test('RE-1, RE-3: tile order, no Last 7 days or calendar, the rank row, and Tab order', async ({ page }, testInfo) => {
    await setUp(page, testInfo, 12, 3);
    const h1 = (await page.getByRole('heading', { level: 1 }).textContent())!.trim();

    // Study, Tests, Decks, Streak, Goal + rank: one column, in DOM order.
    const names = await tileNames(page);
    expect(names.slice(0, 3)).toEqual([h1, 'Tests', 'Decks']);
    expect(names[3]).toMatch(/^3\sdays in a row$/);
    expect(RANKS as readonly string[]).toContain(names[4]);
    expect(names).toHaveLength(5);

    // Last 7 days and the 4-week calendar have left Today; the streak tile has the 7-day strip and its sentence.
    await expect(page.getByRole('heading', { name: 'Last 7 days' })).toHaveCount(0);
    await expect(page.locator('main .wc')).toHaveCount(7);
    const streak = page.getByRole('region', { name: /in a row/ });
    // The last 3 days and 6 days ago (every deck's first answer) are in the last 7 days.
    await expect(streak).toContainText(/Studied on 4 of the last 7\sdays\./);
    await expect(streak).toContainText(/Best: 3\sdays/);

    // The rank row: one link to Progress, at least 56px tall, named rank, level and "See progress".
    const rank = page.getByRole('region', { name: names[4] });
    const rankLink = rank.getByRole('link');
    await expect(rankLink).toHaveCount(1);
    await expect(rankLink).toHaveAttribute('href', '#/progress');
    await expect(rankLink).toHaveAccessibleName(new RegExp(`^${names[4]} Level \\d+, [\\d,]+\\sXP See progress$`));
    expect((await rankLink.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    // The goal ring has its words (nothing answered or written yet today).
    await expect(rank.getByRole('img', { name: 'Daily goal: 0 of 50 XP', exact: true })).toBeVisible();

    // §7 phone: Review → Add card → test rows → New deck → deck rows → rank row → tab bar.
    const study = page.getByRole('region', { name: h1 });
    const expected = [
      ...(await keysOf(study.getByRole('link'))),
      ...(await keysOf(page.getByRole('region', { name: 'Tests' }).getByRole('link'))),
      ...(await keysOf(page.getByRole('region', { name: 'Decks' }).getByRole('link'))),
      await keyOf(rankLink),
      await keyOf(page.getByRole('navigation').getByRole('link').first()),
    ];
    expect(expected[0]).toMatch(/^A\|#\/review\|Review \d+\scards$/);
    expect(expected[1]).toMatch(/Add card$/);
    expect(expected).toHaveLength(2 + 3 + 1 + 12 + 1 + 1);
    expect(await tabWalk(page, expected.length)).toEqual(expected);
  });

  test('RE-1: with 4 decks and no test the Decks heading starts above the tab bar', async ({ page }, testInfo) => {
    await setUp(page, testInfo, 4, 0);
    await expect(page.getByRole('region', { name: 'Tests' })).toHaveCount(0);
    const decks = page.getByRole('heading', { name: 'Decks', exact: true });
    const tabBar = page.getByRole('navigation').last();
    const top = (await decks.boundingBox())!.y;
    expect(top).toBeLessThan((await tabBar.boundingBox())!.y);
  });
});

test.describe('J21 desktop (1440×900)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test('RE-2, RE-3: the study column spans columns 1–2, one top-aligned You stack, no gaps, Tab order', async ({ page }, testInfo) => {
    await setUp(page, testInfo, 12, 3);
    const h1 = (await page.getByRole('heading', { level: 1 }).textContent())!.trim();
    const names = await tileNames(page);
    expect(names[3]).toMatch(/^3\sdays in a row$/);
    const box = async (name: string | RegExp) => (await page.getByRole('region', { name }).boundingBox())!;
    const grid = (await page.locator('main .rails').boundingBox())!;
    const [study, tests, decks, streak, rank] = [await box(h1), await box('Tests'), await box('Decks'), await box(/in a row/), await box(names[4])];

    // Three equal columns 20px apart; Study, Tests and Decks span the first two, Streak and Goal + rank the third.
    const col = (grid.width - 40) / 3;
    for (const t of [study, tests, decks]) {
      expect(Math.abs(t.x - grid.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(t.width - (2 * col + 20))).toBeLessThanOrEqual(1);
    }
    for (const t of [streak, rank]) {
      expect(Math.abs(t.x - (grid.x + 2 * col + 40))).toBeLessThanOrEqual(1);
      expect(Math.abs(t.width - col)).toBeLessThanOrEqual(1);
    }
    // D164: one top-aligned You stack (shared top edge, Goal + rank 20px under Streak, each tile its own height).
    await expectYouStack(page, h1, names[4]);
    // The study column's tiles sit 20px apart, also where the You stack runs past Study: no overlap, no hole.
    expect(rank.y + rank.height).toBeGreaterThan(study.y + study.height);
    expect(Math.abs(tests.y - (study.y + study.height + 20))).toBeLessThanOrEqual(1);
    expect(Math.abs(decks.y - (tests.y + tests.height + 20))).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

    // §7 desktop: sidebar → Review → test rows → New deck → deck rows → rank row, then out of the page's content.
    const rankLink = page.getByRole('region', { name: names[4] }).getByRole('link');
    const expected = [
      ...(await keysOf(page.getByRole('region', { name: h1 }).getByRole('link'))),
      ...(await keysOf(page.getByRole('region', { name: 'Tests' }).getByRole('link'))),
      ...(await keysOf(page.getByRole('region', { name: 'Decks' }).getByRole('link'))),
      await keyOf(rankLink),
    ];
    expect(expected[0]).toMatch(/^A\|#\/review\|Review \d+\scards$/);
    expect(expected).toHaveLength(1 + 3 + 1 + 12 + 1);
    expect(await tabWalk(page, expected.length)).toEqual(expected);
    await page.keyboard.press('Tab');
    expect(await focusInMain(page)).toBe(false);
    // Before Review comes the sidebar, outside the page's content.
    await page.getByRole('main').getByRole('link', { name: /^Review \d+\scards$/ }).focus();
    await page.keyboard.press('Shift+Tab');
    expect(await focusInMain(page)).toBe(false);
  });
});

test.describe('J21 desktop grid at 768×1024 (tab bar)', () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test('RE-2: column 3 is 240px, the count sits over its full-width button, one top-aligned You stack', async ({ page }, testInfo) => {
    // 1 deck, no test, a daily goal: Study and Decks in the study column; Streak, then Goal + rank with its goal row.
    await setUp(page, testInfo, 1, 0);
    await expect(page.getByRole('region', { name: 'Tests' })).toHaveCount(0);
    const h1 = (await page.getByRole('heading', { level: 1 }).textContent())!.trim();
    const names = await tileNames(page);
    expect(names[1]).toBe('Decks');
    expect(names[2]).toMatch(/^3\sdays in a row$/);
    expect(names).toHaveLength(4);
    const box = async (name: string | RegExp) => (await page.getByRole('region', { name }).boundingBox())!;
    const grid = (await page.locator('main .rails').boundingBox())!;
    const [study, decks, streak, rank] = [await box(h1), await box('Decks'), await box(/in a row/), await box(names[3])];

    // Columns 212 / 212 / 240 (minmax(15rem, 1fr)), 20px apart: the study column is 444px, the You column 240px.
    for (const t of [study, decks]) {
      expect(Math.abs(t.x - grid.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(t.width - (grid.width - 240 - 20))).toBeLessThanOrEqual(1);
    }
    for (const t of [streak, rank]) {
      expect(Math.abs(t.x - (grid.x + grid.width - 240))).toBeLessThanOrEqual(1);
      expect(Math.abs(t.width - 240)).toBeLessThanOrEqual(1);
    }

    // The count sits over its button, and the button is as wide as the tile's content.
    const band = page.locator('.study-band');
    const count = (await band.locator('.due-focus').boundingBox())!;
    const button = (await band.getByRole('link', { name: /^Review \d+\scards?$/ }).boundingBox())!;
    const content = await band.evaluate((el) => el.getBoundingClientRect().width);
    expect(button.y).toBeGreaterThanOrEqual(count.y + count.height);
    expect(Math.abs(button.width - content)).toBeLessThanOrEqual(1);

    // D164: one top-aligned You stack; Decks sits 20px under Study (no hole), each tile its own height.
    await expectYouStack(page, h1, names[3]);
    expect(Math.abs(decks.y - (study.y + study.height + 20))).toBeLessThanOrEqual(1);
    expect(Math.abs(await slackOf(page.getByRole('region', { name: 'Decks' })))).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
});
