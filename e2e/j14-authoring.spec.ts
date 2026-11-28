// J14, R-B faster authoring (D137, D138; mockups/r-b-plan.md §7 RB-1 to RB-4). Bold and List keep the field's
// focus and selection; Enter on a list line carries the list on; Preview; the bar and Save card above a short
// "keyboard open" window; Enter, composing and Ctrl/⌘+Enter (even held); drafts across chips and a reload;
// Paste a list from check to Add N cards, a double tap, a reload and 140 lines; the notes under Front.
// Everything through the UI, counting what IndexedDB holds.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addCards, cardsWithText, countRecords, createDeck, readAllStores } from './helpers';

const NBSP = '\u00A0';
type Row = Record<string, unknown>;
const cardRows = async (page: Page): Promise<Row[]> => cardsWithText(page);

const front = (page: Page) => page.getByLabel('Front', { exact: true });
const back = (page: Page) => page.getByLabel('Back', { exact: true });
const saved = (page: Page) => page.getByRole('status').filter({ hasText: 'Saved.' });

/** A field's text and its selection. */
const selection = (field: Locator) => field.evaluate((el: HTMLTextAreaElement) => [el.value, el.selectionStart, el.selectionEnd] as const);

/**
 * Holds the cards store with a second connection for `ms`, so the app's next save waits behind it: a slow
 * save in the built app (IndexedDB runs overlapping read-write transactions in the order they began).
 */
function holdCards(page: Page, ms: number) {
  return page.evaluate(
    (wait) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('nigiri');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('cards', 'readwrite');
          const store = tx.objectStore('cards');
          const until = Date.now() + wait;
          const spin = () => {
            if (Date.now() < until) store.count().onsuccess = spin;
          };
          spin();
          tx.oncomplete = () => db.close();
          resolve();
        };
      }),
    ms,
  );
}

const pasteDraft = (page: Page) => page.evaluate(() => localStorage.getItem('nigiri:paste'));

/** Sends one keydown to the focused element, as a held key's auto-repeat or an input method would. */
function keydown(page: Page, init: { key: string; isComposing?: boolean; ctrlKey?: boolean; metaKey?: boolean; repeat?: boolean }) {
  return page.evaluate((i) => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...i })), init);
}

test('J14 RB-1: Bold and List keep focus and selection, Enter carries the list, Preview, and the bar stays above the keyboard', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  const bold = page.getByRole('button', { name: 'Bold' });
  const list = page.getByRole('button', { name: 'List' });

  // Select "mitosis" in Front, tap Bold: wrapped, focus and selection stay (on the word); tap again: back.
  await front(page).fill('mitosis');
  await front(page).evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 7));
  await bold.click();
  expect(await selection(front(page))).toEqual(['**mitosis**', 2, 9]);
  await expect(front(page)).toBeFocused();
  await expect(bold).toHaveAttribute('aria-pressed', 'true');
  await bold.click();
  expect(await selection(front(page))).toEqual(['mitosis', 0, 7]);
  await expect(bold).toHaveAttribute('aria-pressed', 'false');
  // From the keyboard, Bold acts on the field focused last and gives focus back with the new selection.
  await bold.focus();
  await page.keyboard.press('Enter');
  await expect(front(page)).toBeFocused();
  expect(await selection(front(page))).toEqual(['**mitosis**', 2, 9]);

  // Back: List, "prophase", Enter, "metaphase", Enter, Enter (the empty "- " ends the list, saving nothing).
  await back(page).click();
  await list.click();
  await expect(back(page)).toBeFocused();
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.type('prophase');
  await page.keyboard.press('Enter');
  await page.keyboard.type('metaphase');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(back(page)).toHaveValue('- prophase\n- metaphase\n');
  await expect(back(page)).toBeFocused();
  expect(await countRecords(page, 'cards')).toBe(0);

  // Preview: bold and two bullets; Close puts focus and the caret back in Back.
  await page.getByRole('button', { name: 'Preview' }).click();
  const preview = page.getByRole('dialog', { name: 'Preview' });
  await expect(preview).toBeVisible();
  await expect(preview.getByRole('heading', { name: 'Preview' })).toBeFocused();
  await expect(preview.locator('strong')).toHaveText('mitosis');
  await expect(preview.getByRole('listitem')).toHaveText(['prophase', 'metaphase']);
  await expect(preview).toContainText('Biology');
  await preview.getByRole('button', { name: 'Close' }).click();
  await expect(preview).toHaveCount(0);
  await expect(back(page)).toBeFocused();
  const len = '- prophase\n- metaphase\n'.length;
  expect(await selection(back(page))).toEqual(['- prophase\n- metaphase\n', len, len]);
  // Escape closes it too.
  await page.getByRole('button', { name: 'Preview' }).click();
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await expect(back(page)).toBeFocused();

  // Save: exactly one card, the list as typed.
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(saved(page)).toHaveText(`Saved. Biology has 1${NBSP}card.`);
  const [card] = await cardRows(page);
  expect(await countRecords(page, 'cards')).toBe(1);
  expect([card.front, card.back]).toEqual(['**mitosis**', '- prophase\n- metaphase']);

  // "Keyboard open": 390×470 with Front focused. The format bar and Save card are on screen.
  await page.setViewportSize({ width: 390, height: 470 });
  await front(page).focus();
  for (const name of ['Bold', 'List', 'Preview', 'Save card']) {
    const box = (await page.getByRole('button', { name }).boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(470);
  }
  const f = (await front(page).boundingBox())!;
  expect(f.y).toBeGreaterThanOrEqual(0);
});

test('J14 RB-2: Enter on Front moves to Back, composing does nothing, Ctrl/⌘+Enter save once even held, and drafts', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Chemistry', 'Yellow');
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');

  // Enter on Front only moves to Back: no new line, nothing saved.
  await front(page).fill('Osmosis');
  await front(page).press('Enter');
  await expect(back(page)).toBeFocused();
  await expect(front(page)).toHaveValue('Osmosis');
  // Enter while an input method is composing does nothing.
  await back(page).fill('Water through a membrane');
  await keydown(page, { key: 'Enter', isComposing: true });
  // Some keyboards send only key code 229 while composing (keyCode can't be set in the event's init).
  await page.evaluate(() => {
    const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    Object.defineProperty(e, 'keyCode', { get: () => 229 });
    document.activeElement?.dispatchEvent(e);
  });
  await page.waitForTimeout(200);
  expect(await countRecords(page, 'cards')).toBe(0);
  await expect(page.getByRole('button', { name: 'Save card' })).toHaveAttribute('aria-keyshortcuts', 'Control+Enter Meta+Enter');

  // Ctrl+Enter saves once; the held key's repeats do nothing. Front has focus; the deck stays.
  await page.keyboard.press('Control+Enter');
  await expect(saved(page)).toHaveText(`Saved. Biology has 1${NBSP}card.`);
  for (let i = 0; i < 5; i++) await keydown(page, { key: 'Enter', ctrlKey: true, repeat: true });
  await page.waitForTimeout(200);
  expect(await countRecords(page, 'cards')).toBe(1);
  await expect(front(page)).toBeFocused();
  // ⌘+Enter from Front saves too.
  await front(page).fill('Glycolysis');
  await back(page).fill('In the cytoplasm');
  await front(page).press('Meta+Enter');
  await expect(saved(page)).toHaveText(`Saved. Biology has 2${NBSP}cards.`);
  expect(await countRecords(page, 'cards')).toBe(2);

  // A reload mid-card brings the draft back; saving it makes one card.
  await front(page).fill('Cristae');
  await back(page).fill('Folds of the inner membrane');
  await page.reload();
  await expect(front(page)).toHaveValue('Cristae');
  await expect(back(page)).toHaveValue('Folds of the inner membrane');
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(saved(page)).toHaveText(`Saved. Biology has 3${NBSP}cards.`);
  expect(await countRecords(page, 'cards')).toBe(3);

  // From Today: switching chips keeps the text, and it saves into the deck picked last.
  await page.goto('./#/add');
  await page.getByRole('radio', { name: 'Biology' }).check();
  await front(page).fill('Mole');
  await back(page).fill('6.02 × 10²³ particles');
  await page.getByRole('radio', { name: 'Chemistry' }).check();
  await expect(front(page)).toHaveValue('Mole');
  await back(page).press('Control+Enter');
  await expect(saved(page)).toHaveText(`Saved. Chemistry has 1${NBSP}card.`);
  const mole = (await cardRows(page)).find((c) => c.front === 'Mole')!;
  const decks = (await readAllStores(page)).decks as Row[];
  expect(decks.find((d) => d.id === mole.deckId)?.name).toBe('Chemistry');
});

test('J14 RB-3: Paste a list: tags, nothing ticked, a split, Add 3 cards once, a reload, no XP, 140 lines', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await addCards(page, 'Biology', [['Osmosis', 'Water through a membrane']]);
  // XP on Progress before the paste (15 for the one written card).
  await page.goto('./#/progress');
  const level = page.getByText(/^Level \d+, [\d,]+\sXP$/).first();
  const xpBefore = await level.innerText();
  expect(xpBefore).toBe(`Level 1, 15${NBSP}XP`);

  await page.goto('./#/deck/' + ((await readAllStores(page)).decks as Row[])[0].id + '/add');
  await page.getByRole('link', { name: 'Paste a list' }).click();
  await expect(page.getByRole('heading', { name: 'Paste a list', level: 1 })).toBeVisible();
  const box = page.getByRole('textbox', { name: 'Your list' });
  await expect(box).toBeFocused();
  // Empty: nothing checked.
  await page.getByRole('button', { name: 'Check the list' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Not checked' })).toHaveText('Not checked: the list is empty.');

  const fixture = [
    'mitosis - cell division into two identical cells',
    'Osmosis - water moving across a membrane',
    '',
    'MITOSIS - the cell splits in two',
    'Golgi apparatus - packages proteins - ships them',
    '   ',
    'Photosynthesis',
    'meiosis\tmakes four sex cells',
    '- diffusion - from high to low',
    'enzyme – speeds up a reaction',
  ].join('\r\n');
  await box.fill(fixture);
  await page.getByRole('button', { name: 'Check the list' }).click();
  const summary = page.getByRole('heading', { level: 2, name: /lines:/ });
  await expect(summary).toHaveText(`8${NBSP}lines: 4 ready, 2 need a fix, 2${NBSP}duplicates.`);
  await expect(summary).toBeFocused();
  const rows = page.getByRole('list', { name: 'Cards from your list' }).getByRole('listitem');
  await expect(rows).toHaveCount(8);
  await expect(rows.nth(1).locator('.tag')).toHaveText(['Already in Biology']);
  await expect(rows.nth(2).locator('.tag')).toHaveText(['Twice in this list']);
  await expect(rows.nth(3).locator('.tag')).toHaveText(['Several dashes']);
  await expect(rows.nth(4).locator('.tag')).toHaveText(['No dash']);
  await expect(rows.nth(5).getByLabel(/^Back/)).toHaveValue('makes four sex cells');
  await expect(rows.nth(6).getByLabel(/^Front/)).toHaveValue('diffusion');
  // Nothing is ticked, and Add cards is off.
  for (let i = 0; i < 8; i++) await expect(rows.nth(i).getByRole('checkbox')).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Add cards' })).toBeDisabled();
  await expect(page.getByText('Tick Add on the cards you want.')).toBeVisible();

  // "Fix to add" doesn't tick: the cursor goes to the first split button.
  const golgi = rows.nth(3);
  await golgi.getByRole('checkbox', { name: /Fix to add/ }).click({ force: true });
  await expect(golgi.getByRole('checkbox')).not.toBeChecked();
  await expect(golgi.getByRole('button', { name: /Split at first dash/ })).toBeFocused();
  await golgi.getByRole('button', { name: /Split at first dash/ }).click();
  await expect(golgi.getByLabel(/^Front/)).toHaveValue('Golgi apparatus');
  await expect(golgi.getByLabel(/^Back/)).toHaveValue('packages proteins - ships them');
  await expect(golgi.getByRole('button', { name: /Split at first dash/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(golgi.getByRole('checkbox', { name: /^Add/ })).not.toBeChecked();

  // Tick 3 (mitosis, Golgi, meiosis); Add 3 cards, tapped twice in one task while it's still on (the button
  // isn't off until React draws again). The ref guard, or the ids made at the check ('already'), stops the
  // second tap; either way the test proves one card per row.
  for (const i of [0, 3, 5]) await rows.nth(i).getByRole('checkbox').check({ force: true });
  const add = page.getByRole('button', { name: `Add 3${NBSP}cards` });
  const before = Date.now();
  const offAtSecondTap = await add.evaluate((b: HTMLButtonElement) => {
    b.click();
    const off = b.disabled;
    b.click();
    return off;
  });
  expect(offAtSecondTap).toBe(false);
  await expect(page.getByRole('status').filter({ hasText: 'Added' })).toHaveText(`Added 3${NBSP}cards to Biology.`);
  await expect(summary).toBeFocused();
  await page.waitForTimeout(300);
  const all = await cardRows(page);
  expect(all).toHaveLength(4);
  const pasted = all.filter((c) => c.origin === 'paste').sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  expect(pasted.map((c) => c.front)).toEqual(['mitosis', 'Golgi apparatus', 'meiosis']);
  const due = Date.parse(String(pasted[0].dueAt));
  expect(due).toBeGreaterThanOrEqual(before - 1000);
  for (const [i, c] of pasted.entries()) {
    expect([c.reps, c.state, c.cardId]).toEqual([0, 0, c.id]);
    expect(Date.parse(String(c.dueAt))).toBe(due);
    expect(Date.parse(String(c.createdAt))).toBe(due - (2 - i));
  }
  expect(all.find((c) => c.front === 'Osmosis')?.origin).toBeUndefined();
  await expect(rows).toHaveCount(5);
  await expect(summary).toHaveText(`5${NBSP}lines: 2 ready, 1 needs a fix, 2${NBSP}duplicates.`);

  // Edits and ticks survive a reload.
  await rows.nth(0).getByLabel(/^Back/).fill('water moving through a membrane, edited');
  await rows.nth(3).getByRole('checkbox').check({ force: true });
  await page.reload();
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0).getByLabel(/^Back/)).toHaveValue('water moving through a membrane, edited');
  await expect(rows.nth(3).getByRole('checkbox')).toBeChecked();
  await expect(page.getByRole('button', { name: `Add 1${NBSP}card` })).toBeEnabled();

  // Pasted cards add no writing XP.
  await page.goto('./#/progress');
  await expect(page.getByText(/^Level \d+, [\d,]+\sXP$/).first()).toHaveText(xpBefore);
  await page.goBack();

  // Start over (confirmed), then 140 lines: 100 rows and the box with the rest.
  await page.getByRole('button', { name: 'Start over' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Start over?' });
  await expect(confirm).toContainText(`The 5${NBSP}rows here will be cleared. Cards you added stay in Biology.`);
  await confirm.getByRole('button', { name: 'Start over' }).click();
  await expect(box).toBeFocused();
  await box.fill(Array.from({ length: 140 }, (_, i) => `term ${i + 1} - meaning ${i + 1}`).join('\n'));
  await page.getByRole('button', { name: 'Check the list' }).click();
  await expect(rows).toHaveCount(100);
  await expect(page.getByText(`40${NBSP}lines weren't checked. Up to 100 at a time.`)).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Your list' })).toHaveValue(/^term 101 - meaning 101\n/);
  expect(await countRecords(page, 'cards')).toBe(4);
});

test('J14 RB-4: the notes under Front: the same question with Show it, the multi-part tip, and both in the edit sheet', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await addCards(page, 'Biology', [['**Osmosis**', 'Water through a membrane']]);
  const note = page.locator('#front-note');

  // The line waits until Front is left, then follows the typing.
  await front(page).fill('osmosis');
  await expect(note).toHaveText('');
  await back(page).click();
  await expect(note).toContainText('Biology already has this front.');
  await expect(front(page)).toHaveAttribute('aria-describedby', 'front-note');
  // Show it opens that card; closing it puts focus back on Show it.
  const showIt = page.getByRole('button', { name: 'Show it' });
  await showIt.click();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  await expect(sheet.getByLabel('Front', { exact: true })).toHaveValue('**Osmosis**');
  await sheet.getByRole('button', { name: 'Cancel' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(showIt).toBeFocused();
  // It never stops Save.
  await back(page).fill('Water again');
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(saved(page)).toHaveText(`Saved. Biology has 2${NBSP}cards.`);

  // Two questions: the tip, once Front is left; Hide tip hides it. One question: no tip.
  await front(page).fill('What is diffusion? Why does it happen?');
  await back(page).click();
  await expect(note).toHaveText(/This asks 2 questions\. One question per card is easier to remember\./);
  await page.getByRole('button', { name: 'Hide tip' }).click();
  await expect(note).toHaveText('');
  await front(page).fill('');
  await front(page).fill('What is diffusion?');
  await back(page).click();
  await expect(note).toHaveText('');
  await front(page).fill('What is diffusion? Why does it happen?');
  await expect(note).toContainText('This asks 2 questions.');
  await back(page).fill('Particles spreading out');
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(saved(page)).toHaveText(`Saved. Biology has 3${NBSP}cards.`);

  // The edit sheet: the duplicate line (no link), and the tip.
  await page.getByRole('link', { name: 'Close' }).click();
  await page.getByRole('button', { name: /^Osmosis/ }).first().click();
  const edit = page.getByRole('dialog', { name: 'Edit card' });
  await expect(edit.locator('#e-front-note')).toHaveText('Biology already has this front.');
  await expect(edit.getByRole('button', { name: 'Show it' })).toHaveCount(0);
  await expect(edit.getByRole('button', { name: 'Bold' })).toBeVisible();
  await expect(edit.getByRole('button', { name: 'Preview' })).toHaveCount(0);
  await edit.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: /^What is diffusion/ }).click();
  await expect(edit.locator('#e-front-note')).toContainText('This asks 2 questions.');
  // Ctrl+Enter saves the edit sheet too.
  await edit.getByLabel('Back', { exact: true }).fill('Particles spreading from high to low');
  await page.keyboard.press('Control+Enter');
  await expect(edit).toHaveCount(0);
  expect((await cardRows(page)).find((c) => String(c.front).startsWith('What is diffusion'))?.back).toBe('Particles spreading from high to low');
});

test('J14 D139(2): rows are inert while a slow save runs, so nothing typed is lost; restored rows already saved are dropped', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  const bio = ((await readAllStores(page)).decks as Row[])[0].id as string;
  await page.goto(`./#/deck/${bio}/paste`);
  await page.getByRole('textbox', { name: 'Your list' }).fill('alpha - one\nbeta - two\ngamma - three');
  await page.getByRole('button', { name: 'Check the list' }).click();
  const list = page.getByRole('list', { name: 'Cards from your list' });
  const rows = list.getByRole('listitem');
  await expect(rows).toHaveCount(3);
  // Tick alpha and beta; gamma's back is edited before the save.
  for (const i of [0, 1]) await rows.nth(i).getByRole('checkbox').check({ force: true });
  await rows.nth(2).getByLabel(/^Back/).fill('three, edited');
  // The draft as it was before the save (written 300 ms after the last change), to put back later as if
  // the app had closed before it was updated.
  await expect.poll(async () => (await pasteDraft(page)) ?? '').toContain('three, edited');
  const draftBefore = (await pasteDraft(page))!;

  // A slow save: while it runs, the rows, Paste more and Start over are inert, and nothing typed lands.
  await holdCards(page, 1500);
  await page.getByRole('button', { name: `Add 2${NBSP}cards` }).click();
  // CSS locators here: role queries leave inert content out.
  const ol = page.locator('ol.paste-rows');
  await expect(ol).toHaveAttribute('inert', '');
  await expect(page.locator('.paste-more')).toHaveAttribute('inert', '');
  await expect(page.locator('.paste-end')).toHaveAttribute('inert', '');
  for (const i of [0, 2]) {
    const field = page.locator('.paste-row').nth(i).locator('.row-back');
    expect(await field.evaluate((el: HTMLTextAreaElement) => (el.focus(), document.activeElement === el))).toBe(false);
  }
  await page.keyboard.type('LOST');
  await expect(ol).toHaveAttribute('inert', '');
  await expect(page.getByRole('status').filter({ hasText: 'Added' })).toHaveText(`Added 2${NBSP}cards to Biology.`, { timeout: 15_000 });
  await expect(ol).not.toHaveAttribute('inert');
  // The saved rows left; gamma kept its edit; no keystroke from the save went anywhere.
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0).getByLabel(/^Back/)).toHaveValue('three, edited');
  const cards = await cardRows(page);
  expect(cards.map((c) => [c.front, c.back]).sort()).toEqual([
    ['alpha', 'one'],
    ['beta', 'two'],
  ]);
  expect(JSON.stringify(cards)).not.toContain('LOST');
  // The hint waits while the "Added" line shows.
  await expect(page.getByText('Tick Add on the cards you want.')).toHaveCount(0);
  // After the save, typing works again.
  await rows.nth(0).getByLabel(/^Back/).fill('three, edited again');
  await expect.poll(async () => (await pasteDraft(page)) ?? '').toContain('three, edited again');

  // The app closed before the draft caught up: the old draft still lists alpha and beta, which are cards
  // now. On reload they're dropped; gamma comes back as it was in that draft.
  await page.evaluate((d) => localStorage.setItem('nigiri:paste', d), draftBefore);
  await page.reload();
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0).getByLabel(/^Front/)).toHaveValue('gamma');
  await expect(rows.nth(0).getByLabel(/^Back/)).toHaveValue('three, edited');
  await expect(page.getByRole('heading', { level: 2, name: `1${NBSP}line: 1 ready.` })).toBeFocused();
  await expect(page.locator('.waiting-note')).toHaveText('Your list for Biology is still here.');
  expect(await countRecords(page, 'cards')).toBe(2);

  // The dropped rows leave the stored draft too (once its 300 ms wait is over).
  await expect.poll(async () => (JSON.parse((await pasteDraft(page)) ?? '{}') as { rows?: unknown[] }).rows?.length).toBe(1);

  // A draft whose rows are all cards already: back to step 1, and the draft goes.
  const all = JSON.parse(draftBefore) as { rows: { front: string }[] };
  all.rows = all.rows.filter((r) => r.front !== 'gamma');
  await page.evaluate((d) => localStorage.setItem('nigiri:paste', d), JSON.stringify(all));
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Your list' })).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Your list' })).toHaveValue('');
  await expect(list).toHaveCount(0);
  await expect(page.locator('.waiting-note')).toHaveText('');
  await expect.poll(() => pasteDraft(page)).toBeNull();
  expect(await countRecords(page, 'cards')).toBe(2);
});

test('J14 D139(3): one paste draft at a time: a list waiting for Chemistry opens on the Biology paste route, says so, and is never overwritten', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Chemistry', 'Yellow');
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  const decks = (await readAllStores(page)).decks as Row[];
  const chem = decks.find((d) => d.name === 'Chemistry')!.id as string;
  const bio = decks.find((d) => d.name === 'Biology')!.id as string;
  const box = page.getByRole('textbox', { name: 'Your list' });
  const note = page.locator('.waiting-note');
  const mole = 'mole - 6.02 x 10^23 particles';

  // A list typed for Chemistry, then left.
  await page.goto(`./#/deck/${chem}/paste`);
  await box.fill(mole);
  await expect(note).toHaveText('');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { name: 'Add card' })).toBeVisible();

  // Biology's Add card, then Paste a list: the Chemistry list, its deck picked, and the polite line.
  await page.goto(`./#/deck/${bio}/add`);
  await page.getByRole('link', { name: 'Paste a list' }).click();
  await expect(page).toHaveURL(new RegExp(`#/paste\\?deck=${bio}&back=deck$`));
  await expect(page.getByRole('radio', { name: 'Chemistry' })).toBeChecked();
  await expect(box).toHaveValue(mole);
  await expect(note).toHaveText('Your list for Chemistry is still here. Finish it before you paste one for Biology.');
  await expect(note).toHaveAttribute('role', 'status');
  await expect(note).toHaveCSS('font-size', '15px');
  const ink = await page.getByRole('heading', { name: 'Paste a list', level: 1 }).evaluate((h) => getComputedStyle(h).color);
  await expect(note).toHaveCSS('color', ink);

  // Typing here goes on with the same list: the draft stays Chemistry's.
  await box.press('End');
  await box.pressSequentially('\nion - a charged particle');
  await expect
    .poll(async () => JSON.parse((await pasteDraft(page)) ?? '{}'))
    .toEqual({ v: 1, deckId: chem, step: 'text', text: `${mole}\nion - a charged particle` });
  // Close goes back to Biology's Add card, where this started.
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(new RegExp(`#/deck/${bio}/add$`));

  // From Today's Add card with Biology picked, the same; checked rows survive a reload with the line.
  await page.goto('./#/add');
  await page.getByRole('radio', { name: 'Biology' }).check();
  await page.getByRole('link', { name: 'Paste a list' }).click();
  await expect(page.getByRole('radio', { name: 'Chemistry' })).toBeChecked();
  await expect(note).toHaveText('Your list for Chemistry is still here. Finish it before you paste one for Biology.');
  await page.getByRole('button', { name: 'Check the list' }).click();
  const rows = page.getByRole('list', { name: 'Cards from your list' }).getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await page.goto(`./#/deck/${chem}/paste`);
  await page.reload();
  await expect(rows).toHaveCount(2);
  await expect(note).toHaveText('Your list for Chemistry is still here.');
  expect(JSON.parse((await pasteDraft(page))!).deckId).toBe(chem);

  // Clear and close ends it; then Biology's paste route starts empty, with no line.
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('alertdialog', { name: 'Close this list?' }).getByRole('button', { name: 'Clear and close' }).click();
  await expect(page.getByRole('heading', { name: 'Add card' })).toBeVisible();
  expect(await pasteDraft(page)).toBeNull();
  await page.goto(`./#/deck/${bio}/paste`);
  await expect(page).toHaveURL(new RegExp(`#/deck/${bio}/paste$`));
  await expect(box).toHaveValue('');
  await expect(note).toHaveText('');
  expect(await countRecords(page, 'cards')).toBe(0);
});

test('J14 CR-19E 1: Start over on the redirected screen picks the deck asked for, not the deck of the cleared list', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Chemistry', 'Yellow');
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  const decks = (await readAllStores(page)).decks as Row[];
  const chem = decks.find((d) => d.name === 'Chemistry')!.id as string;
  const bio = decks.find((d) => d.name === 'Biology')!.id as string;
  const box = page.getByRole('textbox', { name: 'Your list' });

  // Chemistry's list, checked into rows and left waiting.
  await page.goto(`./#/deck/${chem}/paste`);
  await box.fill('mole - 6.02 x 10^23 particles');
  await page.getByRole('button', { name: 'Check the list' }).click();
  await expect(page.getByRole('list', { name: 'Cards from your list' }).getByRole('listitem')).toHaveCount(1);

  // Biology's paste route opens it on /paste with Chemistry picked; Start over clears it and picks Biology.
  await page.goto(`./#/deck/${bio}/paste`);
  await expect(page).toHaveURL(new RegExp(`#/paste\\?deck=${bio}&back=deck$`));
  await expect(page.getByRole('radio', { name: 'Chemistry' })).toBeChecked();
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('alertdialog', { name: 'Start over?' }).getByRole('button', { name: 'Start over' }).click();
  await expect(box).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Biology' })).toBeChecked();
  await expect(page.locator('.waiting-note')).toHaveText('');
  // What's typed next is Biology's.
  await box.fill('osmosis - water through a membrane');
  await expect.poll(async () => JSON.parse((await pasteDraft(page)) ?? '{}').deckId).toBe(bio);
});
