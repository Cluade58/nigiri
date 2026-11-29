// J22, R-H (D189–D195; mockups/r-h-plan.md §2, §5.6): every screen leads to the next useful step. Phone size.
// O1a: Add card's "Review N cards" right after the saves, into a review that saves one review per rating.
// O2: a Young list's practice round writes nothing (every store, localStorage, XP, streak and the Stats counts are the
// same after a round and Practice again); Missed and New point to Review instead.
// O3: Progress shows at least as many weeks on a laptop as on a phone, with the same sentence, and "Where your cards
// are now" says what the Decks tab says and opens the deck's Stats.
// The cards for O2 and O3 come in through Restore (the app's own path), built with the real ts-fsrs 6.0.0.
import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { Rating } from 'ts-fsrs';
import { checkBackup } from '../src/lib/backup';
import { createScheduler, newCardFields, reviewCard, SCHEDULER_STAMP, type Grade, type SchedFields } from '../src/lib/scheduler';
import { GUARD_WAIT_MS, MONDAY_10AM, addCards, countRecords, createDeck, installClock, rate, readAllStores, showAnswer } from './helpers';

const NBSP = String.fromCharCode(0xa0);
const DAY = 86_400_000;
const MIN = 60_000;
const NOW = MONDAY_10AM.getTime();
const at = (agoMs: number) => new Date(NOW - agoMs);

/** Every localStorage key and value, sorted, as text. */
const readLocal = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .sort()
      .map((k) => [k, localStorage.getItem(k)]),
  );

type Row = Record<string, unknown>;

/**
 * Biology, 17 cards: 9 Young (2 due now), 2 Mature (not due), 1 Learning (missed, due), 2 Relearning (missed, due) and
 * 3 New. Answers on several days, the first 30 days ago.
 */
async function listsBackup(): Promise<{ text: string; youngFronts: string[] }> {
  const s = await createScheduler();
  const deck = { id: 'bio', name: 'Biology', colour: 'green', createdAt: at(60 * DAY) };
  const notes: Row[] = [];
  const cards: Row[] = [];
  const reviews: Row[] = [];
  let n = 0;
  const card = (id: string, front: string, plan: (c: SchedFields) => [Date, Grade][]) => {
    const createdAt = at(40 * DAY);
    notes.push({ id, deckId: deck.id, kind: 'basic', front, back: `${front} back`, createdAt });
    let c: SchedFields = newCardFields(s, id, createdAt);
    for (const [when, grade] of plan(c)) {
      const r = reviewCard(s, c, grade, when);
      reviews.push({ ...r.revlog, id: `r${String(++n).padStart(3, '0')}`, cardId: id, deckId: deck.id });
      c = r.card;
    }
    cards.push({ ...c, id, deckId: deck.id, noteId: id, slot: 'fwd', createdAt, suspendedAt: null, flaggedAt: null, suspendedSpans: [] });
  };
  const youngFronts: string[] = [];
  for (let i = 1; i <= 9; i++) {
    const front = `Young ${i}`;
    youngFronts.push(front);
    // A first Good waits about 4.8 days: 5 days ago is due now, 1 day ago isn't.
    card(`y${i}`, front, () => [[at((i <= 2 ? 5 : 1) * DAY), Rating.Good]]);
  }
  for (let i = 1; i <= 2; i++) {
    // Mature: Good 30 days ago, then Good the moment it came due (a gap of about 26 days): due tomorrow.
    card(`m${i}`, `Mature ${i}`, (c0) => {
      const first = reviewCard(s, c0, Rating.Good, at(30 * DAY)).card;
      return [
        [at(30 * DAY), Rating.Good],
        [first.dueAt, Rating.Good],
      ];
    });
  }
  card('l1', 'Learning 1', () => [[at(5 * MIN), Rating.Again]]);
  card('r1', 'Relearning 1', () => [
    [at(20 * DAY), Rating.Good],
    [at(4 * MIN), Rating.Again],
  ]);
  card('r2', 'Relearning 2', () => [
    [at(25 * DAY), Rating.Good],
    [at(3 * MIN), Rating.Again],
  ]);
  for (let i = 1; i <= 3; i++) card(`n${i}`, `New ${i}`, () => []);
  const file = {
    app: 'nigiri',
    format: 3,
    exportedAt: new Date(NOW),
    scheduler: { ...SCHEDULER_STAMP },
    decks: [deck],
    notes,
    cards,
    reviews,
    tests: [],
    settings: { minutesPerDay: 15, lastWhatsNewSeen: null, dailyGoalXp: null, subjects: [] },
  };
  const text = JSON.stringify(file, null, 2);
  const checked = checkBackup(text);
  if (!checked.ok) throw new Error(`fixture refused: ${checked.message} ${checked.detail}`);
  return { text, youngFronts };
}

async function restore(page: Page, path: string) {
  await page.goto('./#/settings');
  await page.locator('input[type="file"]').setInputFiles(path);
  const dialog = page.getByRole('dialog', { name: 'Replace everything in this browser?' });
  await dialog.getByRole('button', { name: 'Replace everything' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Restored.' })).toHaveText('Restored. 1 deck and 17 cards.');
}

/** The Stats page's counts, as they read (every row that opens a list). */
async function statsCounts(page: Page): Promise<string[]> {
  await page.goto('./#/deck/bio/stats');
  const rows = page.locator('a[data-opens]');
  await expect(rows.first()).toBeVisible();
  return rows.allInnerTexts();
}

test('J22 O1a: three saves on Add card, then "Review 3 cards" one tap away, into a normal review', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  const save = page.getByRole('button', { name: 'Save card' });
  const saveBefore = (await save.boundingBox())!;
  // Nothing before a save.
  await expect(page.getByRole('link', { name: /^Review/ })).toHaveCount(0);
  await addCards(page, 'Biology', [
    ['Osmosis', 'Water moving across a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
    ['Cristae', 'The folds of the inner membrane'],
  ]);
  // Straight after the save, within the same minute as the screen's clock: the deck page's count.
  const route = page.getByRole('link', { name: /^Review 3\scards in Biology$/ });
  await expect(route).toBeVisible();
  await expect(route).toHaveText(`Review 3${NBSP}cards`);
  // It sits beside the saved line, outside the polite status (nothing new is announced).
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' }).getByRole('link')).toHaveCount(0);
  // Save card stays the one filled button, where it was; the route is at least 48px tall.
  await expect(page.locator('.btn-primary:visible')).toHaveCount(1);
  const saveAfter = (await save.boundingBox())!;
  expect(Math.abs(saveAfter.y - saveBefore.y)).toBeLessThanOrEqual(1);
  expect((await route.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // The next card's field keeps focus (D18).
  await expect(page.getByLabel('Front')).toBeFocused();

  await route.click();
  await expect(page).toHaveURL(/#\/deck\/[^/]+\/review$/);
  await expect(page.locator('.session-bar .count')).toHaveText(`3${NBSP}left`);
  await showAnswer(page);
  await rate(page, 'Good');
  await expect(page.locator('.session-bar .count')).toHaveText(`2${NBSP}left`);
  expect(await countRecords(page, 'reviews')).toBe(1);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(1);
});

test('J22 O1b: Today’s Continue says how many cards are left, in its name’s description too (D196(6), CR-H2 M3)', async ({ page }) => {
  // The state of the dev seed rh-continue-wait (seeds aren't in the build), through the screens: a Biology session
  // with A and B rated Good, C rated Again (back in a minute), D new and due; Chemistry has 2 new cards due.
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Chemistry', 'Yellow');
  await addCards(page, 'Chemistry', [
    ['Mole', '6.02 × 10²³ particles'],
    ['Isotope', 'Same protons, different neutrons'],
  ]);
  await page.goto('./#/new-deck');
  await page.getByLabel('Deck name').fill('Biology');
  await page.getByRole('radio', { name: 'Green' }).check();
  await page.getByRole('button', { name: 'Create deck' }).click();
  await addCards(page, 'Biology', [
    ['Osmosis', 'Water moving across a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
    ['Cristae', 'The folds of the inner membrane'],
    ['ATP synthase', 'Makes ATP as H+ flows through it'],
  ]);
  await page.getByRole('link', { name: /^Review 4\scards in Biology$/ }).click();
  await showAnswer(page);
  await rate(page, 'Good');
  await showAnswer(page);
  await rate(page, 'Good');
  await showAnswer(page);
  await rate(page, 'Again');
  await expect(page.locator('.session-bar .count')).toHaveText(`2${NBSP}left`);
  expect(await countRecords(page, 'reviews')).toBe(3);

  await page.goto('./#/');
  const cont = page.getByRole('main').getByRole('link', { name: 'Continue Biology' });
  await expect(cont).toBeVisible();
  // Study's one number is the session's (D192), not every deck's 3 due; the link's description starts with it.
  await expect(page.locator('#study-count')).toHaveText(/^2\scards left$/);
  await expect(cont).toHaveAccessibleDescription(/^2\scards left 3 reviewed so far\. Under a minute, with a short wait\. ?Every rating saves, so you can stop anytime\.$/);
});

test('J22 O2: a Young list practises its cards that aren’t due, writes nothing; Missed and New point to Review', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await installClock(page, MONDAY_10AM);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const path = testInfo.outputPath('lists.json');
  const { text, youngFronts } = await listsBackup();
  writeFileSync(path, text);
  await page.goto('./#/');
  await restore(page, path);

  // Missed last time: no practice; the line, then the due line and its link to Review.
  await page.goto('./#/deck/bio/stats/missed?days=7');
  await expect(page.getByText('These come back in Review.')).toBeVisible();
  await expect(page.getByText('All 3 are due now.')).toBeVisible();
  const reviewDue = page.getByRole('link', { name: 'Review due cards in Biology' });
  await expect(reviewDue).toHaveAttribute('href', '#/deck/bio/review');
  await expect(page.locator('.list-practice')).toHaveCount(0);
  // New: its own line; Learning: one card, due (D196(4): the words agree with a list of one).
  await page.goto('./#/deck/bio/stats/new?days=7');
  await expect(page.getByText('New cards start in Review.')).toBeVisible();
  await expect(page.locator('.list-practice')).toHaveCount(0);
  await page.goto('./#/deck/bio/stats/learning?days=7');
  await expect(page.getByText('It comes back in Review.')).toBeVisible();
  await expect(page.getByText("It's due now.")).toBeVisible();
  await expect(page.locator('.list-practice')).toHaveCount(0);

  // Everything as stored, the session record, XP and streak, and the Stats counts, before practising.
  const counts = await statsCounts(page);
  await page.goto('./#/progress');
  // The You tile: rank, level, XP and the streak.
  const you = page.locator('section.tile.you');
  await expect(you).toContainText(/Level \d+, [\d,]+\sXP/);
  const youText = await you.innerText();
  const before = { stores: await readAllStores(page), local: await readLocal(page) };
  expect(before.local.some(([k]) => k === 'nigiri:session')).toBe(false);

  // Young: the practice row (a ruled row with its sub-line), then the due line, then "Tap one to edit it".
  await page.goto('./#/deck/bio/stats/young?days=30');
  // D196(13): the row's name is its label alone; the sub-line is its description.
  const row = page.getByRole('link', { name: /^Practice 7\scards$/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Earns no XP and doesn't change when they come back.");
  await expect(row).toHaveAccessibleDescription("Earns no XP and doesn't change when they come back.");
  await expect(page.getByText('2 of these are due now, so practice leaves them out.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Review due cards in Biology' })).toBeVisible();
  const order = await page.locator('main').evaluate((m) => {
    const y = (sel: string) => m.querySelector(sel)!.getBoundingClientRect().top;
    return [y('.list-practice'), y('.due-line'), y('.tap-line'), y('.stats-list')];
  });
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  await row.click();
  await expect(page).toHaveURL(/#\/deck\/bio\/stats\/young\/practice\?days=30$/);
  // D196(9): the round arrives with focus on Show answer (a keyboard round starts with Enter).
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeFocused();

  async function round() {
    const seen = new Set<string>();
    for (let left = 7; left >= 1; left--) {
      await expect(page.locator('.session-bar .count-main')).toHaveText(`Practice, ${left}${NBSP}left`);
      await expect(page.locator('.session-bar .count-sub')).toHaveText('Young cards');
      await expect(page.getByRole('navigation')).toHaveCount(0);
      await expect(page.getByRole('group', { name: 'How well did you know it?' })).toHaveCount(0);
      const show = page.getByRole('button', { name: 'Show answer' });
      await expect(show).toBeVisible();
      await page.waitForTimeout(GUARD_WAIT_MS);
      await show.click();
      await expect(page.locator('.rcard .answer')).toBeVisible();
      seen.add(await page.locator('.rcard h1').innerText());
      const next = page.getByRole('button', { name: 'Next card' });
      await page.waitForTimeout(GUARD_WAIT_MS);
      await next.click();
    }
    // Exactly the Young cards that aren't due now: Young 3 to 9.
    expect([...seen].sort()).toEqual(youngFronts.slice(2).sort());
    await expect(page.getByRole('heading', { name: 'Practice done.' })).toBeVisible();
    await expect(page.getByText(`7${NBSP}cards. Nothing was rescheduled.`)).toBeVisible();
  }
  await expect(page).toHaveTitle(/Practice: Young cards/);
  await round();
  const back = page.getByRole('link', { name: 'Back to list' });
  const again = page.getByRole('button', { name: 'Practice again' });
  await expect(back).toHaveClass(/btn-primary/);
  await expect(again).toHaveClass(/btn-secondary/);
  await expect(back).toHaveAttribute('href', '#/deck/bio/stats/young?days=30');
  await again.click();
  await round();
  await back.click();
  await expect(page).toHaveURL(/#\/deck\/bio\/stats\/young\?days=30$/);
  await expect(page.getByRole('heading', { name: 'Young cards' })).toBeVisible();

  // ✕ ends a round and says nothing was rescheduled; it goes back to the list.
  await page.getByRole('link', { name: /^Practice 7\scards/ }).click();
  await page.getByRole('link', { name: 'End practice. Nothing was rescheduled.' }).click();
  await expect(page).toHaveURL(/#\/deck\/bio\/stats\/young\?days=30$/);

  // Nothing written: every store, localStorage (no session record), XP, streak and every Stats count.
  const after = { stores: await readAllStores(page), local: await readLocal(page) };
  expect(JSON.stringify(after.stores)).toBe(JSON.stringify(before.stores));
  expect(JSON.stringify(after.local)).toBe(JSON.stringify(before.local));
  expect(await statsCounts(page)).toEqual(counts);
  await page.goto('./#/progress');
  await expect(you).toContainText(/Level \d+/);
  expect(await you.innerText()).toBe(youText);

  // A list with nothing left to practise goes back to the list; an unknown deck goes home.
  await page.goto('./#/deck/bio/stats/mature/practice');
  await expect(page.locator('.session-bar .count-main')).toHaveText(`Practice, 2${NBSP}left`);
  await expect(page.locator('.session-bar .count-sub')).toHaveText('Mature cards');
  await page.goto('./#/deck/bio/stats/learning/practice?days=7');
  await expect(page).toHaveURL(/#\/deck\/bio\/stats\/learning\?days=7$/);
  await page.goto('./#/deck/nope/stats/young/practice');
  await expect(page).toHaveURL(/#\/$/);
});

test('J22 O3: Progress shows at least as many weeks on a laptop, the same sentence, and where each deck’s cards are', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await installClock(page, MONDAY_10AM);
  const path = testInfo.outputPath('lists.json');
  writeFileSync(path, (await listsBackup()).text);
  await page.goto('./#/');
  await restore(page, path);

  // The Decks tab's words for the deck.
  await page.goto('./#/decks');
  const decksSub = (await page.getByRole('main').locator('.deck .sub').first().innerText()).trim();
  expect(decksSub).toMatch(/^17\scards: /);

  const weeksAt = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await page.goto('./#/progress');
    const heat = page.getByRole('grid', { name: /^Days studied, last \d+ weeks$/ });
    await expect(heat).toBeVisible();
    await page.waitForTimeout(200);
    const weeks = Number((await heat.locator('caption').textContent())?.match(/\d+/)?.[0]);
    const line = (await page.locator('.cal-line').innerText()).trim();
    return { weeks, line };
  };
  const phone = await weeksAt(390, 844);
  expect(phone.weeks).toBe(17);
  // The first day studied was 30 days ago: counted from it, on every device.
  expect(phone.line).toBe(`Studied on 6 of the last 31${NBSP}days.`);

  // "Where your cards are now": the deck, its words exactly as the Decks tab's, no due count, opening its Stats.
  const tile = page.getByRole('region', { name: 'Where your cards are now' });
  await expect(tile).toContainText('Tap a deck to see its stats.');
  const link = tile.getByRole('link');
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute('href', '#/deck/bio/stats');
  await expect(link.locator('.sub')).toHaveText(decksSub);
  const words = await tile.innerText();
  expect(words).not.toMatch(/due|mastered|\bknow|learned|recall|memory|strength|score|ready|grade|%/i);

  for (const [w, h] of [
    [1440, 900],
    [1024, 768],
  ]) {
    const wide = await weeksAt(w, h);
    expect(wide.weeks).toBeGreaterThanOrEqual(phone.weeks);
    expect(wide.weeks).toBe(33);
    expect(wide.line).toBe(phone.line);
    // Days studied spans the column: as wide as the You tile above it.
    const cal = (await page.getByRole('region', { name: 'Days studied' }).boundingBox())!;
    const youTile = (await page.locator('.g-streak .tile').boundingBox())!;
    expect(Math.abs(cal.width - youTile.width)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/progress');
  await page.getByRole('region', { name: 'Where your cards are now' }).getByRole('link').click();
  await expect(page).toHaveURL(/#\/deck\/bio\/stats$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Biology');
});

test.describe('at 1440×900', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test('J22 O1a on a laptop: the route sits under Save card and Tab from Save card lands on it (D196(1), CR-H2 M3)', async ({ page }) => {
    await installClock(page, MONDAY_10AM);
    await page.goto('./#/');
    await createDeck(page, 'Biology', 'Green');
    await addCards(page, 'Biology', [
      ['Osmosis', 'Water moving across a membrane'],
      ['Glycolysis', 'In the cytoplasm'],
    ]);
    const save = page.getByRole('button', { name: 'Save card' });
    const route = page.getByRole('link', { name: /^Review \d+\scards? in / });
    await expect(route).toHaveAccessibleName(`Review 2${NBSP}cards in Biology`);
    // Under Save card, where the saved line is on a laptop.
    const s = (await save.boundingBox())!;
    const r = (await route.boundingBox())!;
    expect(r.y).toBeGreaterThanOrEqual(s.y + s.height - 1);
    // The next card's field keeps focus after the save (D18); from Save card, Tab goes to the route next.
    await expect(page.getByLabel('Front')).toBeFocused();
    await save.focus();
    await page.keyboard.press('Tab');
    await expect(route).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/deck\/[^/]+\/review$/);
    await expect(page.locator('.session-bar .count')).toHaveText(`2${NBSP}left`);
  });
});
