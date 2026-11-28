// J16, R-C1 pass 2 (D143): the self-repair after a window still on an older build (an "old tab") wrote
// version 1 shapes into the version 2 database (QA-19F F1, CR-19G F3), simulated here with plain IndexedDB:
// a version 1 card added, a card's text edited with front/back, a card deleted leaving its note, and a
// format-1 Restore writing version 1 cards next to the old notes. The app puts each right (from a snapshot,
// from Export, and at startup) and Export works. Then the edit sheet with two tabs (CR-19G F1, D143(3)) and
// its Both directions helper as it opened (UI-CRIT-19E 1, D143(5)).
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { checkBackup } from '../src/lib/backup';
import { MONDAY_10AM, addCards, cardsWithText, createDeck, installClock, rate, readAllStores, showAnswer } from './helpers';

const NBSP = ' ';
type Row = Record<string, unknown>;

/** Runs `fn` against the app's database with plain IndexedDB (another connection, as an old tab would be). */
function oldTab<T>(page: Page, fn: string, arg?: unknown): Promise<T> {
  return page.evaluate(
    ({ fn, arg }) =>
      new Promise<T>((resolve, reject) => {
        const req = indexedDB.open('nigiri');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['decks', 'notes', 'cards', 'reviews', 'tests', 'settings'], 'readwrite');
          const store = (name: string) => tx.objectStore(name);
          const all = (name: string) =>
            new Promise<Row[]>((ok, no) => {
              const r = store(name).getAll();
              r.onsuccess = () => ok(r.result as Row[]);
              r.onerror = () => no(r.error);
            });
          let result: T;
          // The step's body, given the store helpers (a string so it runs in the page).
          const body = new Function('store', 'all', 'arg', `return (async () => { ${fn} })();`) as (s: typeof store, a: typeof all, x: unknown) => Promise<T>;
          body(store, all, arg).then(
            (r) => {
              result = r;
            },
            (e) => {
              tx.abort();
              reject(e);
            },
          );
          tx.oncomplete = () => {
            db.close();
            resolve(result);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { fn, arg },
  );
}

/** The repair's own invariants, read with plain IndexedDB: no card without noteId or with text; no note without cards. */
async function clean(page: Page) {
  const { notes, cards } = await readAllStores(page);
  const used = new Set((cards as Row[]).map((c) => c.noteId));
  return (
    (cards as Row[]).every((c) => typeof c.noteId === 'string' && !('front' in c) && !('back' in c) && !('origin' in c)) &&
    (notes as Row[]).every((n) => used.has(n.id))
  );
}

async function exportFile(page: Page, outPath: string): Promise<string> {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  await download.saveAs(outPath);
  return readFileSync(outPath, 'utf8');
}

test('J16 D143(1): an old tab’s writes (a version 1 card, a text edit, a delete, a format-1 Restore) are put right, and Export works', async ({ page }, testInfo) => {
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await page.getByLabel('Front').fill('Osmosis');
  await page.getByLabel('Back').fill('Water moving');
  await page.getByRole('checkbox', { name: 'Both directions' }).check();
  await page.getByRole('button', { name: `Save 2${NBSP}cards` }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toHaveText(`Saved 2${NBSP}cards. Biology has 2${NBSP}cards.`);
  await page.getByRole('checkbox', { name: 'Both directions' }).uncheck();
  await addCards(page, 'Biology', [
    ['Mitosis', 'Cell division'],
    ['Cristae', 'The folds of the inner membrane'],
  ], 2);
  const start = await cardsWithText(page);
  const osm = start.find((c) => c.front === 'Osmosis')!;
  const rev = start.find((c) => c.slot === 'rev')!;
  const mit = start.find((c) => c.front === 'Mitosis')!;
  const deckId = osm.deckId as string;

  // Phase A, while the app is open: the old tab adds a version 1 card, edits the reverse card's text (its
  // front is the question it showed: the note's back), and deletes Mitosis, leaving its note.
  await oldTab(
    page,
    `
    const cards = await all('cards');
    const cri = cards.find((c) => c.id === arg.criId);
    const v1 = { ...cri, id: 'old-tab-1', cardId: 'old-tab-1', front: 'Ribosome', back: 'Makes proteins', createdAt: new Date() };
    delete v1.noteId; delete v1.slot;
    store('cards').put(v1);
    const rev = cards.find((c) => c.id === arg.revId);
    store('cards').put({ ...rev, front: 'Water moving across a membrane', back: 'Osmosis' });
    store('cards').delete(arg.mitId);
    `,
    { criId: start.find((c) => c.front === 'Cristae')!.id, revId: rev.id, mitId: mit.id },
  );
  expect(await clean(page)).toBe(false);
  // The deck page's snapshot sees it, repairs, and reads again.
  await page.goto(`./#/deck/${deckId}`);
  await expect.poll(() => clean(page)).toBe(true);
  const a = await cardsWithText(page);
  expect(a.map((c) => c.front).sort()).toEqual(['Cristae', 'Osmosis', 'Ribosome', 'Water moving across a membrane']);
  expect(a.find((c) => c.id === 'old-tab-1')).toMatchObject({ noteId: 'old-tab-1', slot: 'fwd', back: 'Makes proteins', kind: 'basic' });
  // The reverse card's edit went to its note the right way round: the forward card still asks "Osmosis".
  expect(a.find((c) => c.id === osm.id)).toMatchObject({ front: 'Osmosis', back: 'Water moving across a membrane' });
  expect((await readAllStores(page)).notes.map((x) => (x as Row).id)).not.toContain(mit.noteId);
  const list = page.locator('.card-list').last().getByRole('listitem');
  await expect(list).toHaveCount(3);
  await expect(list.filter({ hasText: 'Ribosome' })).toHaveCount(1);
  await expect(list.filter({ hasText: 'Mitosis' })).toHaveCount(0);

  // Phase B, on Settings: another version 1 card, then Export. Export repairs first, and the file passes Restore's check.
  await page.getByRole('link', { name: 'Settings' }).click();
  await oldTab(
    page,
    `
    const cards = await all('cards');
    const v1 = { ...cards.find((c) => c.id === 'old-tab-1'), id: 'old-tab-2', cardId: 'old-tab-2', front: 'Golgi', back: 'Ships proteins', createdAt: new Date() };
    delete v1.noteId; delete v1.slot;
    store('cards').put(v1);
    `,
  );
  expect(await clean(page)).toBe(false);
  const text = await exportFile(page, testInfo.outputPath('after-old-tab.json'));
  await expect(page.getByRole('status').nth(0)).toHaveText(/^Exported\. Look for nigiri-backup-.*\.json in your downloads\.$/);
  const checked = checkBackup(text);
  expect(checked.ok).toBe(true);
  expect(JSON.parse(text).notes.map((x: Row) => x.front).sort()).toEqual(['Cristae', 'Golgi', 'Osmosis', 'Ribosome']);
  expect(await clean(page)).toBe(true);

  // Phase C: the old tab's Restore of a format 1 file: it clears every store it knows (not notes) and writes
  // version 1 cards, one with the id of a note that's still there (Osmosis, new text) and one new.
  await oldTab(
    page,
    `
    const cards = await all('cards');
    const base = cards.find((c) => c.id === arg.osmId);
    for (const name of ['decks', 'cards', 'reviews', 'tests', 'settings']) store(name).clear();
    store('decks').put({ id: 'v1-bio', name: 'Biology', colour: 'green', createdAt: new Date() });
    const one = { ...base, deckId: 'v1-bio', front: 'Osmosis (restored)', back: 'Water moving, restored', createdAt: new Date(Date.now() - 1000) };
    delete one.noteId; delete one.slot;
    const two = { ...one, id: 'v1-x', cardId: 'v1-x', front: 'Lysosome', back: 'Breaks down waste', createdAt: new Date() };
    store('cards').put(one);
    store('cards').put(two);
    store('settings').put({ id: 'settings', minutesPerDay: 15, lastWhatsNewSeen: null, dailyGoalXp: null, subjects: [] });
    `,
    { osmId: osm.id },
  );
  // The next launch repairs before the first screen.
  await page.goto('./pwa-192.png');
  await page.goto('./#/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await clean(page)).toBe(true);
  const c = await readAllStores(page);
  expect((c.notes as Row[]).map((x) => [x.id, x.front, x.deckId, x.kind])).toEqual([
    [osm.id, 'Osmosis (restored)', 'v1-bio', 'basic'],
    ['v1-x', 'Lysosome', 'v1-bio', 'basic'],
  ].sort((x, y) => String(x[0]).localeCompare(String(y[0]))));
  await expect(page.getByRole('region', { name: 'Decks' }).getByRole('link', { name: /Biology/ })).toContainText('2 cards');
  await page.getByRole('link', { name: 'Settings' }).click();
  const restored = await exportFile(page, testInfo.outputPath('after-restore.json'));
  expect(checkBackup(restored).ok).toBe(true);
  expect(JSON.parse(restored).notes).toHaveLength(2);
});

test('J16 D143(3): with two tabs, a text-only save keeps a reverse card the other tab added; turning it off after a rating there asks with the new count', async ({ page, context }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await addCards(page, 'Biology', [['Mitosis', 'Cell division']]);
  const deckId = ((await readAllStores(page)).decks as Row[])[0].id as string;
  const other = await context.newPage();
  await other.addInitScript(() => {
    Object.defineProperty(Date.prototype, 'constructor', { value: Date, writable: true, configurable: true });
  });

  // Tab A opens the sheet (no reverse card yet) and edits the back.
  await page.goto(`./#/deck/${deckId}`);
  const rowA = page.locator('.card-list').last().getByRole('button').first();
  await rowA.click();
  const sheetA = page.getByRole('dialog', { name: 'Edit card' });
  await sheetA.getByLabel('Back', { exact: true }).fill('Division into two identical cells');
  // Tab B turns Both directions on and saves.
  await other.goto(`./#/deck/${deckId}`);
  await other.locator('.card-list').last().getByRole('button').first().click();
  const sheetB = other.getByRole('dialog', { name: 'Edit card' });
  await sheetB.getByRole('checkbox', { name: 'Both directions' }).check();
  await sheetB.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheetB).toBeHidden();
  expect((await cardsWithText(page)).filter((c) => c.slot === 'rev')).toHaveLength(1);
  // Tab A saves its text, its box untouched: the reverse card stays.
  await sheetA.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheetA).toBeHidden();
  const both = await cardsWithText(page);
  expect(both).toHaveLength(2);
  expect(both.find((c) => c.slot === 'fwd')).toMatchObject({ front: 'Mitosis', back: 'Division into two identical cells', kind: 'reverse' });

  // The forward card studied today; tomorrow the reverse card is due.
  await page.goto('./#/');
  await page.getByRole('main').getByRole('link', { name: `Review 1${NBSP}card` }).click();
  await showAnswer(page);
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  await page.clock.setSystemTime(new Date('2026-11-10T09:00:00-05:00'));
  // Tab A opens the sheet (the reverse card has no reviews) and unticks Both directions.
  await page.goto(`./#/deck/${deckId}`);
  await rowA.click();
  await sheetA.getByRole('checkbox', { name: 'Both directions' }).uncheck();
  // Tab B rates the reverse card meanwhile.
  await other.goto('./#/');
  await other.getByRole('main').getByRole('link', { name: `Review 1${NBSP}card` }).click();
  await expect(other.locator('.rcard-band')).toHaveText(/Reverse card/);
  await showAnswer(other);
  await rate(other, 'Good');
  await expect(other.getByRole('heading', { name: 'Done' })).toBeVisible();
  // Tab A's save asks first, with the review it didn't know about; nothing is deleted yet.
  await sheetA.getByRole('button', { name: 'Save changes' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Delete the reverse card?' });
  await expect(confirm).toContainText(`This deletes the reverse card and its 1${NBSP}review.`);
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  expect(await cardsWithText(page)).toHaveLength(2);
  await confirm.getByRole('button', { name: 'Delete reverse card' }).click();
  await expect(sheetA).toBeHidden();
  expect(await cardsWithText(page)).toHaveLength(1);
  expect(((await readAllStores(page)).reviews as Row[]).map((r) => r.cardId)).toEqual([both.find((c) => c.slot === 'fwd')!.id]);
  await other.close();
});

test('J16 D143(5): the edit sheet’s Both directions helper is chosen when it opens; Add card keeps its own', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  const box = page.getByRole('checkbox', { name: 'Both directions' });
  const ADD = 'Also makes a reverse card: it shows the back and asks for the front. It usually starts on a later day.';
  await expect(box).toHaveAccessibleDescription(ADD);
  await addCards(page, 'Biology', [['Mitosis', 'Cell division']]);
  const deckId = ((await readAllStores(page)).decks as Row[])[0].id as string;
  await page.goto(`./#/deck/${deckId}`);
  const row = page.locator('.card-list').last().getByRole('button').first();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  const sheetBox = sheet.getByRole('checkbox', { name: 'Both directions' });
  const NONE_YET = 'Also makes a reverse card: it shows the back and asks for the front. It starts as a new card.';
  const HAS_ONE = 'The reverse card shows the back and asks for the front. Turn this off and save to delete it.';
  // No reverse card yet: the helper says what ticking adds, and stays while ticking.
  await row.click();
  await expect(sheetBox).toHaveAccessibleDescription(NONE_YET);
  await sheetBox.check();
  await expect(sheetBox).toHaveAccessibleDescription(NONE_YET);
  await expect(sheet.getByText(NONE_YET)).toBeVisible();
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  // With its reverse card: the helper says how to delete it, and stays while unticking.
  await row.click();
  await expect(sheetBox).toHaveAccessibleDescription(HAS_ONE);
  await sheetBox.uncheck();
  await expect(sheetBox).toHaveAccessibleDescription(HAS_ONE);
  await expect(sheet.getByText(HAS_ONE)).toBeVisible();
  await sheet.getByRole('button', { name: 'Cancel' }).click();
});
