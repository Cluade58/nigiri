// J20, R-D2 (D158, D159; mockups/r-d2-plan.md §D, RD2-2 to RD2-5): a deck's Stats page in a real browser with
// IndexedDB, on the phone and the desktop projects. The cards come in through Restore (the app's own path), built here
// with the real ts-fsrs 6.0.0: a Reverse note and a 3-blank Cloze note (siblings, each card counted), Basic cards in
// several stages, two set aside (one with answers), answers 1 to 120 days old at 10:00 local time. Every Stats count
// equals the list it opens; Due now is the deck page's Review number; 7 / 30 / 90-day totals agree in the summary, the
// rows by button and the table; an undone rating leaves no trace; and visiting Stats and every list writes nothing.
import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { Rating } from 'ts-fsrs';
import { checkBackup } from '../src/lib/backup';
import { createScheduler, newCardFields, reviewCard, SCHEDULER_STAMP, type Grade, type SchedFields } from '../src/lib/scheduler';
import { GUARD_WAIT_MS, MONDAY_10AM, installClock, rate, readAllStores, showAnswer } from './helpers';

const DAY = 86_400_000;
const NOW = MONDAY_10AM.getTime();
const at = (agoMs: number) => new Date(NOW - agoMs);
const CLOZE = 'The {{c1::mitochondria}} turns {{c2::glucose}} and oxygen into {{c3::ATP}}.';

type Row = Record<string, unknown>;
/** Every answer in the fixture: days ago (whole days, so 10:00 local on that day) and the grade. */
const answers: { cardId: string; daysAgo: number; grade: Grade }[] = [];

async function statsBackup(): Promise<string> {
  const s = await createScheduler();
  const deck = { id: 'bio', name: 'Biology', colour: 'green', createdAt: at(200 * DAY) };
  const notes: Row[] = [];
  const cards: Row[] = [];
  const reviews: Row[] = [];
  let n = 0;
  const note = (id: string, kind: string, front: string, back: string, createdAgo: number) =>
    notes.push({ id, deckId: deck.id, kind, front, back, createdAt: at(createdAgo) });
  const card = (id: string, noteId: string, slot: string, createdAgo: number, plan: [number, Grade][], edit?: (c: SchedFields) => Partial<SchedFields>, marks: Row = {}) => {
    const createdAt = at(createdAgo);
    let c: SchedFields = newCardFields(s, id, createdAt);
    for (const [daysAgo, grade] of plan) {
      const r = reviewCard(s, c, grade, at(daysAgo * DAY));
      reviews.push({ ...r.revlog, id: `r${String(++n).padStart(3, '0')}`, cardId: id, deckId: deck.id });
      answers.push({ cardId: id, daysAgo, grade });
      c = r.card;
    }
    if (edit) c = { ...c, ...edit(c) };
    cards.push({ ...c, id, deckId: deck.id, noteId, slot, createdAt, suspendedAt: null, flaggedAt: null, suspendedSpans: [], ...marks });
  };
  const gap = (days: number, dueAgo: number) => (): Partial<SchedFields> => ({ scheduledDays: days, lastReviewAt: at(dueAgo * DAY + days * DAY), dueAt: at(dueAgo * DAY) });
  // Siblings: Osmosis with Both directions (its reverse card's only answer is Again, yesterday).
  note('osm', 'reverse', 'Osmosis', 'Water moving across a membrane', 100 * DAY);
  card('osm', 'osm', 'fwd', 100 * DAY, [[3, Rating.Good]]);
  card('osm-rev', 'osm', 'rev', 100 * DAY - 1, [[1, Rating.Again]]);
  // A 3-blank Cloze note: c1 missed two days ago, c2 studied, c3 new.
  note('clz', 'cloze', CLOZE, '', 90 * DAY);
  card('clz', 'clz', 'c1', 90 * DAY + 2, [[2, Rating.Again]]);
  card('clz-2', 'clz', 'c2', 90 * DAY + 1, [[25, Rating.Good], [12, Rating.Good]]);
  card('clz-3', 'clz', 'c3', 90 * DAY, []);
  // Basic cards.
  note('mat', 'basic', 'Cristae', 'The folds of the inner membrane', 150 * DAY);
  card('mat', 'mat', 'fwd', 150 * DAY, [[120, Rating.Good], [80, Rating.Good], [60, Rating.Good], [35, Rating.Good]], gap(30, -5));
  note('yng', 'basic', 'NADH', 'Carries electrons', 60 * DAY);
  card('yng', 'yng', 'fwd', 60 * DAY, [[40, Rating.Good], [9, Rating.Hard]], gap(5, 1));
  note('rel', 'basic', 'Where does glycolysis happen?', 'In the cytoplasm', 100 * DAY);
  card('rel', 'rel', 'fwd', 100 * DAY, [[70, Rating.Good], [45, Rating.Good], [5, Rating.Again]]);
  note('old', 'basic', 'Fermentation', 'Makes ATP without oxygen', 100 * DAY);
  card('old', 'old', 'fwd', 100 * DAY, [[88, Rating.Good], [50, Rating.Hard]]);
  note('new', 'basic', 'ATP synthase', 'The enzyme that makes ATP', 5 * DAY);
  card('new', 'new', 'fwd', 5 * DAY, []);
  // Set aside: one with answers (they still count in every answer number), one never answered.
  note('asideA', 'basic', 'Thylakoid', 'A membrane sac in the chloroplast', 30 * DAY);
  card('asideA', 'asideA', 'fwd', 30 * DAY, [[10, Rating.Good], [4, Rating.Easy]], undefined, { suspendedAt: at(2 * DAY) });
  note('asideN', 'basic', 'Rubisco', 'Fixes CO2', 8 * DAY);
  card('asideN', 'asideN', 'fwd', 8 * DAY, [], undefined, { suspendedAt: at(DAY) });
  const file = {
    app: 'nigiri',
    // Format 3 holds Cloze notes (R-C3, D152).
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
  return text;
}

/** The fixture's answers in the last `days` local days (today is day 0): total, by button, different cards. */
function expected(days: number) {
  const within = answers.filter((a) => a.daysAgo < days);
  const byButton = [1, 2, 3, 4].map((g) => within.filter((a) => a.grade === g).length);
  return { answers: within.length, byButton, cards: new Set(within.map((a) => a.cardId)).size };
}

async function restore(page: Page, path: string) {
  await page.goto('./#/settings');
  await page.locator('input[type="file"]').setInputFiles(path);
  const dialog = page.getByRole('dialog', { name: 'Replace everything in this browser?' });
  await dialog.getByRole('button', { name: 'Replace everything' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Restored.' })).toHaveText('Restored. 1 deck and 12 cards.');
}

/** "Mature, 3 cards, 25%" → 3. */
async function countOf(page: Page, slug: string): Promise<number> {
  const text = (await page.locator(`a[data-opens="${slug}"]`).textContent()) ?? '';
  const m = /(\d+) cards?\b/.exec(text);
  if (!m) throw new Error(`no count in ${slug}: ${text}`);
  return Number(m[1]);
}

const summary = (page: Page) => page.getByRole('region', { name: 'Your answers' }).locator('p').first();

test('J20 RD2-2 to RD2-5: Stats counts equal their lists, Due now is the deck page’s number, answers agree in every view, nothing is written', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  answers.length = 0;
  await installClock(page, MONDAY_10AM);
  const path = testInfo.outputPath('stats.json');
  writeFileSync(path, await statsBackup());
  await page.goto('./#/');
  await restore(page, path);

  // An undone rating leaves no answer behind (D126): rate the deck's first due card Good, then Undo.
  await page.goto('./#/deck/bio');
  const reviewButton = page.getByRole('main').getByRole('link', { name: /^Review \d+\scards?$/ });
  const dueOnDeckPage = Number(/(\d+)/.exec((await reviewButton.textContent()) ?? '')![1]);
  await reviewButton.click();
  await showAnswer(page);
  await rate(page, 'Good');
  await page.getByRole('button', { name: 'Undo Good rating' }).click();
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();

  // RD2-5: everything as stored before Stats is opened.
  const before = await readAllStores(page);

  // RD2-2: See stats, the one way in, right after Practice.
  await page.goto('./#/deck/bio');
  await expect(page.getByRole('main').getByRole('link', { name: /^Review \d+\scards?$/ })).toHaveText(`Review ${dueOnDeckPage} cards`);
  const rowLinks = page.locator('.deck-screen > a.row-link');
  await expect(rowLinks).toHaveText([/^Practice all \d+\scards$/, 'See stats']);
  await page.getByRole('link', { name: 'See stats' }).click();
  await expect(page).toHaveURL(/#\/deck\/bio\/stats$/);
  await expect(page).toHaveTitle('Biology: Stats');
  const h1 = page.getByRole('heading', { level: 1 });
  await expect(h1).toHaveText('Biology: Stats');
  await expect(h1).toBeFocused();

  // Five stage rows in D150's order, Total, Set aside apart (no %), Missed in red words, Studied N of M.
  const now = page.getByRole('region', { name: 'Where your cards are now' });
  expect(await now.locator('.stage-sw').evaluateAll((els) => els.map((e) => e.className.replace('stage-sw is-', '')))).toEqual(['mature', 'young', 'learning', 'relearning', 'new']);
  await expect(now).toContainText('Total');
  await expect(page.locator('a[data-opens="set-aside"]')).toContainText('Not in the bar or the total');
  await expect(page.locator('a[data-opens="set-aside"]')).not.toContainText('%');
  // Names read "Set aside, 2 cards", with no space before the hidden comma (D160(11)).
  await expect(page.locator('a[data-opens="set-aside"]')).toHaveAccessibleName('Set aside, 2 cards');
  await expect(page.locator('a[data-opens="mature"]')).toHaveAccessibleName(/^Mature, \d+ cards?, \d+%$/);
  await expect(h1).toHaveAccessibleName('Biology: Stats');
  await expect(page.locator('a[data-opens="missed"] .missed')).toHaveCSS('color', /rgb\(185, 28, 28\)|rgb\(248, 113, 113\)/);
  await expect(page.locator('a[data-opens="missed"]')).toHaveAccessibleName('Missed last time, 3 cards');
  await expect(page.getByRole('region', { name: 'Missed and due' })).toContainText('Studied');
  await expect(page.getByRole('region', { name: 'Missed and due' })).toContainText('8 of 10');

  // R6: Due now is the deck page's Review number.
  expect(await countOf(page, 'due')).toBe(dueOnDeckPage);

  // R2: every count equals the length of the list it opens; Back returns to Stats with focus on that row.
  const slugs = await page.locator('a[data-opens]').evaluateAll((els) => els.map((e) => e.getAttribute('data-opens')!));
  expect(slugs).toEqual(expect.arrayContaining(['set-aside', 'missed', 'due']));
  let stageTotal = 0;
  for (const slug of slugs) {
    const count = await countOf(page, slug);
    if (['mature', 'young', 'learning', 'relearning', 'new'].includes(slug)) stageTotal += count;
    await page.locator(`a[data-opens="${slug}"]`).click();
    await expect(page).toHaveURL(new RegExp(`#/deck/bio/stats/${slug}\\?days=7$`));
    await expect(page.locator('.card-list li')).toHaveCount(count);
    await expect(page.locator('.deck-screen')).toContainText(`${count} ${count === 1 ? 'card' : 'cards'} in Biology.`);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    if (slug === 'due') await expect(page.getByRole('main').getByRole('link', { name: `Review ${count} cards` })).toBeVisible();
    // Siblings: each its own row, its own question.
    if (slug === 'missed') {
      await expect(page.locator('.card-list li .f')).toHaveText(['Water moving across a membrane', 'The […]blank turns glucose and oxygen into ATP.', 'Where does glycolysis happen?']);
      await expect(page.locator('.card-list li').nth(0).locator('.tags')).toContainText('Reverse card');
      await expect(page.locator('.card-list li').nth(1).locator('.tags')).toContainText('Blank 1 of 3');
      await expect(page.locator('.card-list li').nth(0).locator('.stage-pill')).toBeVisible();
    }
    // exact: R-H's practice row on Young and Mature ends "…when they come back."
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await expect(page).toHaveURL(/#\/deck\/bio\/stats(\?days=7)?$/);
    await expect(page.locator(`a[data-opens="${slug}"]`)).toBeFocused();
  }
  // The stages and Set aside cover the deck once: 10 active + 2 set aside = 12 cards (R3).
  expect(stageTotal).toBe(10);
  await expect(now).toContainText(/Total\s*,?\s*10/);

  // RD2-3: 7 / 30 / 90 days: the summary, the rows by button and the table give the same totals, over the full history.
  for (const days of [7, 30, 90] as const) {
    const want = expected(days);
    await page.locator('label').filter({ hasText: new RegExp(`^${days} days$`) }).click();
    // 7 is the default (already chosen: the address keeps no ?days); a change replaces the address's ?days.
    if (days !== 7) await expect(page).toHaveURL(new RegExp(`#/deck/bio/stats[?]days=${days}$`));
    await expect(summary(page)).toHaveText(`${want.answers} answers from ${want.cards} different cards in the last ${days} days.`);
    const byRows = await page.getByRole('region', { name: 'Your answers' }).locator('ul li').evaluateAll((lis) => lis.map((li) => Number(/(\d+) answers?$/.exec(li.textContent ?? '')?.[1])));
    expect(byRows).toEqual(want.byButton);
    // The stage rows never move with the range (R10).
    expect(await countOf(page, 'due')).toBe(dueOnDeckPage);
    await page.getByRole('button', { name: 'Show as a table' }).click();
    const totals = await page.locator('table tbody tr').evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll('td')].map((td) => Number(td.textContent))));
    expect(totals).toHaveLength(days === 90 ? 14 : days);
    const columns = [0, 1, 2, 3].map((b) => totals.reduce((sum, r) => sum + r[b], 0));
    expect(columns).toEqual(want.byButton);
    expect(totals.reduce((sum, r) => sum + r[4], 0)).toBe(want.answers);
    await expect(page.locator('table tbody tr').last().locator('th')).toHaveText(days === 90 ? 'This week (so far), Nov 9' : 'Today (so far)');
    // D161(1): a row's label breaks only between its no-wrap pieces ("(so far)," stays together; a range's "to" leads).
    const heads = page.locator('table tbody th');
    const pieces = async (fromEnd: number) => heads.nth((await heads.count()) - fromEnd).locator('span').allTextContents();
    expect(await pieces(1)).toEqual(days === 90 ? ['This', 'week', '(so far),', 'Nov 9'] : ['Today', '(so far)']);
    expect(await pieces(2)).toEqual(days === 90 ? ['Nov 2', 'to 8'] : ['Sun,', 'Nov 8']);
    await expect(page.locator('table tbody th > span').first()).toHaveCSS('white-space', 'nowrap');
    // D160(5): the table keeps its name; while it fits its box, the box is neither a region nor a Tab stop.
    await expect(page.getByRole('table', { name: `Answers each ${days === 90 ? 'week, last 90' : `day, last ${days}`} days` })).toBeVisible();
    await expect(page.locator('table').locator('xpath=..')).not.toHaveAttribute('role');
    await expect(page.locator('table').locator('xpath=..')).not.toHaveAttribute('tabindex');
    await page.getByRole('button', { name: 'Hide the table' }).click();
  }
  // 90 days are Monday weeks: today is a Monday, so the last week is today alone.
  expect(expected(90).answers).toBe(17);

  // A column picked by keyboard shows its dates and exact counts (7 days: three days back is Friday).
  await page.locator('label').filter({ hasText: /^7 days$/ }).click();
  const readout = page.locator('[data-readout]');
  // D160(3): the visible readout isn't live; one hidden live line says only a person's change, never the mount.
  const live = page.locator('section[aria-labelledby="time-title"] [aria-live]');
  await expect(live).toHaveCount(1);
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await expect(live).toHaveText('');
  expect(await readout.evaluate((el) => el.closest('[aria-live]'))).toBeNull();
  // QA-21A D1: after the columns (one Tab stop), Tab goes straight to Earlier day; Later is off on the last column,
  // so the next stop is Show as a table. No hidden stop inside the chart.
  const pickInput = page.locator('input[type="radio"][name$="-pick"]:checked');
  await pickInput.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Earlier day' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Show as a table' })).toBeFocused();
  await expect(live).toHaveText('');
  await pickInput.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  await expect(readout.locator('p').first()).toHaveText('Fri, Nov 6');
  await expect(readout.locator('p').nth(1)).toHaveText('1 answer: 0 Again, 0 Hard, 1 Good, 0 Easy');
  await expect(live).toHaveText('Fri, Nov 6. 1 answer: 0 Again, 0 Hard, 1 Good, 0 Easy');
  await expect(page.locator('input[type="radio"][name$="-pick"]:checked')).toBeFocused();
  await page.getByRole('button', { name: 'Later day' }).click();
  await expect(readout.locator('p').first()).toHaveText('Sat, Nov 7');
  await expect(readout.locator('p').nth(1)).toHaveText('1 answer: 1 Again, 0 Hard, 0 Good, 0 Easy');
  await expect(live).toHaveText('Sat, Nov 7. 1 answer: 1 Again, 0 Hard, 0 Good, 0 Easy');
  // A re-read (the page shown again) says nothing new and keeps the pick.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(300);
  await expect(readout.locator('p').first()).toHaveText('Sat, Nov 7');
  await expect(live).toHaveText('Sat, Nov 7. 1 answer: 1 Again, 0 Hard, 0 Good, 0 Easy');
  await page.getByRole('button', { name: 'Later day' }).click();
  await expect(readout.locator('p').first()).toHaveText('Sun, Nov 8');
  await expect(readout.locator('p').nth(1)).toHaveText('1 answer: 1 Again, 0 Hard, 0 Good, 0 Easy');
  await page.getByRole('button', { name: 'Later day' }).click();
  await expect(readout.locator('p').first()).toHaveText('Today so far');
  await expect(readout.locator('p').nth(1)).toHaveText('No answers');
  await expect(page.getByRole('button', { name: 'Later day' })).toBeDisabled();
  // Earlier is natively disabled on the first day.
  for (let i = 0; i < 6; i++) if (await page.getByRole('button', { name: 'Earlier day' }).isEnabled()) await page.getByRole('button', { name: 'Earlier day' }).click();
  await expect(page.getByRole('button', { name: 'Earlier day' })).toBeDisabled();
  await expect(live).toHaveText('Tue, Nov 3. No answers');
  // There, Tab from the columns skips the disabled Earlier and lands on Later day.
  await pickInput.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Later day' })).toBeFocused();
  // Dragging across the columns scrubs; the pick is said once, where the drag ends (Thursday, Nov 5).
  const strip = await page.locator('input[type="radio"][name$="-pick"]').first().locator('xpath=../..').boundingBox();
  const colX = (i: number) => strip!.x + ((i + 0.5) * strip!.width) / 7;
  await page.mouse.move(colX(6), strip!.y + strip!.height / 2);
  await page.mouse.down();
  await page.mouse.move(colX(4), strip!.y + strip!.height / 2, { steps: 4 });
  await page.mouse.move(colX(2), strip!.y + strip!.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(readout.locator('p').first()).toHaveText('Thu, Nov 5');
  await expect(live).toHaveText('Thu, Nov 5. 1 answer: 0 Again, 0 Hard, 0 Good, 1 Easy');
  // A tap on a column (through the inert chart) picks it too.
  const middle = strip!.y + strip!.height / 2;
  if (testInfo.project.name === 'phone') await page.touchscreen.tap(colX(4), middle);
  else await page.mouse.click(colX(4), middle);
  await expect(readout.locator('p').first()).toHaveText('Sat, Nov 7');
  await expect(live).toHaveText('Sat, Nov 7. 1 answer: 1 Again, 0 Hard, 0 Good, 0 Easy');

  // D160(5): only when the table is wider than its box (here its text made huge) does the box become a named region
  // and a Tab stop, so a keyboard can scroll it; back to fitting, it is neither. The table keeps its name throughout.
  await page.getByRole('button', { name: 'Show as a table' }).click();
  const box = page.locator('table').locator('xpath=..');
  await expect(box).not.toHaveAttribute('role');
  await page.addStyleTag({ content: 'table { font-size: 48px !important; }' });
  await expect(page.getByRole('region', { name: 'Answers each day, last 7 days' })).toBeVisible();
  await expect(box).toHaveAttribute('tabindex', '0');
  // D161(1): the row headers wrap between their pieces even while the box scrolls (no whole-cell nowrap).
  await expect(page.locator('table tbody th').first()).toHaveCSS('white-space', 'normal');
  await expect(page.locator('table tbody th > span').first()).toHaveCSS('white-space', 'nowrap');
  await page.getByRole('button', { name: 'Hide the table' }).focus();
  await page.keyboard.press('Tab');
  await expect(box).toBeFocused();
  await page.evaluate(() => document.querySelectorAll('style').forEach((st) => st.textContent?.includes('48px') && st.remove()));
  await expect(box).not.toHaveAttribute('role');
  await expect(box).not.toHaveAttribute('tabindex');
  await expect(box).not.toHaveAttribute('aria-labelledby');
  await expect(page.getByRole('table', { name: 'Answers each day, last 7 days' })).toBeVisible();
  await page.getByRole('button', { name: 'Hide the table' }).click();

  // The legend opens in place and closes on each visit.
  await page.getByRole('button', { name: 'What the labels mean' }).click();
  expect(await page.locator('#stats-legend .legend-word').allTextContents()).toEqual(['Mature', 'Young', 'Learning', 'Relearning', 'New']);

  // An unknown list goes back to Stats.
  await page.goto('./#/deck/bio/stats/nope');
  await expect(page).toHaveURL(/#\/deck\/bio\/stats\?days=7$/);

  // Practice reads the same deck and writes nothing either (D77): one step, then the stores are compared.
  await page.goto('./#/deck/bio/practice');
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(page.locator('.rcard .answer')).toBeVisible();
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.getByRole('button', { name: 'Next card' }).click();
  await expect(page.locator('.session-bar .count')).toBeVisible();

  // RD2-5: visiting Stats, every list and Practice wrote nothing.
  expect(await readAllStores(page)).toEqual(before);

  // A card's edit sheet opens from a list; Bring card back saves at once, and after the sheet closes the shared read
  // runs again: the list and the Stats counts follow (R2, §C4).
  await page.goto('./#/deck/bio/stats');
  await page.locator('a[data-opens="set-aside"]').click();
  await expect(page.locator('.card-list li')).toHaveCount(2);
  await page.locator('.card-list li button').filter({ hasText: 'Thylakoid' }).click();
  await page.getByRole('button', { name: 'Bring card back' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.card-list li')).toHaveCount(1);
  await expect(page.locator('.deck-screen')).toContainText('1 card in Biology.');
  await page.getByRole('link', { name: 'Back', exact: true }).click();
  expect(await countOf(page, 'set-aside')).toBe(1);
  await expect(now).toContainText(/Total\s*,?\s*11/);

  // D160(8): a column picked before midnight; the re-read after midnight starts again on the last column (today),
  // rather than keeping the old position, which would now be another day. Nothing is said for it.
  await page.locator('input[type="radio"][name$="-pick"]:checked').focus();
  await page.keyboard.press('Home');
  await expect(readout.locator('p').first()).toHaveText('Tue, Nov 3');
  await page.clock.fastForward('14:30:00');
  await expect(readout.locator('p').first()).toHaveText('Today so far');
  await expect(page.locator('input[type="radio"][name$="-pick"]').last()).toBeChecked();
  await expect(live).toHaveText('');
});
