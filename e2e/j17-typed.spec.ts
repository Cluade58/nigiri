// J17, R-C2 typed answers (D144, D145; mockups/r-c2-plan.md §5 W1–W4, §6 RC2-1 to RC2-4), in the built app on the
// phone project (a touch device). Everything goes through the UI; IndexedDB and localStorage are only read.
// RC2-1: the expected answer isn't in the page before Check; " Paris " and Enter shows both sides, "Matches." and
// the attempt exactly as typed; Check writes nothing (W1); one rating writes one review; a double tap and a held
// Enter on Check write nothing (W2). RC2-2: the four statuses, "Also accepted: …", no status for a long answer,
// "Nothing typed"; never right, correct or wrong. RC2-3: Space and 1–4 type in the field; Space elsewhere moves
// focus there; reload (W3) and Undo (W4) bring the card back with an empty field; at 390×470 the field and Check
// answer sit on screen under the question's first line. RC2-4: nothing typed is kept; the Add card box, its 11-line
// error, the lists saved and kept when unticked, the tags, and a reverse typed card expecting the front.
// Pass 2 (D146): after Check the card body shows Expected answer through the status at once (1); the edit sheet's
// sticky footer (2); Ctrl/⌘+Z in an untouched field, on a fine pointer (3); a hidden list over 10 lines (4); a held
// Enter inside D16's 400 ms on the field and on Check answer (the page clock paused, so it can fail); --kb-offset.
// Pass 3: QA-19I's block that fits only without both paddings, and one taller than the body; Tab scrolls 12px clear,
// no more; a Front list hidden by Both directions (D146(6)); error lines drawn before focus (CR-19J 2); a composition.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { GUARD_WAIT_MS, MONDAY_10AM, countRecords, createDeck, installClock, rate, readAllStores } from './helpers';

const NBSP = ' ';
type Row = Record<string, unknown>;

const keys = (page: Page) => page.getByRole('group', { name: 'How well did you know it?' });
const check = (page: Page) => page.getByRole('button', { name: 'Check answer' });
const field = (page: Page) => page.getByLabel('Your answer');
const status = (page: Page) => page.getByRole('status').filter({ hasText: 'Saved' });

/** On Add card (Type the answer ticked or not as it is): one card, with an Also accept for Back list if given. */
async function addTyped(page: Page, deck: string, n: number, front: string, back: string, accept?: string) {
  await page.getByLabel('Front', { exact: true }).fill(front);
  await page.getByLabel('Back', { exact: true }).fill(back);
  if (accept !== undefined) await page.getByLabel('Also accept for Back').fill(accept);
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(status(page)).toHaveText(`Saved. ${deck} has ${n}${NBSP}${n === 1 ? 'card' : 'cards'}.`);
}

/** A typed card at its question, past D16's guard: Check answer is on screen and the keys aren't. */
async function atQuestion(page: Page) {
  await expect(check(page)).toBeVisible();
  await expect(keys(page)).toHaveCount(0);
  await page.waitForTimeout(GUARD_WAIT_MS);
}

/** Every stored value and every localStorage value, as one text, for "the attempt is nowhere". */
async function everythingStored(page: Page): Promise<string> {
  const stores = await readAllStores(page);
  const local = await page.evaluate(() => Object.entries(localStorage));
  return JSON.stringify({ stores, local });
}

/**
 * The comparison never says right, correct, wrong or perfect (D144). Scoped to the two answers and the status: the
 * hint line under them is R-A's own, unchanged ("Forgot it? Tap Again. Right but slow? Hard.").
 */
const noVerdict = async (page: Page) => expect(await page.locator('.typed-result').innerText()).not.toMatch(/\b(right|correct|wrong|perfect)\b/i);

test('J17 RC2-1, W1, W2: the answer is hidden until Check; Check writes nothing; one rating is one review', async ({ page }, testInfo) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Geography', 'Blue');
  const box = page.getByRole('checkbox', { name: 'Type the answer' });
  await expect(box).not.toBeChecked();
  await expect(page.getByLabel('Also accept for Back')).toHaveCount(0);
  await box.check();
  await expect(page.getByLabel('Also accept for Back')).toBeVisible();
  await addTyped(page, 'Geography', 1, 'Capital of France', 'Paris');
  // The box keeps its state for the visit (D145); the fields clear with the card.
  await expect(box).toBeChecked();
  await expect(page.getByLabel('Also accept for Back')).toHaveValue('');
  await addTyped(page, 'Geography', 2, 'Capital of Peru', 'Lima');
  await addTyped(page, 'Geography', 3, 'Capital of Chile', 'Santiago');
  await expect(page.locator('.added-list .tags').first()).toHaveText('Type the answer');

  await page.goto('./#/review');
  await expect(check(page)).toBeVisible();
  // Touch: Check answer has focus on arrival (tapping the field opens the keyboard).
  await expect(check(page)).toBeFocused();
  await expect(check(page)).toHaveAttribute('aria-keyshortcuts', 'Enter');
  // RC2-1: the expected answer isn't in the page before Check.
  expect(await page.content()).not.toContain('Paris');
  // RC2-3: the field's attributes.
  const f = field(page);
  for (const [k, v] of [
    ['autocapitalize', 'off'],
    ['autocorrect', 'off'],
    ['spellcheck', 'false'],
    ['autocomplete', 'off'],
    ['enterkeyhint', 'done'],
    ['aria-describedby', 'rcard-question'],
  ]) {
    await expect(f).toHaveAttribute(k, v);
  }
  expect(await f.getAttribute('name')).toBeNull();
  expect(await f.getAttribute('placeholder')).toBeNull();

  // W1: type and Check; every store and the session record exactly as before.
  const before = await readAllStores(page);
  const sessionBefore = await page.evaluate(() => localStorage.getItem('nigiri:session'));
  await page.waitForTimeout(GUARD_WAIT_MS);
  await f.fill(' Paris ');
  await f.press('Enter');
  await expect(page.locator('.typed-status')).toHaveText('Matches.');
  expect(await page.locator('.typed-mine').textContent()).toBe(' Paris ');
  await expect(page.locator('.typed-sides dt')).toHaveText(['Your answer', 'Expected answer']);
  await expect(page.locator('.typed-sides .answer')).toHaveText('Paris');
  await expect(page.locator('.typed-result')).toBeFocused();
  await expect(keys(page)).toBeVisible();
  expect(await readAllStores(page)).toEqual(before);
  expect(await page.evaluate(() => localStorage.getItem('nigiri:session'))).toBe(sessionBefore);
  await noVerdict(page);
  // One rating, one review.
  await rate(page, 'Good');
  await atQuestion(page);
  expect(await countRecords(page, 'reviews')).toBe(1);

  // W2: a double tap on Check (the second tap lands where the keys appear, inside 400 ms) writes nothing.
  await field(page).fill('Limazzq');
  await check(page).dblclick();
  await expect(page.locator('.typed-status')).toHaveText('Compare your answer.');
  await page.waitForTimeout(600);
  expect(await countRecords(page, 'reviews')).toBe(1);
  expect(await everythingStored(page)).not.toContain('zzq');

  // W2 (CR-19I): a held Enter. The page clock stops before the rating, so the next card's 400 ms (D16) can't run
  // out on its own: its first press lands inside them and does nothing; then 500 ms pass and the held key's repeats
  // must do nothing either. A repeat that checked would show the answer here.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);
  await rate(page, 'Good');
  await expect(check(page)).toBeVisible();
  await expect(keys(page)).toHaveCount(0);
  expect(await countRecords(page, 'reviews')).toBe(2);
  // R-C3 §0 (CR-19M): typing inside the new card's 400 ms lands nowhere; the field stays empty.
  await field(page).fill('Santiagoqqx');
  await expect(field(page)).toHaveValue('');
  const held = await readAllStores(page);
  await page.keyboard.down('Enter');
  await page.clock.runFor(500);
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await page.waitForTimeout(300);
  await expect(page.locator('.typed-result')).toHaveCount(0);
  await expect(keys(page)).toHaveCount(0);
  expect(await readAllStores(page)).toEqual(held);
  // Past the 400 ms the field takes typing, and a fresh press checks.
  await field(page).fill('Santiagoqqx');
  await expect(field(page)).toHaveValue('Santiagoqqx');
  await field(page).press('Enter');
  await expect(page.locator('.typed-status')).toHaveText('Compare your answer.');
  await page.clock.resume();
  await page.waitForTimeout(600);
  expect(await countRecords(page, 'reviews')).toBe(2);
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(3);

  // RC2-4: no stored value, no localStorage value and no export holds what was typed.
  const stored = await everythingStored(page);
  for (const typed of ['zzq', 'qqx', ' Paris ']) expect(stored).not.toContain(typed);
  await page.getByRole('link', { name: 'Back to home' }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  const out = testInfo.outputPath('typed-export.json');
  await download.saveAs(out);
  const text = readFileSync(out, 'utf8');
  for (const typed of ['zzq', 'qqx', ' Paris ']) expect(text).not.toContain(typed);
  const notes = JSON.parse(text).notes as Row[];
  expect(notes.every((n) => n.answerMode === 'type')).toBe(true);
});

test('J17 RC2-2: capitals, accents, an Also accept entry, a different answer, a long answer, nothing typed', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Mixed', 'Green');
  await page.getByRole('checkbox', { name: 'Type the answer' }).check();
  await addTyped(page, 'Mixed', 1, 'yes', 'sí');
  await addTyped(page, 'Mixed', 2, 'Capital of Spain', 'Madrid');
  await addTyped(page, 'Mixed', 3, 'Factor 2x + 2', '2(x+1)', '2(x + 1)');
  await addTyped(page, 'Mixed', 4, 'How far is school?', '5 km');
  const long = 'It passes electrons along the inner membrane of the mitochondria and pumps H+ out, which powers ATP synthase.';
  await addTyped(page, 'Mixed', 5, 'What does the electron transport chain do?', long);
  await addTyped(page, 'Mixed', 6, 'Thank you', 'Gracias');

  await page.goto('./#/review');
  const cases: [string, string | null, string | null][] = [
    ['si', 'Check the accents.', null],
    ['madrid', 'Same words, different capitals.', null],
    ['2(x + 1)', 'Matches.', 'Also accepted: 2(x + 1)'],
    ['5 m', 'Compare your answer.', null],
    ['electrons and ATP', null, null],
    ['', null, null],
  ];
  for (const [i, [typed, line, via]] of cases.entries()) {
    await atQuestion(page);
    if (typed) await field(page).fill(typed);
    await check(page).click();
    await expect(keys(page)).toBeVisible();
    if (line) await expect(page.locator('.typed-status')).toHaveText(line);
    else await expect(page.locator('.typed-status')).toHaveCount(0);
    if (via) await expect(page.locator('.typed-via')).toHaveText(via);
    else await expect(page.locator('.typed-via')).toHaveCount(0);
    if (!typed) await expect(page.locator('.typed-mine')).toHaveText('Nothing typed');
    if (i === 4) await expect(page.locator('.typed-sides .answer')).toHaveText(long);
    await noVerdict(page);
    // The status never pre-selects a key: none is rated or focused until one is tapped.
    await expect(keys(page).locator('.is-rated')).toHaveCount(0);
    await rate(page, 'Good');
  }
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(6);
});

test('J17 RC2-3, W3, W4: Space and 1–4 type in the field, Space elsewhere moves there; reload and Undo come back empty; 390×470', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Numbers', 'Pink');
  await page.getByRole('checkbox', { name: 'Type the answer' }).check();
  await addTyped(page, 'Numbers', 1, 'uno', 'one');
  await addTyped(page, 'Numbers', 2, 'dos', 'two');

  await page.goto('./#/review');
  await atQuestion(page);
  await expect(check(page)).toBeFocused();
  // Space on Check answer never checks: focus moves into the field.
  await page.keyboard.press('Space');
  await expect(field(page)).toBeFocused();
  await expect(keys(page)).toHaveCount(0);
  // In the field, Space and 1–4 type (and never rate).
  await page.keyboard.type('1 2 3 4');
  await expect(field(page)).toHaveValue('1 2 3 4');
  await expect(keys(page)).toHaveCount(0);
  expect(await countRecords(page, 'reviews')).toBe(0);

  // W3: a reload resumes at the same question, with the field empty.
  await page.reload();
  await atQuestion(page);
  await expect(page.locator('.rcard .t-card')).toHaveText('uno');
  await expect(field(page)).toHaveValue('');

  // After Check, 3 rates once.
  await field(page).fill('one');
  await field(page).press('Enter');
  await expect(page.locator('.typed-status')).toHaveText('Matches.');
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.keyboard.press('3');
  await atQuestion(page);
  await expect(page.locator('.rcard .t-card')).toHaveText('dos');
  expect(await countRecords(page, 'reviews')).toBe(1);
  // D146(3): on a touch device Ctrl/⌘+Z in the field is the field's own; only a fine pointer's undoes a rating.
  await field(page).focus();
  await page.keyboard.press('ControlOrMeta+z');
  await page.waitForTimeout(300);
  expect(await countRecords(page, 'reviews')).toBe(1);
  await expect(page.locator('.rcard .t-card')).toHaveText('dos');

  // W4: Undo brings "uno" back at its question with an empty field; the review is gone. The page clock stops first,
  // so the restored card's 400 ms (D16) can't run out on their own (the held Enter below).
  await field(page).fill('half typed');
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);
  await page.getByRole('button', { name: 'Undo Good rating' }).click();
  await expect(check(page)).toBeVisible();
  await expect(page.locator('.rcard .t-card')).toHaveText('uno');
  await expect(field(page)).toHaveValue('');
  expect(await countRecords(page, 'reviews')).toBe(0);
  // Touch: Check answer has the focus. A held Enter on it: the first press is inside the 400 ms (nothing), and the
  // repeats after them click nothing either (a repeat that clicked would show the answer).
  await expect(check(page)).toBeFocused();
  await page.keyboard.down('Enter');
  await page.clock.runFor(500);
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await page.waitForTimeout(300);
  await expect(page.locator('.typed-result')).toHaveCount(0);
  await expect(check(page)).toBeVisible();
  await page.clock.resume();

  // RC2-3 at 390×470 (the keyboard up): the question's first line, the field and Check answer are all on screen.
  await page.setViewportSize({ width: 390, height: 470 });
  await field(page).focus();
  const h1 = (await page.locator('.rcard .t-card').boundingBox())!;
  const fb = (await field(page).boundingBox())!;
  const cb = (await check(page).boundingBox())!;
  expect(h1.y).toBeGreaterThanOrEqual(0);
  expect(h1.y + 20).toBeLessThan(fb.y);
  expect(fb.y + fb.height).toBeLessThanOrEqual(cb.y);
  expect(cb.y + cb.height).toBeLessThanOrEqual(470);
  // The page itself never scrolls; only the card body would.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
});

test('J17 RC2-4: Add card’s box and lists (11 lines refused), the tags, unticking keeps the lists, a reverse typed card expects the front', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Spanish', 'Blue');
  await page.getByLabel('Front', { exact: true }).fill('la manzana');
  await page.getByLabel('Back', { exact: true }).fill('the apple');
  await page.getByRole('checkbox', { name: 'Both directions' }).check();
  await page.getByRole('checkbox', { name: 'Type the answer' }).check();
  const backList = page.getByLabel('Also accept for Back');
  const frontList = page.getByLabel('Also accept for Front');
  await expect(frontList).toBeVisible();
  await expect(page.locator('.accept-help')).toHaveText('Other ways to write it, one per line. Up to 10 each.');
  await expect(backList).toHaveAttribute('aria-describedby', 'accept-help');
  // Bold and List are off while an Also accept field has focus.
  await backList.focus();
  await expect(page.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: 'List' })).toHaveAttribute('aria-disabled', 'true');
  // 11 lines (a blank one dropped): nothing saves; the field says so and takes focus.
  await backList.fill(['apple', 'an apple', '', 'apples', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'].join('\n'));
  await page.getByRole('button', { name: `Save 2${NBSP}cards` }).click();
  await expect(page.locator('#accept-back-error')).toHaveText('Up to 10 lines. This has 11.');
  await expect(backList).toHaveAttribute('aria-invalid', 'true');
  await expect(backList).toBeFocused();
  expect(await countRecords(page, 'notes')).toBe(0);
  await backList.fill('apple\n an apple ');
  await expect(page.locator('#accept-back-error')).toHaveCount(0);
  await frontList.fill('manzana');
  await expect(page.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-disabled', 'true');
  await page.getByLabel('Front', { exact: true }).focus();
  await expect(page.getByRole('button', { name: 'Bold' })).not.toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: `Save 2${NBSP}cards` }).click();
  await expect(status(page)).toHaveText(`Saved 2${NBSP}cards. Spanish has 2${NBSP}cards.`);
  let note = (await readAllStores(page)).notes[0] as Row;
  expect([note.answerMode, note.acceptBack, note.acceptFront]).toEqual(['type', ['apple', 'an apple'], ['manzana']]);
  await expect(page.locator('.added-list .tags').first()).toHaveText(['Both directions', 'Type the answer'].join(''));

  // The deck page tags the row; the edit sheet shows the box ticked with both lists.
  await page.getByRole('link', { name: 'Close' }).click();
  const row = page.locator('.card-list').last().getByRole('button').first();
  await expect(row.locator('.tag')).toHaveText(['Both directions', 'Type the answer']);
  await row.click();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  const sheetBox = sheet.getByRole('checkbox', { name: 'Type the answer' });
  await expect(sheetBox).toBeChecked();
  await expect(sheet.getByLabel('Also accept for Back')).toHaveValue('apple\nan apple');
  // Unticking hides the lists and keeps them stored.
  await sheetBox.uncheck();
  await expect(sheet.getByLabel('Also accept for Back')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  note = (await readAllStores(page)).notes[0] as Row;
  expect('answerMode' in note).toBe(false);
  expect([note.acceptBack, note.acceptFront]).toEqual([['apple', 'an apple'], ['manzana']]);
  await expect(row.locator('.tag')).toHaveText(['Both directions']);
  // Ticked again: the lists come back as they were.
  await row.click();
  await sheet.getByRole('checkbox', { name: 'Type the answer' }).check();
  await expect(sheet.getByLabel('Also accept for Front')).toHaveValue('manzana');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  expect(((await readAllStores(page)).notes[0] as Row).answerMode).toBe('type');

  // Today the forward card (it expects the back); tomorrow the reverse card expects the front, with its list.
  await page.goto('./#/review');
  await atQuestion(page);
  await expect(page.locator('.rcard .t-card')).toHaveText('la manzana');
  await field(page).fill('An apple');
  await check(page).click();
  await expect(page.locator('.typed-status')).toHaveText('Same words, different capitals.');
  await expect(page.locator('.typed-via')).toHaveText('Also accepted: an apple');
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  await page.clock.setSystemTime(new Date('2026-11-10T09:00:00-05:00'));
  await page.goto('./#/');
  await page.goto('./#/review');
  await atQuestion(page);
  await expect(page.locator('.rcard .t-card')).toHaveText('the apple');
  await expect(page.locator('.rcard-band')).toHaveText(/Spanish.*Reverse card/);
  await expect(field(page)).toHaveAttribute('aria-describedby', 'rcard-question rcard-cue');
  await field(page).fill('manzana');
  await field(page).press('Enter');
  await expect(page.locator('.typed-status')).toHaveText('Matches.');
  await expect(page.locator('.typed-via')).toHaveText('Also accepted: manzana');
  await expect(page.locator('.typed-sides .answer')).toHaveText('la manzana');
  // In the review, the edit sheet shows the lists without the box (the structure is locked).
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('button', { name: /Edit this card/ }).click();
  const reviewSheet = page.getByRole('dialog', { name: 'Edit card' });
  await expect(reviewSheet.getByRole('checkbox')).toHaveCount(0);
  await expect(reviewSheet.getByLabel('Also accept for Front')).toHaveValue('manzana');
  await reviewSheet.getByRole('button', { name: 'Cancel' }).click();
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
});

/** The card body after Check: its scroll, and how far Expected answer and the end of the status sit inside it. */
function checkedView(page: Page) {
  return page.evaluate(() => {
    const body = document.querySelector<HTMLElement>('.rcard-body')!;
    const b = body.getBoundingClientRect();
    const from = document.querySelector('.typed-expected')!.getBoundingClientRect();
    const to = (document.querySelector('.typed-status') ?? document.querySelector('.typed-expected'))!.getBoundingClientRect();
    return { scrollTop: body.scrollTop, top: from.top - b.top, bottom: b.bottom - to.bottom, page: document.documentElement.scrollHeight - innerHeight };
  });
}

test('J17 D146(1): after Check the card body shows Expected answer through the status at once; a card that fits never scrolls', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Spanish', 'Blue');
  await page.getByRole('checkbox', { name: 'Type the answer' }).check();
  await addTyped(page, 'Spanish', 1, 'yes', 'sí');
  await addTyped(page, 'Spanish', 2, "Spain's capital", 'Madrid');
  await addTyped(page, 'Spanish', 3, 'Name the three stages of cellular respiration, in order', '- Glycolysis\n- Krebs cycle\n- Electron transport chain');
  await addTyped(page, 'Spanish', 4, 'Thank you', 'Gracias');
  const long = 'I think it is gracias but maybe with an accent somewhere, like the word for thanks in Spanish, which I always mix up, so I am writing it all out here to be safe';
  const cases: [number, number, string, boolean][] = [
    [844, 390, 'si', true], // R11: a phone held sideways
    [390, 844, 'madrid', false], // R3 at 390×844: it fits
    [320, 568, 'Glycolysis', true], // R8: the list card at 320
    [320, 568, long, true], // a long attempt at 320 (QA's o-longattempt)
  ];
  await page.goto('./#/review');
  for (const [w, h, typed, scrolls] of cases) {
    await page.setViewportSize({ width: w, height: h });
    await atQuestion(page);
    await field(page).fill(typed);
    await check(page).click();
    // Instantly: the scroll is already there in the commit that shows the answer (no smooth scroll to wait for).
    const now = await checkedView(page);
    if (scrolls) expect(now.scrollTop).toBeGreaterThan(0);
    else expect(now.scrollTop).toBe(0);
    await page.locator('.typed-result').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const v = await checkedView(page);
    expect(v.scrollTop).toBe(now.scrollTop);
    expect(v.top).toBeGreaterThanOrEqual(0);
    expect(v.bottom).toBeGreaterThanOrEqual(0);
    // The page never scrolls; focus is on the wrapper.
    expect(v.page).toBeLessThanOrEqual(0);
    await expect(page.locator('.typed-result')).toBeFocused();
    await rate(page, 'Good');
  }
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
});

/** The card body after Check: its height and paddings, and the block from Expected answer to the status. */
function blockView(page: Page) {
  return page.evaluate(() => {
    const body = document.querySelector<HTMLElement>('.rcard-body')!;
    const b = body.getBoundingClientRect();
    const cs = getComputedStyle(body);
    const from = document.querySelector('.typed-expected')!.getBoundingClientRect();
    const to = (document.querySelector('.typed-status') ?? document.querySelector('.typed-expected'))!.getBoundingClientRect();
    return {
      scrollTop: body.scrollTop,
      view: body.clientHeight,
      padTop: parseFloat(cs.paddingTop),
      padBottom: parseFloat(cs.paddingBottom),
      slack: body.clientHeight - (to.bottom - from.top),
      top: from.top - b.top,
      bottom: b.bottom - to.bottom,
    };
  });
}

test('J17 QA-19I (D146(1)): at 844×390 a block that fits only without both paddings shows whole; one taller than the body shows its top', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Algebra', 'Pink');
  await page.getByRole('checkbox', { name: 'Type the answer' }).check();
  await addTyped(page, 'Algebra', 1, 'Factor 2x + 2', '2(x+1)', '2(x + 1)');
  await addTyped(page, 'Algebra', 2, 'List the first six primes', '- 2\n- 3\n- 5\n- 7\n- 11\n- 13');
  await page.goto('./#/review');
  await page.setViewportSize({ width: 844, height: 390 });
  const settle = () => page.locator('.typed-result').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

  // QA's case (rc2-math): a 114px block in a 127px body. It fits, but not with both 32px paddings, so the body
  // scrolls just far enough: "Matches." whole on screen with as much of the bottom padding as fits (the slack).
  await atQuestion(page);
  await field(page).fill('2(x + 1)');
  await check(page).click();
  await settle();
  let v = await blockView(page);
  expect(v.padBottom).toBe(32);
  expect(v.slack).toBeGreaterThanOrEqual(0);
  expect(v.slack).toBeLessThan(v.padTop + v.padBottom);
  expect(v.scrollTop).toBeGreaterThan(0);
  // The status's bottom inside the body, at least min(32, slack) clear (offsetTop is whole pixels: ±0.5).
  expect(v.bottom).toBeGreaterThanOrEqual(Math.min(32, v.slack) - 0.5);
  // Expected answer's top inside too (to within a pixel's rounding).
  expect(v.top).toBeGreaterThanOrEqual(-0.5);
  await expect(page.locator('.typed-via')).toHaveText('Also accepted: 2(x + 1)');
  await expect(page.locator('.typed-status')).toHaveText('Matches.');
  await rate(page, 'Good');

  // A block taller than the body (a six-line list): its top at the body's top, and the rest scrolls.
  await atQuestion(page);
  await field(page).fill('2 3 5 7 11 13');
  await check(page).click();
  await settle();
  v = await blockView(page);
  expect(v.slack).toBeLessThan(0);
  expect(v.scrollTop).toBeGreaterThan(0);
  expect(Math.abs(v.top)).toBeLessThanOrEqual(0.5);
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
});

test('J17 D146(4): a hidden Also accept list over 10 lines stops the save on Add card and in the edit sheet, and keeps what was typed', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Algebra', 'Pink');
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `2(x + ${i + 1})`).join('\n');
  const box = page.getByRole('checkbox', { name: 'Type the answer' });
  await page.getByLabel('Front', { exact: true }).fill('Factor 2x + 2');
  await page.getByLabel('Back', { exact: true }).fill('2(x+1)');
  await box.check();
  await page.getByLabel('Also accept for Back').fill(lines(12));
  await box.uncheck();
  await page.getByRole('button', { name: 'Save card' }).click();
  const line = page.locator('#type-answer-error');
  await expect(line).toHaveText('Also accept has 12 lines. Up to 10. Tick Type the answer to change it.');
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await expect(box).toHaveAttribute('aria-describedby', 'type-answer-error type-answer-help');
  expect(await countRecords(page, 'notes')).toBe(0);
  // Nothing typed is cleared: the sides stay, and ticking the box shows the 12 lines (and takes the line away).
  await expect(page.getByLabel('Front', { exact: true })).toHaveValue('Factor 2x + 2');
  await box.check();
  await expect(line).toHaveCount(0);
  await expect(page.getByLabel('Also accept for Back')).toHaveValue(lines(12));
  // Ten lines, hidden: saved and kept (D145).
  await page.getByLabel('Also accept for Back').fill(lines(10));
  await box.uncheck();
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(status(page)).toHaveText(`Saved. Algebra has 1${NBSP}card.`);
  let note = (await readAllStores(page)).notes[0] as Row;
  expect('answerMode' in note).toBe(false);
  expect(note.acceptBack).toEqual(lines(10).split('\n'));

  // The edit sheet: 12 lines, then unticked: Save changes stops, the box says why and takes focus; nothing is stored.
  await page.getByRole('link', { name: 'Close' }).click();
  await page.locator('.card-list').last().getByRole('button').first().click();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  const sheetBox = sheet.getByRole('checkbox', { name: 'Type the answer' });
  await sheetBox.check();
  await expect(sheet.getByLabel('Also accept for Back')).toHaveValue(lines(10));
  await sheet.getByLabel('Also accept for Back').fill(lines(12));
  await sheetBox.uncheck();
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet.locator('#e-type-error')).toHaveText('Also accept has 12 lines. Up to 10. Tick Type the answer to change it.');
  await expect(sheetBox).toBeFocused();
  await expect(sheet).toBeVisible();
  note = (await readAllStores(page)).notes[0] as Row;
  expect('answerMode' in note).toBe(false);
  expect(note.acceptBack).toEqual(lines(10).split('\n'));
  await sheetBox.check();
  await expect(sheet.locator('#e-type-error')).toHaveCount(0);
  await expect(sheet.getByLabel('Also accept for Back')).toHaveValue(lines(12));
  await sheet.getByRole('button', { name: 'Cancel' }).click();
  await expect(sheet).toBeHidden();
});

/**
 * Records, at the moment each control takes focus, whether every error line its aria-describedby names is already
 * in the page (CR-19J 2: focus moves only once the line is drawn).
 */
async function watchFocus(page: Page) {
  await page.evaluate(() => {
    const log: { id: string; described: string; linesThere: boolean }[] = [];
    (window as unknown as { __focusLog: typeof log }).__focusLog = log;
    document.addEventListener('focusin', (e) => {
      const el = e.target as HTMLElement;
      const described = el.getAttribute('aria-describedby') ?? '';
      log.push({ id: el.id, described, linesThere: described.split(' ').every((id) => document.getElementById(id) !== null) });
    });
  });
}
const focusLog = (page: Page) => page.evaluate(() => (window as unknown as { __focusLog: { id: string; described: string; linesThere: boolean }[] }).__focusLog);

test('J17 D146(6), CR-19J 2: a Front list hidden only by Both directions over 10 lines stops the save on both screens; each line is drawn, then focused, then in view', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Spanish', 'Blue');
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `manzana ${i + 1}`).join('\n');
  const both = page.getByRole('checkbox', { name: 'Both directions' });
  await page.getByLabel('Front', { exact: true }).fill('la manzana');
  await page.getByLabel('Back', { exact: true }).fill('the apple');
  await both.check();
  await page.getByRole('checkbox', { name: 'Type the answer' }).check();
  await page.getByLabel('Also accept for Front').fill(lines(12));
  await both.uncheck();
  await expect(page.getByLabel('Also accept for Front')).toHaveCount(0);
  await watchFocus(page);
  await page.getByRole('button', { name: 'Save card' }).click();
  const line = page.locator('#both-error');
  await expect(line).toHaveText('Also accept for Front has 12 lines. Up to 10. Tick Both directions to change it.');
  await expect(both).toBeFocused();
  await expect(both).toHaveAttribute('aria-invalid', 'true');
  await expect(both).toHaveAttribute('aria-describedby', 'both-error both-help');
  expect((await focusLog(page)).filter((f) => f.id === 'both').at(-1)).toEqual({ id: 'both', described: 'both-error both-help', linesThere: true });
  // The line is above the sticky zone.
  const zoneTop = (await page.locator('.add-zone').boundingBox())!.y;
  expect((await line.boundingBox())!.y + (await line.boundingBox())!.height).toBeLessThanOrEqual(zoneTop);
  expect(await countRecords(page, 'notes')).toBe(0);
  // Nothing typed is cleared: ticking shows the 12 lines and takes the line away. Ten lines, hidden: saved, kept.
  await both.check();
  await expect(line).toHaveCount(0);
  await expect(page.getByLabel('Also accept for Front')).toHaveValue(lines(12));
  await page.getByLabel('Also accept for Front').fill(lines(10));
  await both.uncheck();
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(status(page)).toHaveText(`Saved. Spanish has 1${NBSP}card.`);
  let note = (await readAllStores(page)).notes[0] as Row;
  expect(note.acceptFront).toEqual(lines(10).split('\n'));

  // The edit sheet at 320×640, scrolled to its top: the same stop, under its Both directions box; the line is drawn
  // before focus lands, then scrolled clear of the footer. Nothing is stored.
  await page.getByRole('link', { name: 'Close' }).click();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.locator('.card-list').last().getByRole('button').first().click();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const sheetBoth = sheet.getByRole('checkbox', { name: 'Both directions' });
  await sheetBoth.check();
  await expect(sheet.getByLabel('Also accept for Front')).toHaveValue(lines(10));
  await sheet.getByLabel('Also accept for Front').fill(lines(12));
  await sheetBoth.uncheck();
  await page.waitForTimeout(50);
  await sheet.evaluate((el) => (el.scrollTop = 0));
  /** How far a line's bottom sits above the footer's top, and its top below the sheet's. */
  const placed = (sel: string) =>
    page.evaluate((s) => {
      const r = document.querySelector(s)!.getBoundingClientRect();
      const box = document.querySelector('.sheet')!.getBoundingClientRect();
      return { aboveFooter: document.querySelector('.sheet-save')!.getBoundingClientRect().top - r.bottom, belowTop: r.top - box.top };
    }, sel);
  /**
   * A tap on Save changes where it is drawn. Not locator.click(): its scroll-into-view moves the sheet to where the
   * sticky footer would sit in the flow (its end), which a finger never does.
   */
  const tapSave = async () => {
    const b = (await sheet.getByRole('button', { name: 'Save changes' }).boundingBox())!;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  };
  const scrolled = () => sheet.evaluate((el) => el.scrollTop);
  await tapSave();
  const sheetLine = sheet.locator('#e-both-error');
  await expect(sheetLine).toHaveText('Also accept for Front has 12 lines. Up to 10. Tick Both directions to change it.');
  await expect(sheetBoth).toBeFocused();
  await expect(sheetBoth).toHaveAttribute('aria-invalid', 'true');
  expect((await focusLog(page)).filter((f) => f.id === 'e-both').at(-1)).toEqual({ id: 'e-both', described: 'e-both-error e-both-help', linesThere: true });
  // The line was under the footer: the sheet scrolled by the least amount, 12px clear of it.
  expect(await scrolled()).toBeGreaterThan(0);
  let at = await placed('#e-both-error');
  expect(at.aboveFooter).toBeGreaterThanOrEqual(11.5);
  expect(at.aboveFooter).toBeLessThanOrEqual(12.5);
  expect(at.belowTop).toBeGreaterThanOrEqual(0);
  note = (await readAllStores(page)).notes[0] as Row;
  expect(note.acceptFront).toEqual(lines(10).split('\n'));
  await sheetBoth.check();
  await expect(sheetLine).toHaveCount(0);
  await expect(sheet.getByLabel('Also accept for Front')).toHaveValue(lines(12));

  // A field on screen with too many lines, the sheet scrolled up again: its line (under the footer at first) is
  // drawn, focused, then scrolled by the least amount, 12px clear of the footer.
  await sheet.getByLabel('Also accept for Back').fill(lines(11));
  await page.waitForTimeout(50);
  await sheet.evaluate((el) => (el.scrollTop = 0));
  await tapSave();
  await expect(sheet.locator('#e-accept-back-error')).toHaveText('Up to 10 lines. This has 11.');
  await expect(sheet.getByLabel('Also accept for Back')).toBeFocused();
  expect((await focusLog(page)).filter((f) => f.id === 'e-accept-back').at(-1)).toEqual({ id: 'e-accept-back', described: 'e-accept-back-error e-accept-help', linesThere: true });
  await page.waitForTimeout(50);
  expect(await scrolled()).toBeGreaterThan(0);
  at = await placed('#e-accept-back-error');
  expect(at.aboveFooter).toBeGreaterThanOrEqual(11.5);
  expect(at.aboveFooter).toBeLessThanOrEqual(12.5);
  expect(at.belowTop).toBeGreaterThanOrEqual(0);

  // The same list, hidden by an unticked Type the answer (D146(4)), the sheet scrolled up: its line under that box.
  const sheetType = sheet.getByRole('checkbox', { name: 'Type the answer' });
  await sheetType.uncheck();
  await page.waitForTimeout(50);
  await sheet.evaluate((el) => (el.scrollTop = 0));
  await tapSave();
  await expect(sheet.locator('#e-type-error')).toHaveText('Also accept has 11 lines. Up to 10. Tick Type the answer to change it.');
  await expect(sheetType).toBeFocused();
  expect((await focusLog(page)).filter((f) => f.id === 'e-type').at(-1)).toEqual({ id: 'e-type', described: 'e-type-error e-type-help', linesThere: true });
  expect(await scrolled()).toBeGreaterThan(0);
  at = await placed('#e-type-error');
  expect(at.aboveFooter).toBeGreaterThanOrEqual(11.5);
  expect(at.aboveFooter).toBeLessThanOrEqual(12.5);
  expect(at.belowTop).toBeGreaterThanOrEqual(0);
  note = (await readAllStores(page)).notes[0] as Row;
  expect('acceptBack' in note).toBe(false);
  expect(note.acceptFront).toEqual(lines(10).split('\n'));
  await sheet.getByRole('button', { name: 'Cancel' }).click();
  await expect(sheet).toBeHidden();
});

test('J17 D146(2): the edit sheet keeps Save changes on screen; Tab leaves each field 12px clear of it; a status line never moves it', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Spanish', 'Blue');
  await page.getByLabel('Front', { exact: true }).fill('la manzana');
  await page.getByLabel('Back', { exact: true }).fill('the apple');
  await page.getByRole('checkbox', { name: 'Both directions' }).check();
  await page.getByRole('checkbox', { name: 'Type the answer' }).check();
  await page.getByLabel('Also accept for Back').fill('apple\nan apple');
  await page.getByLabel('Also accept for Front').fill('manzana');
  await page.getByRole('button', { name: `Save 2${NBSP}cards` }).click();
  await expect(status(page)).toHaveText(`Saved 2${NBSP}cards. Spanish has 2${NBSP}cards.`);
  await page.getByRole('link', { name: 'Close' }).click();
  const row = page.locator('.card-list').last().getByRole('button').first();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  const save = sheet.getByRole('button', { name: 'Save changes' });
  /** How far the focused control sits above the footer's top line. */
  const clearOfFooter = () =>
    page.evaluate(() => document.querySelector('.sheet-save')!.getBoundingClientRect().top - document.activeElement!.getBoundingClientRect().bottom);
  const open = async () => {
    await row.click();
    await expect(sheet).toBeVisible();
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  };

  for (const [w, h] of [
    [320, 640],
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await open();
    // Both Also accept fields show, so the sheet scrolls inside itself; Save changes is whole on screen at once.
    await expect(sheet.getByLabel('Also accept for Front')).toBeVisible();
    expect(await sheet.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    const sb = (await save.boundingBox())!;
    const shb = (await sheet.boundingBox())!;
    expect(sb.y).toBeGreaterThanOrEqual(shb.y);
    expect(sb.y + sb.height).toBeLessThanOrEqual(Math.min(shb.y + shb.height, h));
    // Tab from Back: Both directions, Type the answer, then each Also accept field, each ≥12px clear of the footer;
    // when Tab scrolled the sheet, by the least amount: 12px clear, no more.
    let scrolled = 0;
    for (const label of ['Both directions', 'Type the answer', 'Also accept for Back', 'Also accept for Front']) {
      const from = await sheet.evaluate((el) => el.scrollTop);
      await page.keyboard.press('Tab');
      await expect(sheet.getByLabel(label, { exact: true })).toBeFocused();
      await page.waitForTimeout(50);
      const gap = await clearOfFooter();
      expect(gap).toBeGreaterThanOrEqual(11.5);
      if ((await sheet.evaluate((el) => el.scrollTop)) !== from) {
        scrolled += 1;
        expect(gap).toBeLessThanOrEqual(12.5);
      }
    }
    // At 320×640 the fields start under the footer, so Tab has to scroll.
    if (w === 320) expect(scrolled).toBeGreaterThan(0);
    // A status line (a change, then Escape) with the sheet at its top: Save changes doesn't move.
    await sheet.getByLabel('Front', { exact: true }).fill('la manzana roja');
    // Past the frame in which a focused field is scrolled clear of the footer.
    await page.waitForTimeout(50);
    await sheet.evaluate((el) => (el.scrollTop = 0));
    let before = (await save.boundingBox())!;
    await page.keyboard.press('Escape');
    await expect(sheet.getByRole('status').filter({ hasText: 'Not closed' })).toBeVisible();
    let after = (await save.boundingBox())!;
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    // Again with the sheet scrolled to its end (the footer in its place above Delete both cards).
    await open();
    await sheet.getByLabel('Front', { exact: true }).fill('la manzana roja');
    await page.waitForTimeout(50);
    await sheet.evaluate((el) => (el.scrollTop = el.scrollHeight));
    before = (await save.boundingBox())!;
    await page.keyboard.press('Escape');
    await expect(sheet.getByRole('status').filter({ hasText: 'Not closed' })).toBeVisible();
    after = (await save.boundingBox())!;
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    // Delete both cards is there under the footer, at the end.
    const del = sheet.getByRole('button', { name: 'Delete both cards' });
    await del.scrollIntoViewIfNeeded();
    const db = (await del.boundingBox())!;
    const fb = (await sheet.locator('.sheet-save').boundingBox())!;
    expect(db.y).toBeGreaterThanOrEqual(fb.y + fb.height - 0.5);
    expect(db.y + db.height).toBeLessThanOrEqual(Math.min(shb.y + shb.height, h) + 0.5);
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await expect(sheet).toBeHidden();
  }
});

test('J17 --kb-offset (D145): Review follows the phone keyboard only while a typed card is at its question', async ({ page }) => {
  // A stand-in for the phone keyboard: a visual viewport whose height __keyboard(px) shrinks by px (QA-19D's way).
  await page.addInitScript(() => {
    const vv = new EventTarget();
    let kb = 0;
    const read: Record<string, () => number> = {
      height: () => window.innerHeight - kb,
      width: () => window.innerWidth,
      offsetTop: () => 0,
      offsetLeft: () => 0,
      pageTop: () => window.scrollY,
      pageLeft: () => window.scrollX,
      scale: () => 1,
    };
    for (const [k, get] of Object.entries(read)) Object.defineProperty(vv, k, { get });
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => vv });
    (window as unknown as { __keyboard: (px: number) => void }).__keyboard = (px) => {
      kb = px;
      vv.dispatchEvent(new Event('resize'));
    };
  });
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Numbers', 'Pink');
  await page.getByRole('checkbox', { name: 'Type the answer' }).check();
  await addTyped(page, 'Numbers', 1, 'uno', 'one');
  await addTyped(page, 'Numbers', 2, 'dos', 'two');
  await page.goto('./#/review');
  await atQuestion(page);
  const offset = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--kb-offset'));
  const sessionHeight = () => page.evaluate(() => document.querySelector('.session.is-review')!.getBoundingClientRect().height);
  const keyboard = (px: number) => page.evaluate((n) => (window as unknown as { __keyboard: (px: number) => void }).__keyboard(n), px);

  // The keyboard comes up (300px): the session ends at its top, with the question, the field and Check answer above it.
  await keyboard(300);
  await expect.poll(offset).toBe('300px');
  expect(await sessionHeight()).toBe(844 - 300);
  const q = (await page.locator('.rcard .t-card').boundingBox())!;
  const fb = (await field(page).boundingBox())!;
  const cb = (await check(page).boundingBox())!;
  expect(q.y).toBeGreaterThanOrEqual(0);
  expect(fb.y + fb.height).toBeLessThanOrEqual(cb.y);
  expect(cb.y + cb.height).toBeLessThanOrEqual(544);

  // After Check the answer shows and Review stops following it (the hook's `enabled` is off): the full height again.
  await field(page).fill('one');
  await check(page).click();
  await expect(keys(page)).toBeVisible();
  await expect.poll(offset).toBe('');
  expect(await sessionHeight()).toBe(844);

  // The next typed card at its question follows it again (the keyboard is still up), until it goes down.
  await rate(page, 'Good');
  await atQuestion(page);
  await expect.poll(offset).toBe('300px');
  expect(await sessionHeight()).toBe(544);
  await keyboard(0);
  await expect.poll(offset).toBe('0px');
  expect(await sessionHeight()).toBe(844);
});

test('J17 D146(5): each card at its question gets its own field (keyed by card and reps), so nothing typed carries over', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Numbers', 'Pink');
  await page.getByRole('checkbox', { name: 'Type the answer' }).check();
  await addTyped(page, 'Numbers', 1, 'uno', 'one');
  await addTyped(page, 'Numbers', 2, 'dos', 'two');
  await page.goto('./#/review');
  await atQuestion(page);
  await field(page).fill('abc');
  const first = await field(page).elementHandle();
  // Skip goes straight from one question to the next: a new element, empty (a reused one would keep its undo history).
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('button', { name: /Skip for this session/ }).click();
  await atQuestion(page);
  await expect(page.locator('.rcard .t-card')).toHaveText('dos');
  await expect(field(page)).toHaveValue('');
  expect(await first!.evaluate((el) => el.isConnected)).toBe(false);
});

test.describe('on a laptop (a fine pointer)', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test('J17 D146(3): Ctrl/⌘+Z in an untouched field undoes the last rating; typed, pasted or composed into, it is the field’s own; held, it undoes once', async ({ page }) => {
    await page.goto('./#/');
    await createDeck(page, 'Numbers', 'Pink');
    await page.getByRole('checkbox', { name: 'Type the answer' }).check();
    await addTyped(page, 'Numbers', 1, 'uno', 'one');
    await addTyped(page, 'Numbers', 2, 'dos', 'two');
    await addTyped(page, 'Numbers', 3, 'tres', 'three');
    await addTyped(page, 'Numbers', 4, 'cuatro', 'four');
    await addTyped(page, 'Numbers', 5, 'cinco', 'five');
    await page.goto('./#/review');
    expect(await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)).toBe(true);
    const card = page.locator('.rcard .t-card');
    const undoButton = page.getByRole('button', { name: 'Undo Good rating' });
    /** At its question (on a fine pointer the field has focus): type, Enter, then 3. */
    const answer = async (typed: string) => {
      await atQuestion(page);
      await expect(field(page)).toBeFocused();
      await page.keyboard.type(typed);
      await page.keyboard.press('Enter');
      await expect(keys(page)).toBeVisible();
      await page.waitForTimeout(GUARD_WAIT_MS);
      await page.keyboard.press('3');
    };

    await answer('one');
    await atQuestion(page);
    await expect(card).toHaveText('dos');
    expect(await countRecords(page, 'reviews')).toBe(1);
    // A held key's repeat on its own (no first press) never undoes.
    await field(page).dispatchEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, repeat: true, bubbles: true, cancelable: true });
    await page.waitForTimeout(300);
    expect(await countRecords(page, 'reviews')).toBe(1);
    await expect(card).toHaveText('dos');
    // A second rating, so a held key that undid more than once would show: back to "uno" with no reviews left.
    await answer('two');
    await atQuestion(page);
    await expect(card).toHaveText('tres');
    expect(await countRecords(page, 'reviews')).toBe(2);
    // Untouched, held down: one undo ("dos" comes back), and the rating before it stays.
    await page.keyboard.down('Control');
    await page.keyboard.down('z');
    await page.keyboard.down('z');
    await page.keyboard.down('z');
    await page.keyboard.up('z');
    await page.keyboard.up('Control');
    await expect(page.locator('.review-notice')).toHaveText('Your Good rating is undone.');
    await atQuestion(page);
    await expect(card).toHaveText('dos');
    await expect(field(page)).toHaveValue('');
    await page.waitForTimeout(300);
    expect(await countRecords(page, 'reviews')).toBe(1);
    await expect(card).toHaveText('dos');

    // Typed into, then emptied: Ctrl/⌘+Z is the field's own (the rating stays).
    await answer('two');
    await atQuestion(page);
    await expect(card).toHaveText('tres');
    await page.keyboard.type('x');
    await page.keyboard.press('Backspace');
    await expect(field(page)).toHaveValue('');
    await page.keyboard.press('ControlOrMeta+z');
    await page.waitForTimeout(300);
    expect(await countRecords(page, 'reviews')).toBe(2);
    await expect(card).toHaveText('tres');
    await expect(undoButton).toBeVisible();

    // Pasted into (even with nothing pasted): the field's own too.
    await field(page).fill('three');
    await page.keyboard.press('Enter');
    await expect(keys(page)).toBeVisible();
    await page.waitForTimeout(GUARD_WAIT_MS);
    await page.keyboard.press('3');
    await atQuestion(page);
    await expect(card).toHaveText('cuatro');
    await field(page).dispatchEvent('paste');
    await page.keyboard.press('ControlOrMeta+z');
    await page.waitForTimeout(300);
    expect(await countRecords(page, 'reviews')).toBe(3);
    await expect(card).toHaveText('cuatro');

    // An input method started composing (nothing committed yet, no input event): the field's own too.
    await field(page).fill('four');
    await page.keyboard.press('Enter');
    await expect(keys(page)).toBeVisible();
    await page.waitForTimeout(GUARD_WAIT_MS);
    await page.keyboard.press('3');
    await atQuestion(page);
    await expect(card).toHaveText('cinco');
    await field(page).dispatchEvent('compositionstart', { data: '' });
    await page.keyboard.press('ControlOrMeta+z');
    await page.waitForTimeout(300);
    expect(await countRecords(page, 'reviews')).toBe(4);
    await expect(card).toHaveText('cinco');
    await expect(undoButton).toBeVisible();
  });
});
