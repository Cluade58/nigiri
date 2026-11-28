// J18, R-D1 (D148, D149, D150; mockups/r-d1-plan.md §7 RD1-1 to RD1-3): card status labels in a real browser with
// IndexedDB. The cards come in through Restore (the app's own path), built here with the real ts-fsrs 6.0.0 so the
// stored values are exact: a Relearning card whose only Again is 30 days old (Missed needs the full history), Review
// cards with scheduledDays 20.999 (Young) and 21 (Mature), a New card and a set-aside card.
import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { Rating } from 'ts-fsrs';
import { checkBackup } from '../src/lib/backup';
import { createScheduler, newCardFields, reviewCard, SCHEDULER_STAMP, type Grade, type SchedFields } from '../src/lib/scheduler';
import { GUARD_WAIT_MS, MONDAY_10AM, countRecords, installClock, rate, readAllStores, showAnswer } from './helpers';

const NBSP = ' ';
const DAY = 86_400_000;
const NOW = MONDAY_10AM.getTime();
const at = (agoMs: number) => new Date(NOW - agoMs);

type Row = Record<string, unknown>;

/** A backup file (format 2) with one deck and five cards in known states. */
async function labelsBackup(): Promise<string> {
  const s = await createScheduler();
  const deck = { id: 'bio', name: 'Biology', colour: 'green', createdAt: at(200 * DAY) };
  const notes: Row[] = [];
  const cards: Row[] = [];
  const reviews: Row[] = [];
  let n = 0;
  const write = (id: string, front: string, back: string, createdAgo: number, plan: { grade: Grade; ago: number | 'due' }[], edit?: (c: SchedFields) => Partial<SchedFields>, marks: Row = {}) => {
    const createdAt = at(createdAgo);
    notes.push({ id, deckId: deck.id, kind: 'basic', front, back, createdAt });
    let card: SchedFields = newCardFields(s, id, createdAt);
    for (const { grade, ago } of plan) {
      const tap = ago === 'due' ? card.dueAt : at(ago);
      const r = reviewCard(s, card, grade, tap);
      reviews.push({ ...r.revlog, id: `r${String(++n).padStart(3, '0')}`, cardId: id, deckId: deck.id });
      card = r.card;
    }
    if (edit) card = { ...card, ...edit(card) };
    cards.push({ ...card, id, deckId: deck.id, noteId: id, slot: 'fwd', createdAt, suspendedAt: null, flaggedAt: null, suspendedSpans: [], ...marks });
  };
  // Relearning: Good, Good at its due time (Mature), then its only Again, 30 days ago. Due ever since.
  write('c-rel', 'Where does glycolysis happen?', 'In the cytoplasm', 120 * DAY, [
    { grade: Rating.Good, ago: 110 * DAY },
    { grade: Rating.Good, ago: 'due' },
    { grade: Rating.Again, ago: 30 * DAY },
  ]);
  // Review cards with their gap set by hand (LS-19I's stored fixtures), each overdue: 20.999 days and 21 days.
  const gap = (days: number, dueAgo: number) => (): Partial<SchedFields> => ({ scheduledDays: days, lastReviewAt: at(dueAgo + days * DAY), dueAt: at(dueAgo) });
  write('c-young', 'Osmosis', 'Water moving across a membrane', 90 * DAY, [{ grade: Rating.Good, ago: 60 * DAY }], gap(20.999, 4 * DAY));
  write('c-mature', 'Cristae', 'The folds of the inner membrane', 90 * DAY, [{ grade: Rating.Good, ago: 60 * DAY }], gap(21, 3 * DAY));
  write('c-new', 'ATP synthase', 'The enzyme that makes ATP', 10 * DAY, []);
  // Set aside: a Young card that isn't in the bar.
  write('c-aside', 'NADH', 'Carries electrons', 90 * DAY, [{ grade: Rating.Good, ago: 2 * DAY }], undefined, { suspendedAt: at(DAY) });
  const file = {
    app: 'nigiri',
    format: 2,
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
  return text;
}

async function restore(page: Page, path: string) {
  await page.goto('./#/settings');
  await page.locator('input[type="file"]').setInputFiles(path);
  const dialog = page.getByRole('dialog', { name: 'Replace everything in this browser?' });
  await dialog.getByRole('button', { name: 'Replace everything' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Restored.' })).toHaveText('Restored. 1 deck and 5 cards.');
}

const row = (page: Page) => page.locator('.stage-row');
const info = (page: Page) => page.locator('.stage-row').getByRole('button', { name: /^About / });
const keysGroup = (page: Page) => page.getByRole('group', { name: 'How well did you know it?' });

type Probe = { __blockReviewsOf?: string | null; __blockedReads?: number };

/**
 * CR-19L F3: a switch that makes every read of one card's reviews by the reviews' cardId index fail. Review's one-card
 * re-read of a label (lastRatings by cardIds) goes through that index, so while the switch is on, a card's Missed
 * label can only come from what Review keeps in memory. Counts the reads it refused.
 */
async function installReviewReadBlock(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Probe;
    const hits = (index: IDBIndex, arg: unknown) => {
      const id = w.__blockReviewsOf;
      if (!id || index.objectStore.name !== 'reviews' || index.name !== 'cardId') return false;
      // Dexie passes a key range, or (IndexedDB 3) an options object holding it.
      const query = arg instanceof IDBKeyRange ? arg : arg && typeof arg === 'object' && 'query' in arg ? (arg as { query: unknown }).query : arg;
      return query instanceof IDBKeyRange ? query.includes(id) : query === id;
    };
    for (const method of ['get', 'getAll', 'getAllKeys', 'getKey', 'count', 'openCursor', 'openKeyCursor'] as const) {
      const original = IDBIndex.prototype[method] as (...args: unknown[]) => IDBRequest;
      Object.defineProperty(IDBIndex.prototype, method, {
        configurable: true,
        writable: true,
        value(this: IDBIndex, ...args: unknown[]) {
          if (hits(this, args[0])) {
            w.__blockedReads = (w.__blockedReads ?? 0) + 1;
            throw new DOMException('Blocked by the test', 'UnknownError');
          }
          return original.apply(this, args);
        },
      });
    }
  });
}
const blockReviewsOf = (page: Page, cardId: string | null) => page.evaluate((id) => void ((window as unknown as Probe).__blockReviewsOf = id), cardId);
const blockedReads = (page: Page) => page.evaluate(() => (window as unknown as Probe).__blockedReads ?? 0);

test('J18 RD1-1 to RD1-3: labels in Review (full history, the info sheet blocks the keys, Undo brings Missed back) and the five-stage bars', async ({ page }, testInfo) => {
  await installClock(page, MONDAY_10AM);
  await installReviewReadBlock(page);
  const path = testInfo.outputPath('labels.json');
  writeFileSync(path, await labelsBackup());
  await page.goto('./#/');
  await restore(page, path);

  // RD1-3: the deck cover's bar and key in the agreed order; set-aside cards counted apart; "solid" nowhere.
  await page.goto('./#/deck/bio');
  const cover = page.locator('.cover-stages');
  await expect(cover.locator('.meter > span')).toHaveCount(4);
  expect(await cover.locator('.meter > span').evaluateAll((els) => els.map((e) => e.className))).toEqual(['is-mature', 'is-young', 'is-relearning', 'is-new']);
  await expect(cover.locator('.stage-key')).toHaveText(`1${NBSP}mature, 1${NBSP}young, 1${NBSP}relearning, 1${NBSP}new`);
  await expect(page.locator('.deck-cover .counts')).toContainText(`5${NBSP}cards`);
  await expect(page.locator('.deck-cover .counts')).toContainText(`1${NBSP}set${NBSP}aside`);
  expect((await page.locator('body').innerText()).toLowerCase()).not.toContain('solid');

  await page.goto('./#/decks');
  await expect(page.locator('.decks .sub').first()).toHaveText(`5${NBSP}cards: 1${NBSP}mature, 1${NBSP}young, 1${NBSP}relearning, 1${NBSP}new, 1${NBSP}set${NBSP}aside`);
  expect((await page.locator('body').innerText()).toLowerCase()).not.toContain('solid');

  await page.goto('./#/');
  // Today: the same words, for screen readers only.
  await expect(page.getByRole('region', { name: 'Decks' }).locator('.sr-only').filter({ hasText: 'mature' })).toHaveText(
    `, 1${NBSP}mature, 1${NBSP}young, 1${NBSP}relearning, 1${NBSP}new, 1${NBSP}set${NBSP}aside`,
  );
  expect((await page.locator('body').innerText()).toLowerCase()).not.toContain('solid');

  // RD1-2: the Relearning card first (most overdue), both labels before Show answer. Its only Again is 30 days old:
  // older than the snapshot's 7 days, so Missed comes from the full history.
  await page.goto('./#/deck/bio/review');
  await expect(page.getByRole('heading', { level: 1, name: 'Where does glycolysis happen?' })).toBeVisible();
  await expect(row(page)).toContainText('Relearning');
  await expect(row(page)).toContainText('Missed last time');
  await expect(info(page)).toHaveAccessibleName('About Relearning and Missed last time');
  await expect(info(page)).toHaveAttribute('aria-haspopup', 'dialog');
  // Reading order: the band, the row, then the question.
  const order = await page.locator('.rcard').evaluate((card) => {
    const band = card.querySelector('.rcard-band')!;
    const r = card.querySelector('.stage-row')!;
    const q = card.querySelector('h1')!;
    return [band.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING, r.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING];
  });
  expect(order.every((x) => x !== 0)).toBe(true);
  // The hit area is 48×48 (the brief's 48px), at 390 and at 320.
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
    // The layout box (the card's arrival animation scales it for 220 ms), and nothing in the card clips it.
    const size = await info(page).evaluate((el) => {
      const body = el.closest('.rcard-body')!.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight, inside: r.top >= body.top && r.right <= body.right };
    });
    expect(size).toEqual({ w: 48, h: 48, inside: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });

  // The info sheet: opening it reveals, rates and saves nothing; Space and 1–4 do nothing while it's open.
  const reviewsBefore = await countRecords(page, 'reviews');
  await page.waitForTimeout(GUARD_WAIT_MS);
  await info(page).click();
  const sheet = page.getByRole('dialog', { name: 'Relearning' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading', { name: 'Relearning' })).toBeFocused();
  await expect(sheet).toContainText('You knew this card, then missed it. It comes back soon, then at longer gaps again.');
  await expect(sheet).toContainText('You chose Again the last time you reviewed this card.');
  await expect(sheet.locator('.info-facts')).toContainText('Last review');
  await expect(sheet.locator('.info-facts')).toContainText('Oct 10, ');
  await expect(sheet.locator('.info-facts')).toContainText(`Gap set last time1${NBSP}min`);
  await expect(sheet.locator('.info-facts')).toContainText('Next reviewDue now');
  const legend = sheet.getByRole('button', { name: 'What the labels mean' });
  await expect(legend).toHaveAttribute('aria-expanded', 'false');
  await legend.click();
  await expect(legend).toHaveAttribute('aria-expanded', 'true');
  expect(await sheet.locator('.legend-word').allTextContents()).toEqual(['Mature', 'Young', 'Learning', 'Relearning', 'New']);
  await expect(sheet.locator('li.is-this')).toHaveText('Relearning Missed after you knew it. Comes back soon. This card');
  await sheet.getByRole('heading', { name: 'Relearning' }).focus();
  for (const key of ['Space', '1', '2', '3', '4']) await page.keyboard.press(key);
  await expect(sheet).toBeVisible();
  // Escape closes it, and focus goes back to (i). The answer is still hidden and nothing was saved.
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(info(page)).toBeFocused();
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'How well did you know it?' })).toHaveCount(0);
  expect(await countRecords(page, 'reviews')).toBe(reviewsBefore);

  // After Show answer the row is the same; with the sheet open, 1–4 still do nothing. The legend starts closed again.
  await showAnswer(page);
  await expect(row(page)).toContainText('Missed last time');
  await info(page).click();
  await expect(sheet.getByRole('button', { name: 'What the labels mean' })).toHaveAttribute('aria-expanded', 'false');
  for (const key of ['1', '2', '3', '4']) await page.keyboard.press(key);
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();
  await expect(info(page)).toBeFocused();
  expect(await countRecords(page, 'reviews')).toBe(reviewsBefore);

  // Good clears Missed; Undo brings the card back with Missed.
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { level: 1, name: 'Osmosis' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(reviewsBefore + 1);
  // CR-19L F3 (D149): Missed comes back from Review's undo record (the previous latest rating it kept), not from a
  // re-read. Every read of this card's reviews by card now fails, so a label that waited for the one-card re-read
  // would show no flag; and none is needed (no read was refused).
  await blockReviewsOf(page, 'c-rel');
  await page.getByRole('button', { name: 'Undo Good rating' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Where does glycolysis happen?' })).toBeVisible();
  await expect(row(page)).toContainText('Relearning');
  await expect(row(page)).toContainText('Missed last time');
  await expect(info(page)).toHaveAccessibleName('About Relearning and Missed last time');
  await page.waitForTimeout(300);
  await expect(row(page)).toContainText('Missed last time');
  expect(await blockedReads(page)).toBe(0);
  await blockReviewsOf(page, null);
  expect(await countRecords(page, 'reviews')).toBe(reviewsBefore);

  // RD1-1 in the browser: stored scheduledDays 20.999 shows Young, 21 shows Mature; neither is Missed.
  await showAnswer(page);
  await rate(page, 'Again');
  await expect(page.getByRole('heading', { level: 1, name: 'Osmosis' })).toBeVisible();
  await expect(row(page).locator('.stage-pill')).toHaveText('Young');
  await expect(row(page)).not.toContainText('Missed');
  await expect(info(page)).toHaveAccessibleName('About Young');
  await showAnswer(page);
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { level: 1, name: 'Cristae' })).toBeVisible();
  await expect(row(page).locator('.stage-pill')).toHaveText('Mature');
  await info(page).click();
  await expect(page.getByRole('dialog', { name: 'Mature' })).toContainText('You remembered this card last time. Its next gap is 21 days or more, and it still comes back.');
  await expect(page.getByRole('dialog', { name: 'Mature' }).locator('.info-facts')).toContainText(`Gap set last timeabout 21${NBSP}days`);
  await page.keyboard.press('Escape');
  await showAnswer(page);
  await rate(page, 'Good');
  // Then the New card: no flag, no gap row.
  await expect(page.getByRole('heading', { level: 1, name: 'ATP synthase' })).toBeVisible();
  await expect(row(page).locator('.stage-pill')).toHaveText('New');
  await info(page).click();
  await expect(page.getByRole('dialog', { name: 'New' }).locator('.info-facts')).not.toContainText('Gap set last time');
  await expect(page.getByRole('dialog', { name: 'New' }).locator('.info-facts')).toContainText('Last reviewNot studied yet');
  await page.keyboard.press('Escape');
  // The Relearning card rated Again a moment ago comes back after its minute with Missed (the map follows each save).
  await showAnswer(page);
  await rate(page, 'Good');
  await page.clock.runFor(61_000);
  await expect(page.getByRole('heading', { level: 1, name: 'Where does glycolysis happen?' })).toBeVisible({ timeout: 15_000 });
  await expect(row(page)).toContainText('Missed last time');
  // The info sheet's "Last review" is today now (date and time for a Relearning card).
  await info(page).click();
  await expect(page.getByRole('dialog', { name: 'Relearning' }).locator('.info-facts')).toContainText('Last reviewToday, ');
});

test('J18 RD1-2 keys (CR-19L F1): Space and Enter on (i) open its sheet and show nothing; Space on Show answer and on the card body still shows the answer; 1–4 still rate', async ({ page }, testInfo) => {
  await installClock(page, MONDAY_10AM);
  const path = testInfo.outputPath('labels.json');
  writeFileSync(path, await labelsBackup());
  await page.goto('./#/');
  await restore(page, path);
  await page.goto('./#/deck/bio/review');
  await expect(page.getByRole('heading', { level: 1, name: 'Where does glycolysis happen?' })).toBeVisible();
  const reviewsBefore = await countRecords(page, 'reviews');
  const sheet = page.getByRole('dialog', { name: 'Relearning' });
  const show = page.getByRole('button', { name: 'Show answer' });
  await page.waitForTimeout(GUARD_WAIT_MS);

  // Tab to (i), as a keyboard user would.
  for (let i = 0; i < 8 && !(await info(page).evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(info(page)).toBeFocused();
  /** The key opens the sheet, the answer stays hidden and nothing is saved; Escape closes it and focus is on (i) again. */
  const opensSheet = async (key: string) => {
    await page.keyboard.press(key);
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('heading', { name: 'Relearning' })).toBeFocused();
    // Show answer is still there behind the sheet (inert), not pressed.
    await expect(page.locator('.slot button', { hasText: 'Show answer' })).toHaveCount(1);
    await expect(keysGroup(page)).toHaveCount(0);
    await expect(page.locator('.rcard .answer')).toHaveCount(0);
    expect(await countRecords(page, 'reviews')).toBe(reviewsBefore);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(info(page)).toBeFocused();
  };
  await opensSheet('Space');
  // Again from the focus Escape gave back, then Enter.
  await opensSheet('Space');
  await opensSheet('Enter');
  // On (i), 1–4 are the button's (nothing), as on ⋯.
  for (const key of ['1', '2', '3', '4']) await page.keyboard.press(key);
  await expect(sheet).toBeHidden();
  await expect(keysGroup(page)).toHaveCount(0);

  // Space on the card body (it scrolls at 320×380, so it's a focusable region) still shows the answer; then 3 rates.
  await page.setViewportSize({ width: 320, height: 380 });
  const body = page.getByRole('region', { name: 'Card' });
  await expect(body).toHaveAttribute('tabindex', '0');
  await body.focus();
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.keyboard.press('Space');
  await expect(keysGroup(page)).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(reviewsBefore);
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.keyboard.press('3');
  await expect(page.getByRole('heading', { level: 1, name: 'Osmosis' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(reviewsBefore + 1);

  // Space on Show answer still shows the answer (focus is there after the rating); then 4 rates.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(show).toBeFocused();
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.keyboard.press('Space');
  await expect(keysGroup(page)).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(reviewsBefore + 1);
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.keyboard.press('4');
  await expect(page.getByRole('heading', { level: 1, name: 'Cristae' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(reviewsBefore + 2);
  const ratings = ((await readAllStores(page)).reviews as Row[]).filter((r) => (r.reviewTime as string) >= new Date(NOW).toISOString()).map((r) => r.rating);
  expect(ratings.sort()).toEqual([3, 4]);
});
