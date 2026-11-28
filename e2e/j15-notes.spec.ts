// J15, R-C1 (D140, D141, D142; mockups/r-c1-plan.md §8): RC1-1 the version 2 upgrade of a real version 1
// database written with plain IndexedDB before the app opens it, and a tab left open when a newer version
// takes the database over; RC1-2's core (Save 2 cards, one card per note per day, "Next: 1 card tomorrow.",
// the reverse card the next day, a text edit, turning the reverse card off with its confirm); RC1-4's double
// tap and paste with Both directions; and R-B's carry-over F1 (Start over keeps a chip picked by hand).
import { expect, test, type Page } from '@playwright/test';
import { V1_STORE_SPECS, buildV1Fixture, toWire, writeRawV1 } from '../src/dev/v1fixture';
import { cards as cardsText } from '../src/lib/copy';
import type { Card, Note, Test } from '../src/lib/db';
import { fromV1 } from '../src/lib/notes';
import { activeCards, computeDue } from '../src/lib/queue';
import { createScheduler, SCHED_KEYS } from '../src/lib/scheduler';
import { studiedLine, whenLine, withAside } from '../src/lib/testCopy';
import { isNewCard } from '../src/lib/scheduler';
import { levelLine, levelOf, xpOf } from '../src/lib/xp';
import { MONDAY_10AM, cardsWithText, countRecords, createDeck, installClock, rate, readAllStores, showAnswer } from './helpers';

// The fixture's local days are New York's, like the browser's (playwright.config.ts).
process.env.TZ = 'America/New_York';

const NBSP = ' ';
type Row = Record<string, unknown>;

/** The database's native version (Dexie's version × 10), read with plain IndexedDB. */
function nativeVersion(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const req = indexedDB.open('nigiri');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const v = req.result.version;
          req.result.close();
          resolve(v);
        };
      }),
  );
}

const sched = (c: Row) => Object.fromEntries(SCHED_KEYS.map((k) => [k, c[k]]));

test('J15 RC1-1: a real version 1 database upgrades (R-C3: to version 3, IndexedDB 30) with every card, schedule, mark and review identical; an old tab shows the reload screen', async ({ page, context }) => {
  await installClock(page, MONDAY_10AM);
  const s = await createScheduler();
  const fixture = buildV1Fixture(s, MONDAY_10AM.getTime());
  const wire = toWire(fixture) as Record<string, Row[]>;

  // Plain IndexedDB at version 10, before the app has ever opened (a static file on the same origin).
  await page.goto('./pwa-192.png');
  await page.evaluate(writeRawV1, { name: 'nigiri', wire, stores: { ...V1_STORE_SPECS } });
  expect(await nativeVersion(page)).toBe(10);

  await page.goto('./#/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // R-C3 (D152): version 3 has version 2's stores and no upgrade of its own, so 10 → 30 writes what 10 → 20 did.
  expect(await nativeVersion(page)).toBe(30);

  // Every store as stored, compared with the version 1 records as JSON (dates as ISO text).
  const after = await readAllStores(page);
  const json = (x: unknown) => JSON.parse(JSON.stringify(x));
  const byId = <T extends Row>(xs: T[]) => [...xs].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  expect(after.notes).toHaveLength(30);
  expect(after.cards).toHaveLength(30);
  expect(after.reviews).toHaveLength(120);
  const v1Cards = byId(json(fixture.cards) as Row[]);
  const notes = byId(after.notes as Row[]);
  const cards = byId(after.cards as Row[]);
  for (const [i, v1] of v1Cards.entries()) {
    const { front, back, origin, ...rest } = v1;
    // The note: id = card id, kind basic, the text exactly as stored, origin as it was, the card's createdAt and deck.
    expect(notes[i]).toEqual({ id: v1.id, deckId: v1.deckId, kind: 'basic', front, back, createdAt: v1.createdAt, ...(origin !== undefined ? { origin } : {}) });
    // The card: every field identical (all 12 scheduling fields and the marks), no text, plus noteId and slot.
    expect(cards[i]).toEqual({ ...rest, noteId: v1.id, slot: 'fwd' });
    expect(sched(cards[i])).toEqual(sched(v1));
  }
  expect(notes.find((n) => n.id === 'v1-c01')!.front).toBe('  x ');
  expect(byId(after.reviews as Row[])).toEqual(byId(json(fixture.reviews) as Row[]));
  expect(after.decks).toEqual(byId(json(fixture.decks) as Row[]));
  expect(after.tests).toEqual(json(fixture.tests));
  expect(after.settings).toEqual(json(fixture.settings));

  // On screen: the numbers the same records give (version 1 and 2 rules agree on one card per note: tests/notes.test.ts 2).
  const moved = fixture.cards.map(fromV1);
  const v2Cards: Card[] = moved.map((m) => m.card);
  const v2Notes: Note[] = moved.map((m) => m.note);
  const tests = new Map<string, Test>(fixture.tests.map((t) => [t.deckId, t]));
  const lite = fixture.reviews.map((r) => ({ id: r.id, cardId: r.cardId, reviewTime: r.reviewTime, dueAt: r.dueAt }));
  const due = computeDue({ cards: activeCards(v2Cards), tests, firstReviewAt: new Map(), notesToday: new Set(), now: MONDAY_10AM });
  expect(due.resting.size).toBe(0);
  await expect(page.getByRole('main').getByRole('link', { name: `Review ${cardsText(due.due.length)}` })).toBeVisible();
  const xp = xpOf(v2Cards, lite, v2Notes).total;
  await expect(page.getByRole('region', { name: levelOf(xp).rank })).toContainText(levelLine(levelOf(xp)));
  // The test deck's line, and a deck without a test.
  await page.goto('./#/deck/v1-bio');
  const bio = activeCards(v2Cards.filter((c) => c.deckId === 'v1-bio'));
  const bioAside = v2Cards.filter((c) => c.deckId === 'v1-bio').length - bio.length;
  await expect(page.locator('.test-info')).toContainText(whenLine(fixture.tests[0].date, MONDAY_10AM));
  await expect(page.locator('.test-info')).toContainText(withAside(studiedLine(bio.filter((c) => !isNewCard(c)).length, bio.length), bioAside));
  await page.goto('./#/deck/v1-chem');
  const chem = v2Cards.filter((c) => c.deckId === 'v1-chem');
  const chemDue = due.dueByDeck.get('v1-chem') ?? 0;
  await expect(page.locator('.counts')).toHaveText(chemDue > 0 ? `${cardsText(chem.length)}, ${chemDue}${NBSP}due` : cardsText(chem.length));
  await expect(page.locator('.card-list').last().getByRole('listitem')).toHaveCount(chem.length);

  // An old tab: this one stays open while a newer version opens the database in another window.
  await page.goto('./#/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const other = await context.newPage();
  await other.goto('./pwa-192.png');
  await other.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        // R-C3: this build is 30, so a newer version is 40 (D152).
        const req = indexedDB.open('nigiri', 40);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          req.result.close();
          resolve();
        };
      }),
  );
  const heading = page.getByRole('heading', { level: 1, name: 'Nigiri was updated' });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(page.getByText('A newer version opened in another window. Reload this one to keep going. Your cards are saved.')).toBeVisible();
  await expect(page).toHaveTitle('Nigiri was updated');
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reload Nigiri' })).toBeEnabled();
  // It never reloads by itself; after a reload, a database this build can't read still says so (not D25's screen).
  await page.waitForTimeout(1500);
  await expect(heading).toBeVisible();
  await page.getByRole('button', { name: 'Reload Nigiri' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nigiri was updated' })).toBeVisible();
  await expect(page.getByText(/storage/i)).toHaveCount(0);
  await other.close();
});

/** Both directions on Add card, ticked through its label. */
const both = (page: Page) => page.getByRole('checkbox', { name: 'Both directions' });

test('J15 RC1-2: Save 2 cards, one card a day per note, the reverse card the next day, a text edit, and turning the reverse card off', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await page.getByLabel('Front').fill('Osmosis');
  await page.getByLabel('Back').fill('Water moving across a membrane');
  await both(page).check();
  await expect(page.getByRole('button', { name: `Save 2${NBSP}cards` })).toBeVisible();
  await page.getByRole('button', { name: `Save 2${NBSP}cards` }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toHaveText(`Saved 2${NBSP}cards. Biology has 2${NBSP}cards.`);
  // The box keeps its state for the next card on this visit.
  await expect(both(page)).toBeChecked();
  const added = page.locator('.added');
  await expect(added.locator('.added-xp')).toHaveText(`+15${NBSP}XP`);
  await expect(added.getByRole('listitem')).toHaveCount(1);
  await expect(added.locator('.tag')).toHaveText('Both directions');

  const saved = await cardsWithText(page);
  expect(await countRecords(page, 'notes')).toBe(1);
  expect(saved).toHaveLength(2);
  const fwd = saved.find((c) => c.slot === 'fwd')!;
  const rev = saved.find((c) => c.slot === 'rev')!;
  expect(fwd.id).not.toBe(rev.id);
  expect([fwd.state, rev.state, fwd.cardId, rev.cardId]).toEqual([0, 0, fwd.id, rev.id]);
  expect([rev.front, rev.back]).toEqual(['Water moving across a membrane', 'Osmosis']);

  // Today counts 1 today: the reverse card rests behind its forward card.
  await page.goto('./#/');
  await expect(page.getByRole('main').getByRole('link', { name: `Review 1${NBSP}card` })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: `Review 1${NBSP}card` }).click();
  await expect(page.locator('.rcard .t-card')).toHaveText('Osmosis');
  await expect(page.locator('.rcard-cue')).toHaveCount(0);
  await showAnswer(page);
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  await expect(page.locator('.done-next')).toHaveText(`Next: 1${NBSP}card tomorrow.`);
  const afterRating = await cardsWithText(page);
  const reviews = (await readAllStores(page)).reviews as Row[];
  expect(reviews.map((r) => r.cardId)).toEqual([fwd.id]);
  expect(afterRating.find((c) => c.id === rev.id)).toEqual(rev); // the reverse card is untouched

  // A text edit on the deck page leaves both schedules as they were.
  await page.getByRole('link', { name: 'Back to home' }).click();
  await page.getByRole('region', { name: 'Decks' }).getByRole('link', { name: /Biology/ }).click();
  const row = page.locator('.card-list').last().getByRole('button').first();
  await expect(row.locator('.tag')).toHaveText('Both directions');
  await row.click();
  const sheet = page.getByRole('dialog', { name: 'Edit card' });
  await expect(sheet.getByRole('checkbox', { name: 'Both directions' })).toBeChecked();
  await sheet.getByLabel('Back', { exact: true }).fill('Water moving across a membrane, toward more solute');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  const edited = await cardsWithText(page);
  for (const c of afterRating) expect(sched(edited.find((e) => e.id === c.id)!)).toEqual(sched(c));
  expect(edited.find((c) => c.id === rev.id)!.front).toBe('Water moving across a membrane, toward more solute');

  // The next local day the reverse card shows, with "Reverse card" in its band.
  await page.clock.setSystemTime(new Date('2026-11-10T09:00:00-05:00'));
  await page.goto('./#/');
  await page.getByRole('main').getByRole('link', { name: `Review 1${NBSP}card` }).click();
  await expect(page.locator('.rcard .t-card')).toHaveText('Water moving across a membrane, toward more solute');
  await expect(page.locator('.rcard-band')).toHaveText(/Biology.*Reverse card/);
  await showAnswer(page);
  await expect(page.locator('.rcard .answer')).toHaveText('Osmosis');
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  const fwdDue = (await cardsWithText(page)).find((c) => c.id === fwd.id)!.dueAt;

  // Turning it off with a review on the reverse card asks first; Delete reverse card removes only it.
  await page.getByRole('link', { name: 'Back to home' }).click();
  await page.getByRole('region', { name: 'Decks' }).getByRole('link', { name: /Biology/ }).click();
  await row.click();
  await sheet.getByRole('checkbox', { name: 'Both directions' }).uncheck();
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Delete the reverse card?' });
  await expect(confirm).toContainText(`This deletes the reverse card and its 1${NBSP}review. The card that asks the front stays, with its reviews.`);
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(sheet.getByRole('checkbox', { name: 'Both directions' })).toBeFocused();
  expect(await countRecords(page, 'cards')).toBe(2);
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await confirm.getByRole('button', { name: 'Delete reverse card' }).click();
  await expect(sheet).toBeHidden();
  await expect(row).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toHaveText(`Saved. Biology has 1${NBSP}card.`);
  const left = await cardsWithText(page);
  expect(left.map((c) => c.id)).toEqual([fwd.id]);
  expect(left[0].dueAt).toBe(fwdDue);
  expect(((await readAllStores(page)).reviews as Row[]).map((r) => r.cardId)).toEqual([fwd.id]);
  await expect(row.locator('.tag')).toHaveCount(0);

  // On again for a card with reviews: a new reverse card, New (reps 0); the forward card unchanged.
  await row.click();
  await sheet.getByRole('checkbox', { name: 'Both directions' }).check();
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  const again = await cardsWithText(page);
  expect(again).toHaveLength(2);
  const newRev = again.find((c) => c.slot === 'rev')!;
  expect([newRev.reps, newRev.state]).toEqual([0, 0]);
  expect(newRev.id).not.toBe(rev.id);
  expect(sched(again.find((c) => c.id === fwd.id)!)).toEqual(sched(left[0]));
});

test('J15 RC1-4: a double tap on Save 2 cards makes 1 note and 2 cards; paste with Both directions makes 2 cards a row', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await page.getByLabel('Front').fill('Mitosis');
  await page.getByLabel('Back').fill('Cell division into two identical cells');
  await both(page).check();
  const save = page.getByRole('button', { name: `Save 2${NBSP}cards` });
  await save.evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toHaveText(`Saved 2${NBSP}cards. Biology has 2${NBSP}cards.`);
  await page.waitForTimeout(300);
  expect(await countRecords(page, 'notes')).toBe(1);
  expect(await countRecords(page, 'cards')).toBe(2);

  // The deck page: one row with "Both directions"; the cover counts cards.
  const deckId = ((await readAllStores(page)).decks as Row[])[0].id as string;
  await page.goto(`./#/deck/${deckId}`);
  await expect(page.locator('.counts')).toHaveText(`2${NBSP}cards, 1${NBSP}due`);
  await expect(page.locator('.card-list').last().getByRole('listitem')).toHaveCount(1);
  await expect(page.locator('.card-list').last().locator('.tag')).toHaveText('Both directions');

  // Paste a list: 3 rows ticked with Both directions on → Add 6 cards → 6 cards, 3 notes, all pasted.
  await page.goto(`./#/deck/${deckId}/paste`);
  await page.getByRole('textbox', { name: 'Your list' }).fill('alpha - one\nbeta - two\ngamma - three');
  await page.getByRole('button', { name: 'Check the list' }).click();
  const rows = page.getByRole('list', { name: 'Cards from your list' }).getByRole('listitem');
  for (let i = 0; i < 3; i++) await rows.nth(i).getByRole('checkbox').check({ force: true });
  await expect(page.getByRole('button', { name: `Add 3${NBSP}cards` })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Both directions' }).check();
  await page.getByRole('button', { name: `Add 6${NBSP}cards` }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Added' })).toHaveText(`Added 6${NBSP}cards to Biology.`);
  expect(await countRecords(page, 'notes')).toBe(4);
  expect(await countRecords(page, 'cards')).toBe(8);
  const pasted = (await cardsWithText(page)).filter((c) => c.origin === 'paste');
  expect(pasted).toHaveLength(6);
  expect(pasted.filter((c) => c.slot === 'rev')).toHaveLength(3);
});

test('J15 CR-19F F1: Start over on the redirected screen keeps a chip picked by hand, and the next list saves there', async ({ page }) => {
  await page.goto('./#/');
  await createDeck(page, 'Chemistry', 'Yellow');
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await page.goto('./#/');
  await createDeck(page, 'Spanish', 'Blue');
  const decks = (await readAllStores(page)).decks as Row[];
  const id = (name: string) => decks.find((d) => d.name === name)!.id as string;
  const box = page.getByRole('textbox', { name: 'Your list' });

  // Chemistry's list waits; Biology's paste route opens it on /paste.
  await page.goto(`./#/deck/${id('Chemistry')}/paste`);
  await box.fill('mole - 6.02 x 10^23 particles');
  await page.getByRole('button', { name: 'Check the list' }).click();
  await page.goto(`./#/deck/${id('Biology')}/paste`);
  await expect(page.getByRole('radio', { name: 'Chemistry' })).toBeChecked();
  // Spanish, picked by hand, then Start over: Spanish stays picked.
  await page.getByRole('radio', { name: 'Spanish' }).check();
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('alertdialog', { name: 'Start over?' }).getByRole('button', { name: 'Start over' }).click();
  await expect(box).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Spanish' })).toBeChecked();
  // The next list saves to Spanish.
  await box.fill('hola - hello');
  await page.getByRole('button', { name: 'Check the list' }).click();
  await page.getByRole('list', { name: 'Cards from your list' }).getByRole('listitem').first().getByRole('checkbox').check({ force: true });
  await page.getByRole('button', { name: `Add 1${NBSP}card` }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Added' })).toHaveText(`Added 1${NBSP}card to Spanish.`);
  const cards = await cardsWithText(page);
  expect(cards.map((c) => [c.front, c.deckId])).toEqual([['hola', id('Spanish')]]);
});
