// J13, R-A review controls (D126, D133, D135; mockups/r-a-plan.md §7 test 17 and parts of §8's RA-1 to
// RA-4). The keys: a held key's repeat is ignored, 1–4 do nothing before the answer shows, Space never
// rates, D16's 400 ms guard applies to keys, and typing in the edit sheet only changes text. Then Undo,
// Skip, Set aside, Flag and Continue, through the UI, counting what IndexedDB holds.
import { expect, test, type Page } from '@playwright/test';
import { GUARD_WAIT_MS, addCards, countRecords, createDeck, rate, readAllStores, showAnswer } from './helpers';

const NBSP = ' ';
type Row = Record<string, unknown>;
const cardRows = async (page: Page) => ((await readAllStores(page)).cards as Row[]).filter(Boolean);
const keys = (page: Page) => page.getByRole('group', { name: 'How well did you know it?' });
const more = (page: Page) => page.getByRole('button', { name: 'More actions' });
const menu = (page: Page) => page.getByRole('dialog', { name: 'This card' });

/** The scheduling fields (SCHED_KEYS) of a stored card, as JSON values. */
const SCHED = ['stability', 'stabilityFast', 'difficulty', 'dueAt', 'lastReviewAt', 'state', 'scheduleStatus', 'cardId', 'reps', 'lapses', 'scheduledDays', 'learningStep'];
const sched = (row: Row) => Object.fromEntries(SCHED.map((k) => [k, row[k]]));

/** Sends one keydown to the page, as a held key's auto-repeat would (repeat: true). */
function repeatKeydown(page: Page, key: string, code: string) {
  return page.evaluate(
    ([k, c]) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: c, repeat: true, bubbles: true, cancelable: true })),
    [key, code],
  );
}

async function threeCards(page: Page) {
  await page.goto('./#/');
  await createDeck(page, 'Bio', 'Green');
  await addCards(page, 'Bio', [
    ['Osmosis', 'Water through a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
    ['Cristae', 'Folds of the inner membrane'],
  ]);
  await page.goto('./#/');
}

test('J13: Space and 1–4 (test 17): repeats ignored, nothing before the answer, Space never rates, the 400 ms guard holds, and the edit sheet types normally', async ({ page }) => {
  await threeCards(page);
  await page.getByRole('main').getByRole('link', { name: 'Review 3 cards' }).click();
  const show = page.getByRole('button', { name: 'Show answer' });
  await expect(show).toBeVisible();
  await expect(show).toHaveAttribute('aria-keyshortcuts', 'Space');
  await page.waitForTimeout(GUARD_WAIT_MS);

  // 1–4 before the answer shows: nothing.
  for (const k of ['1', '2', '3', '4']) await page.keyboard.press(k);
  await expect(keys(page)).toHaveCount(0);
  expect(await countRecords(page, 'reviews')).toBe(0);

  // A held Space's repeat does nothing; a fresh Space shows the answer and writes nothing.
  await repeatKeydown(page, ' ', 'Space');
  await expect(keys(page)).toHaveCount(0);
  await page.keyboard.press('Space');
  // D16: a key pressed straight after the answer appears does nothing.
  await page.keyboard.press('3');
  await expect(keys(page)).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(0);
  for (const [i, k] of ['1', '2', '3', '4'].entries()) await expect(keys(page).getByRole('button').nth(i)).toHaveAttribute('aria-keyshortcuts', k);
  // Key caps are for laptops and desktops only: none on this phone.
  await expect(page.locator('.k-cap').first()).toBeHidden();

  // Space never rates, even long after the answer shows; a held 3's repeat does nothing.
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.keyboard.press('Space');
  await repeatKeydown(page, '3', 'Digit3');
  await page.waitForTimeout(200);
  expect(await countRecords(page, 'reviews')).toBe(0);
  await expect(keys(page)).toBeVisible();

  // 3 writes exactly one rating, Good; the next card's question appears with Undo in the header.
  await page.keyboard.press('3');
  await expect(show).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(1);
  const [review] = (await readAllStores(page)).reviews as Row[];
  expect(review.rating).toBe(3);
  await expect(page.getByRole('button', { name: 'Undo Good rating' })).toBeVisible();

  // In the menu and in the edit sheet, digits and spaces are ordinary input.
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.keyboard.press('Space');
  await expect(keys(page)).toBeVisible();
  await more(page).click();
  await expect(menu(page)).toBeVisible();
  for (const k of ['1', '2', '3', '4']) await page.keyboard.press(k);
  await expect(menu(page)).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(1);
  await menu(page).getByRole('button', { name: 'Edit this card' }).click();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  await expect(sheet).toBeVisible();
  const back = sheet.getByLabel('Back');
  const was = await back.inputValue();
  await back.press('End');
  await page.keyboard.type(' 1 2 3 4 ');
  await expect(back).toHaveValue(`${was} 1 2 3 4 `);
  expect(await countRecords(page, 'reviews')).toBe(1);
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  await expect(more(page)).toBeFocused();
  await expect(keys(page)).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(1);
});

test('J13: Undo puts the card back exactly, at its question, and works from Done (RA-1)', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Bio', 'Green');
  await addCards(page, 'Bio', [
    ['Osmosis', 'Water through a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
  ]);
  await page.goto('./#/');
  const before = await cardRows(page);
  await page.getByRole('main').getByRole('link', { name: 'Review 2 cards' }).click();
  const count = page.locator('.session-bar .count');
  await expect(count).toHaveText(`2${NBSP}left`);
  const first = (await page.locator('.rcard .t-card').innerText()).trim();
  await showAnswer(page);
  await rate(page, 'Good');
  await expect(count).toHaveText(`1${NBSP}left`);
  expect(await countRecords(page, 'reviews')).toBe(1);

  const undo = page.getByRole('button', { name: 'Undo Good rating' });
  await undo.click();
  await expect(page.locator('.review-notice')).toHaveText('Your Good rating is undone.');
  await expect(page.locator('.rcard .t-card')).toHaveText(first);
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeFocused();
  await expect(count).toHaveText(`2${NBSP}left`);
  await expect(undo).toHaveCount(0);
  expect(await countRecords(page, 'reviews')).toBe(0);
  const after = await cardRows(page);
  for (const c of after) expect(sched(c)).toEqual(sched(before.find((b) => b.id === c.id)!));

  // Rate both; Done offers Undo last rating above Back to home. It returns to that card, at its question.
  await showAnswer(page);
  await rate(page, 'Good');
  await showAnswer(page);
  await rate(page, 'Easy');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(2);
  const undoDone = page.getByRole('button', { name: 'Undo last rating' });
  await expect(undoDone).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to home' })).toBeVisible();
  await page.waitForTimeout(GUARD_WAIT_MS);
  await undoDone.click();
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();
  await expect(count).toHaveText(`1${NBSP}left`);
  expect(await countRecords(page, 'reviews')).toBe(1);
  // A second undo isn't offered: only the last rating can be undone.
  await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);
});

test('J13: Skip, Set card aside and Flag for later from the menu; Bring card back on the deck page (RA-3)', async ({ page }) => {
  await threeCards(page);
  const before = await cardRows(page);
  await page.getByRole('main').getByRole('link', { name: 'Review 3 cards' }).click();
  const count = page.locator('.session-bar .count');
  await expect(count).toHaveText(`3${NBSP}left`);

  // Skip: the count drops, nothing is written, and Today still counts it.
  const skipped = (await page.locator('.rcard .t-card').innerText()).trim();
  await more(page).click();
  await menu(page).getByRole('button', { name: 'Skip for this session' }).click();
  await expect(menu(page)).toBeHidden();
  await expect(page.locator('.review-notice')).toHaveText('Skipped. That card stays due for next time.');
  await expect(count).toHaveText(`2${NBSP}left`);
  await expect(page.locator('.rcard .t-card')).not.toHaveText(skipped);
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeFocused();
  expect(await countRecords(page, 'reviews')).toBe(0);
  expect(await cardRows(page)).toEqual(before);

  // Set aside: the count drops; Today's count drops by one.
  const asideFront = (await page.locator('.rcard .t-card').innerText()).trim();
  await more(page).click();
  await menu(page).getByRole('button', { name: 'Set card aside' }).click();
  await expect(page.locator('.review-notice')).toHaveText('Set aside. Bring it back from its deck page.');
  await expect(count).toHaveText(`1${NBSP}left`);

  // Flag the last card: no count changes.
  await more(page).click();
  await menu(page).getByRole('button', { name: 'Flag for later' }).click();
  await expect(page.locator('.review-notice')).toHaveText("Flagged. It's listed on its deck page.");
  await expect(more(page)).toBeFocused();
  await expect(count).toHaveText(`1${NBSP}left`);
  await more(page).click();
  await expect(menu(page).getByRole('button', { name: /Remove flag/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await expect(more(page)).toBeFocused();
  expect(await countRecords(page, 'reviews')).toBe(0);

  await page.getByRole('link', { name: 'End session. Your ratings are saved.' }).click();
  await expect(page.getByRole('main').getByRole('link', { name: 'Review 2 cards' })).toBeVisible();

  // The deck page: the cover counts it, the section lists both, and Bring card back restores it exactly.
  await page.getByRole('region', { name: 'Decks' }).getByRole('link', { name: /^Bio/ }).click();
  await expect(page.locator('.deck-cover .counts')).toHaveText(`3${NBSP}cards, 2${NBSP}due, 1${NBSP}set${NBSP}aside`);
  const section = page.getByRole('region', { name: 'Flagged and set aside' });
  await expect(section.getByRole('listitem')).toHaveCount(2);
  await expect(section.getByRole('button', { name: new RegExp(asideFront) })).toContainText('Set aside');
  await section.getByRole('button', { name: new RegExp(asideFront) }).click();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  await expect(sheet).toContainText("It doesn't come up in reviews until you bring it back.");
  await sheet.getByRole('button', { name: 'Bring card back' }).click();
  await expect(sheet.getByRole('status').filter({ hasText: 'Brought back.' })).toHaveText("Brought back. It's in your reviews again.");
  await expect(sheet.getByRole('heading', { name: 'Edit card' })).toBeFocused();
  await sheet.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.deck-cover .counts')).toHaveText(`3${NBSP}cards, 3${NBSP}due`);
  const now = await cardRows(page);
  for (const c of now) expect(sched(c)).toEqual(sched(before.find((b) => b.id === c.id)!));
});

test('J13: Continue after a reload resumes at the question of the card on screen, with nothing written twice (RA-4)', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await addCards(page, 'Biology', [
    ['Osmosis', 'Water through a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
    ['Cristae', 'Folds of the inner membrane'],
    ['ATP synthase', 'Makes ATP as H+ flows through it'],
  ]);
  await page.goto('./#/decks');
  await page.getByRole('link', { name: /^Biology/ }).click();
  await page.getByRole('link', { name: 'Review 4 cards' }).click();
  await showAnswer(page);
  await rate(page, 'Good');
  await showAnswer(page);
  await rate(page, 'Good');
  await showAnswer(page);
  const third = (await page.locator('.rcard .t-card').innerText()).trim();
  await expect(page.locator('.rcard .answer')).toBeVisible();

  // Test 15 (LS-19B): a reload right here resumes card 3 at its question, the answer hidden, and writes
  // nothing: still exactly 2 reviews.
  await page.reload();
  await expect(page.locator('.rcard .t-card')).toHaveText(third);
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();
  await expect(page.locator('.rcard .answer')).toHaveCount(0);
  await expect(keys(page)).toHaveCount(0);
  await expect(page.locator('.session-bar .count')).toHaveText(`2${NBSP}left`);
  expect(await countRecords(page, 'reviews')).toBe(2);

  // A reload lands on Today (as a locked phone coming back to the app would): Continue Biology.
  await page.goto('./#/');
  await page.reload();
  const cont = page.getByRole('main').getByRole('link', { name: 'Continue Biology' });
  await expect(cont).toBeVisible();
  // R-H §5.2 (D192): Study's one number is the session's "2 cards left"; the line keeps what's done and the time.
  await expect(page.locator('.study-band .due-focus')).toHaveText(/^2\scards left$/);
  await expect(page.locator('#lead-note')).toContainText('2 reviewed so far. Under a minute.');
  await expect(page.getByRole('main').getByRole('link', { name: /^Review/ })).toHaveCount(0);
  await cont.click();
  await expect(page.locator('.rcard .t-card')).toHaveText(third);
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible(); // at its question
  await expect(page.locator('.session-bar .count')).toHaveText(`2${NBSP}left`);
  expect(await countRecords(page, 'reviews')).toBe(2);
  // Undo isn't offered after a reload.
  await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);

  // A double tap on a key after resuming writes one review.
  await showAnswer(page);
  await page.waitForTimeout(GUARD_WAIT_MS);
  await keys(page).getByRole('button', { name: /^Good/ }).dblclick();
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(3);
  await showAnswer(page);
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  await expect(page.locator('.done-count')).toHaveText(`4${NBSP}cards reviewed.`);
  expect(await countRecords(page, 'reviews')).toBe(4);
  // Done clears the record: Today has no Continue.
  await page.getByRole('link', { name: 'Back to home' }).click();
  await expect(page.getByText('Nothing due right now')).toBeVisible();
  await expect(page.getByRole('link', { name: /Continue/ })).toHaveCount(0);
});

/** Another open window acts on a card: writes `patch` into its stored row, as that window's save would. */
function otherWindowPatchesCard(page: Page, front: string, patch: 'set-aside') {
  return page.evaluate(
    ([f, p]) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('nigiri');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['notes', 'cards'], 'readwrite');
          const store = tx.objectStore('cards');
          // R-C1: the text is on the note; the card is the note's forward card.
          const notes = tx.objectStore('notes').getAll();
          notes.onsuccess = () => {
            const note = (notes.result as { id: string; front: string }[]).find((n) => n.front === f)!;
            const all = store.getAll();
            all.onsuccess = () => {
              const card = (all.result as { noteId: string; slot: string }[]).find((c) => c.noteId === note.id && c.slot === 'fwd')!;
              if (p === 'set-aside') store.put({ ...card, suspendedAt: new Date() });
            };
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [front, patch] as const,
  );
}

test('J13: an Undo from Done that lands on Done again reads the streak and the goal again, and focus goes to Back to home (CR-19A F1)', async ({ page }) => {
  await page.goto('./#/settings');
  const goal = page.getByRole('radio', { name: /^200 XP a day/ });
  await goal.click();
  await expect(goal).toBeChecked();
  await expect.poll(async () => ((await readAllStores(page)).settings[0] as Row).dailyGoalXp).toBe(200);
  await page.goto('./#/');
  await createDeck(page, 'Bio', 'Green');
  await addCards(page, 'Bio', [['Osmosis', 'Water through a membrane']]);
  await page.goto('./#/');

  // The only review today: Done shows the streak and the goal with it (15 written + 10 reviewed + the 20 bonus).
  await page.getByRole('main').getByRole('link', { name: 'Review 1 card' }).click();
  await showAnswer(page);
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  await expect(page.locator('.done-count')).toHaveText(`1${NBSP}card reviewed.`);
  await expect(page.locator('.done-streak-line')).toHaveText(`1${NBSP}day in a row.`);
  await expect(page.locator('.done-goal-row')).toHaveText('Daily goal45 of 200 XP');

  // Another window sets the card aside meanwhile; its schedule is unchanged, so the undo goes through,
  // but the restored card can't be shown, so the session is Done again.
  await otherWindowPatchesCard(page, 'Osmosis', 'set-aside');
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.getByRole('button', { name: 'Undo last rating' }).click();
  // UI-CRIT-19B: Done can't show the card, so the line says where it is. R-B §0: it was set aside in the
  // other window, so the line says so ("still due" is for a card skipped in this session).
  await expect(page.locator('.done-zone .status')).toHaveText('Your Good rating is undone. That card is set aside.');
  expect(await countRecords(page, 'reviews')).toBe(0);
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  // Read again: no review today, so no "1 day in a row", no count, and the goal is back to 15.
  await expect(page.locator('.done-goal-row')).toHaveText('Daily goal15 of 200 XP');
  await expect(page.locator('.done-streak')).toHaveCount(0);
  await expect(page.locator('.done-count')).toHaveCount(0);
  await expect(page.getByText('day in a row')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo last rating' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Back to home' })).toBeFocused();
});

test('J13: an Undo that fails to save keeps Undo, says so in red, and puts focus back on it (CR-19A H2)', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Bio', 'Green');
  await addCards(page, 'Bio', [
    ['Osmosis', 'Water through a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
  ]);
  await page.goto('./#/');
  await page.getByRole('main').getByRole('link', { name: 'Review 2 cards' }).click();
  await showAnswer(page);
  await rate(page, 'Good');
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();
  const undo = page.getByRole('button', { name: 'Undo Good rating' });
  await expect(undo).toBeVisible();

  // Deleting a record fails in this tab for a moment (as a full or broken disk would): the undo can't save.
  await page.evaluate(() => {
    const w = window as unknown as { __del?: typeof IDBObjectStore.prototype.delete };
    w.__del = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete = function () {
      throw new DOMException('dev: delete made to fail', 'UnknownError');
    };
  });
  await undo.click();
  await expect(page.locator('.review-notice.is-error')).toHaveText('Not saved. Tap Undo again.');
  await expect(undo).toBeEnabled();
  await expect(undo).toBeFocused();
  expect(await countRecords(page, 'reviews')).toBe(1);

  // Storage works again: the next tap undoes it.
  await page.evaluate(() => {
    const w = window as unknown as { __del: typeof IDBObjectStore.prototype.delete };
    IDBObjectStore.prototype.delete = w.__del;
  });
  await undo.click();
  await expect(page.locator('.review-notice')).toHaveText('Your Good rating is undone.');
  expect(await countRecords(page, 'reviews')).toBe(0);
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeFocused();
});

/** Deleting a record fails in this tab (as a full or broken disk would), or works again. */
function breakDeletes(page: Page, broken: boolean) {
  return page.evaluate((b) => {
    const w = window as unknown as { __del?: typeof IDBObjectStore.prototype.delete };
    if (b) {
      w.__del = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.delete = function () {
        throw new DOMException('dev: delete made to fail', 'UnknownError');
      };
    } else IDBObjectStore.prototype.delete = w.__del!;
  }, broken);
}

test.describe('on a laptop (a fine pointer)', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test('J13: a Ctrl/⌘+Z that fails to save leaves focus where it was, so the next Ctrl/⌘+Z undoes it (CR-19B F2)', async ({ page }) => {
    await page.goto('./#/');
    await createDeck(page, 'Bio', 'Green');
    await addCards(page, 'Bio', [
      ['Osmosis', 'Water through a membrane'],
      ['Glycolysis', 'In the cytoplasm'],
    ]);
    await page.goto('./#/');
    await page.getByRole('main').getByRole('link', { name: 'Review 2 cards' }).click();
    expect(await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)).toBe(true);
    const first = (await page.locator('.rcard .t-card').innerText()).trim();
    await showAnswer(page);
    await rate(page, 'Good');
    const show = page.getByRole('button', { name: 'Show answer' });
    await expect(show).toBeFocused();
    await expect(page.getByRole('button', { name: 'Undo Good rating' })).toBeVisible();

    await breakDeletes(page, true);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.locator('.review-notice.is-error')).toHaveText('Not saved. Tap Undo again.');
    await expect(page.getByRole('button', { name: 'Undo Good rating' })).toBeEnabled();
    // Focus stays on Show answer (never moved to Undo, where the keys don't act).
    await expect(show).toBeFocused();
    expect(await countRecords(page, 'reviews')).toBe(1);

    // Storage works again: the next Ctrl/⌘+Z, from the same spot, undoes it.
    await breakDeletes(page, false);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.locator('.review-notice')).toHaveText('Your Good rating is undone.');
    expect(await countRecords(page, 'reviews')).toBe(0);
    await expect(page.locator('.rcard .t-card')).toHaveText(first);
    await expect(show).toBeFocused();
  });
});
