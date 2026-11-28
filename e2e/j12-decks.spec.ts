// J12, v3 revision 1 Part A (D119-D124): Edit deck (rename, colour), the safe deck delete with its
// dialog, Export backup from the dialog and Settings' last-export line, and Edit during a review.
// QA's A-1 to A-5, as far as a browser journey can take them.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { addCards, countRecords, createDeck, rate, readAllStores, showAnswer } from './helpers';

const LONG = 'Advanced Placement Biology unit 4: cellular respiration, photosynthesis, enzymes';

type Row = Record<string, unknown>;
const rows = async (page: Page) => (await readAllStores(page)) as unknown as Record<'decks' | 'cards' | 'reviews' | 'tests' | 'settings', Row[]>;

async function openEditDeck(page: Page, name: string) {
  await page.goto('./#/decks');
  await page.getByRole('link', { name: new RegExp(`^${name}`) }).first().click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await page.getByRole('link', { name: 'Edit deck' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit deck' })).toBeVisible();
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('J12: rename a deck to a long name and recolour it; the schedule is untouched, and an empty name saves nothing', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Bio', 'Green');
  await addCards(page, 'Bio', [
    ['Osmosis', 'Water through a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
  ]);
  // One rating, so a card has real schedule fields to compare.
  await page.goto('./#/');
  await page.getByRole('main').getByRole('link', { name: 'Review 2 cards' }).click();
  await showAnswer(page);
  await rate(page, 'Good');
  await page.goto('./#/');
  const before = await rows(page);

  await openEditDeck(page, 'Bio');
  const field = page.getByLabel('Deck name');
  await expect(field).toHaveValue('Bio');
  await expect(page.getByRole('radio', { name: 'Green' })).toBeChecked();
  // Empty: the error under the field, focus there, nothing saved.
  await field.fill('   ');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Write a name for the deck.')).toBeVisible();
  await expect(field).toBeFocused();
  expect((await rows(page)).decks).toEqual(before.decks);

  await field.fill(LONG);
  await page.getByRole('radio', { name: 'Purple' }).check();
  await page.getByRole('button', { name: 'Save changes' }).click();
  // Back on the deck page, its heading focused: the new name is the confirmation.
  const heading = page.getByRole('heading', { level: 1, name: LONG });
  await expect(heading).toBeFocused();
  expect(await noSidewaysScroll(page)).toBe(true);

  const after = await rows(page);
  expect(after.decks).toEqual([{ ...before.decks[0], name: LONG, colour: 'purple' }]);
  expect(after.cards).toEqual(before.cards);
  expect(after.reviews).toEqual(before.reviews);
  expect(after.tests).toEqual(before.tests);

  // The new name shows on the Decks tab and Today after a reload, with no sideways scroll.
  await page.reload();
  await expect(heading).toBeVisible();
  await page.goto('./#/decks');
  await expect(page.getByText(LONG)).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);
  await page.goto('./#/');
  await expect(page.getByText(LONG).first()).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);
});

/** Deck A (2 cards, 1 review, an Add card draft) and deck B (1 card), through the UI. */
async function twoDecks(page: Page) {
  await page.goto('./#/');
  await createDeck(page, 'Deck A', 'Green');
  await addCards(page, 'Deck A', [
    ['Osmosis', 'Water through a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
  ]);
  await page.goto('./#/');
  await createDeck(page, 'Deck B', 'Blue');
  await addCards(page, 'Deck B', [['Erie Canal', '1825']]);
  await page.goto('./#/');
  await page.getByRole('main').getByRole('link', { name: 'Review 3 cards' }).click();
  await showAnswer(page);
  await rate(page, 'Good');
  await page.goto('./#/');
  // A half-typed card in A (D24's draft).
  await page.goto('./#/decks');
  await page.getByRole('link', { name: /^Deck A/ }).click();
  await page.getByRole('main').getByRole('link', { name: /Add card/ }).first().click();
  await page.getByLabel('Front').fill('Half-typed');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('nigiri:draft'))).toContain('Half-typed');
  await page.goto('./#/');
}

test('J12: delete a deck: the dialog lists what goes, Export works there, and only that deck is gone', async ({ page }) => {
  await twoDecks(page);
  // CR-13 m3: decks from before onboarding. Every journey starts with the flag set (storageState), so
  // it's removed here; startup puts it back because there are decks, and Today shows, not onboarding.
  const flag = () => page.evaluate(() => localStorage.getItem('nigiri-onboarded'));
  await page.evaluate(() => localStorage.removeItem('nigiri-onboarded'));
  expect(await flag()).toBeNull();
  await page.reload();
  // R-A (D133): twoDecks' session from Today rated one card and has 2 left, so Today offers to continue it.
  await expect(page.getByRole('main').getByRole('link', { name: 'Continue review' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip intro' })).toHaveCount(0);
  expect(await flag()).toBe('1');
  const before = await rows(page);
  const deckA = before.decks.find((d) => d.name === 'Deck A')!;
  const deckB = before.decks.find((d) => d.name === 'Deck B')!;

  await openEditDeck(page, 'Deck A');
  const del = page.getByRole('button', { name: 'Delete deck' });
  await del.click();
  const dialog = page.getByRole('alertdialog', { name: 'Delete Deck A?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('2 cards and their review history')).toBeVisible();
  await expect(dialog.getByText("This can't be undone. To keep a copy, export a backup first.")).toBeVisible();
  const text = await dialog.innerText();
  expect(text).not.toMatch(/\b(lost|lose|behind|go down)\b/i);
  // Focus starts on Cancel; Escape cancels and focus goes back to Delete deck.
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(del).toBeFocused();
  expect(await countRecords(page, 'cards')).toBe(3);

  // Export backup from the dialog: the file, the line under the button, and the per-device record.
  await del.click();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export backup' }).click();
  expect((await download).suggestedFilename()).toMatch(/^nigiri-backup-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(dialog.getByText(/^Exported\. Look for nigiri-backup-/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('nigiri:last-export'))).toMatch(/^\d{4}-\d{2}-\d{2}T/);

  // A double tap deletes once, with no error; Decks says so, its heading focused.
  await dialog.getByRole('button', { name: 'Delete deck' }).dblclick();
  const decksHeading = page.getByRole('heading', { level: 1, name: 'Decks' });
  await expect(decksHeading).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Deleted Deck A.' })).toBeVisible();

  const after = await rows(page);
  const aCards = new Set(before.cards.filter((c) => c.deckId === deckA.id).map((c) => c.id));
  expect(after.decks).toEqual([deckB]);
  expect(after.cards).toEqual(before.cards.filter((c) => c.deckId === deckB.id));
  expect(after.reviews.some((r) => r.deckId === deckA.id || aCards.has(r.cardId as string))).toBe(false);
  expect(after.reviews).toEqual(before.reviews.filter((r) => r.deckId === deckB.id));
  expect(await page.evaluate(() => localStorage.getItem('nigiri:draft'))).toBeNull();

  // A reload doesn't repeat the line; B is still there.
  await page.reload();
  await expect(page.getByRole('link', { name: /^Deck B/ })).toBeVisible();
  await expect(page.getByText('Deleted Deck A.')).toHaveCount(0);

  // Delete the last deck too: a reload lands on Today, never onboarding (the flag startup set stays).
  await openEditDeck(page, 'Deck B');
  await page.getByRole('button', { name: 'Delete deck' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete deck' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Make your first deck' })).toBeFocused();
  await page.goto('./#/');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Make your first deck' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip intro' })).toHaveCount(0);
  expect(await flag()).toBe('1');
});

test('J12: a delete that fails keeps the dialog and every record, and says what to tap', async ({ page }) => {
  // Dexie keeps the database's own transaction function from when it opened, so the switch that makes
  // storage refuse writes is installed before the app loads and turned on only when it's needed.
  await page.addInitScript(() => {
    const w = window as unknown as { __refuseWrites?: boolean };
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...args: Parameters<IDBDatabase['transaction']>) {
      if (w.__refuseWrites && args[1] === 'readwrite') throw new DOMException('Writes refused for the test', 'UnknownError');
      return real.apply(this, args);
    } as IDBDatabase['transaction'];
  });
  await twoDecks(page);
  const before = await rows(page);
  await openEditDeck(page, 'Deck A');
  await page.getByRole('button', { name: 'Delete deck' }).click();
  const dialog = page.getByRole('alertdialog');
  await page.evaluate(() => {
    (window as unknown as { __refuseWrites?: boolean }).__refuseWrites = true;
  });
  await dialog.getByRole('button', { name: 'Delete deck' }).click();
  await expect(dialog.getByText('Not deleted. Nothing changed. Tap Delete deck again.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Delete deck' })).toBeFocused();
  await page.reload();
  expect(await rows(page)).toEqual(before);
});

test('J12: the backup tile says when this browser last exported; Restore leaves that line alone', async ({ page }) => {
  await page.goto('./#/settings');
  await expect(page.getByText('Your cards are saved only in this browser, on this device. Export a backup now and then to keep a copy.')).toBeVisible();
  await expect(page.getByText('Not exported from this browser yet.')).toBeVisible();
  await expect(page.getByText('Replaces every deck and card in this browser.')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup' }).click();
  const file = await download;
  await expect(page.getByText(/^Last exported today at /)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^Last exported today at /)).toBeVisible();
  // The file has no last-export field; restoring it changes neither the line nor the theme.
  const path = await file.path();
  const text = readFileSync(path, 'utf8');
  expect(text).not.toContain('last-export');
  const stamp = await page.evaluate(() => localStorage.getItem('nigiri:last-export'));
  await page.locator('input[type="file"]').setInputFiles(path);
  // The confirm talks about this browser, not a phone (D119, D124).
  const confirm = page.getByRole('dialog', { name: 'Replace everything in this browser?' });
  await expect(confirm).toContainText('This browser has no decks yet. The backup brings in 0 decks and 0 cards.');
  await expect(confirm).not.toContainText(/phone/i);
  await page.getByRole('button', { name: 'Replace everything' }).click();
  await expect(page.getByText(/^Restored\./)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('nigiri:last-export'))).toBe(stamp);
  await expect(page.getByText(/^Last exported today at /)).toBeVisible();
});

test('J12: Edit during a review changes the text only, keeps the answer showing, and a Good after it saves one review', async ({ page, context }) => {
  await page.goto('./#/');
  await createDeck(page, 'Bio', 'Green');
  await addCards(page, 'Bio', [
    ['Osmosis', 'Water through a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
  ]);
  await page.goto('./#/');
  const cardsBefore = (await rows(page)).cards;
  await page.getByRole('main').getByRole('link', { name: 'Review 2 cards' }).click();
  // R-A (D135): Edit is in the ⋯ menu ("This card"), after Show answer only.
  const more = page.getByRole('button', { name: 'More actions' });
  const edit = page.getByRole('button', { name: 'Edit this card' });
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();
  await more.click();
  await expect(page.getByRole('dialog', { name: 'This card' })).toBeVisible();
  await expect(edit).toHaveCount(0);
  await page.getByRole('dialog', { name: 'This card' }).getByRole('button', { name: 'Close' }).click();
  await expect(more).toBeFocused();
  await showAnswer(page);
  const shownFront = (await page.locator('.rcard .t-card').innerText()).trim();
  await more.click();
  await edit.click();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Delete card' })).toHaveCount(0);
  // The review behind can't be reached: Tab stays in the sheet, and the keys are inert.
  await expect(page.locator('.session-wrap[inert]')).toHaveCount(1);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.keys'))).toBe(false);
  }
  await sheet.getByLabel('Front').fill(`${shownFront} (fixed)`);
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('.rcard .t-card')).toHaveText(`${shownFront} (fixed)`);
  await expect(page.getByRole('group', { name: 'How well did you know it?' })).toBeVisible(); // the answer still shows
  await expect(more).toBeFocused();
  expect(await countRecords(page, 'reviews')).toBe(0);
  const edited = (await rows(page)).cards;
  for (const c of edited) {
    const was = cardsBefore.find((b) => b.id === c.id)!;
    expect({ ...c, front: was.front }).toEqual(was); // only the text changed
  }
  // A Good afterwards writes exactly one review.
  await rate(page, 'Good');
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(1);

  // The second card is deleted in another tab while it's being edited here: no review, the next card (Done).
  await showAnswer(page);
  await more.click();
  await edit.click();
  await expect(sheet).toBeVisible();
  const other = await context.newPage();
  await other.goto('./#/decks');
  await other.getByRole('link', { name: /^Bio/ }).click();
  const secondFront = (await page.locator('.rcard .t-card').innerText()).trim();
  other.on('dialog', (d) => void d.accept());
  await other.getByRole('button', { name: new RegExp(secondFront) }).click();
  await other.getByRole('button', { name: 'Delete card' }).click();
  await expect(other.getByRole('button', { name: new RegExp(secondFront) })).toHaveCount(0);
  await other.close();
  await sheet.getByLabel('Back').fill('Changed after it was deleted');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(1);
  expect(await countRecords(page, 'cards')).toBe(1);
});

test('J12: a card deleted elsewhere while it is being edited: one line, the next card, focus on its Show answer (CR-13 m4)', async ({ page, context }) => {
  await page.goto('./#/');
  await createDeck(page, 'Bio', 'Green');
  await addCards(page, 'Bio', [
    ['Osmosis', 'Water through a membrane'],
    ['Glycolysis', 'In the cytoplasm'],
    ['Cristae', 'Folds of the inner membrane'],
  ]);
  await page.goto('./#/');
  await page.getByRole('main').getByRole('link', { name: 'Review 3 cards' }).click();
  await showAnswer(page);
  const shown = (await page.locator('.rcard .t-card').innerText()).trim();
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('button', { name: 'Edit this card' }).click();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  await expect(sheet).toBeVisible();
  const other = await context.newPage();
  other.on('dialog', (d) => void d.accept());
  await other.goto('./#/decks');
  await other.getByRole('link', { name: /^Bio/ }).click();
  await other.getByRole('button', { name: new RegExp(shown) }).click();
  await other.getByRole('button', { name: 'Delete card' }).click();
  await expect(other.getByRole('button', { name: new RegExp(shown) })).toHaveCount(0);
  await other.close();
  await sheet.getByLabel('Back').fill('Changed after it was deleted');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('.review-notice')).toHaveText("That card isn't here anymore.");
  await expect(page.getByRole('status').filter({ hasText: "That card isn't here anymore." })).toHaveCount(1);
  await expect(page.locator('.rcard .t-card')).not.toHaveText(shown);
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeFocused();
  expect(await countRecords(page, 'reviews')).toBe(0);
  expect(await countRecords(page, 'cards')).toBe(2);
});
