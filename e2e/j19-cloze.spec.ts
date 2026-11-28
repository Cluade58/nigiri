// J19, R-C3 Cloze subset (D152–D154; mockups/r-c3-plan.md's acceptance checks RC3-1 to RC3-5), in the built app on
// the phone project. Everything goes through the UI as a person would; IndexedDB is read to count what was saved,
// and written only where a check needs a database the UI can't make (RC3-5's version 40, as J15 does).
// RC3-1: Make blank, Extra, the boxes' line, "Save 2 cards", Preview's 2 cards, the saved line, the records, +15 XP,
// a double tap, Basic as before, and each refusal's line with nothing changed. RC3-2: the gap read as "blank", the
// other blank's words, the answer and Extra, no reflow on reveal, one review on c1's card, Practice the same.
// RC3-3: a reworded blank keeps every schedule; a removed reviewed blank asks first and takes only its card and
// reviews; a new blank is a New card numbered c4; zero and malformed blanks refused; review mode rewords but can't add
// or remove; a Basic card can't gain blanks. RC3-4: one blank per note a day and "Next: 1 card tomorrow."; with the
// test 2 days away the share (3 of 5) and the rest the next day; Study N early brings every blank in. RC3-5: §7's
// numbers on screen, a format 3 round trip, format 1 and 2 files restored, broken files refused with nothing
// changed, the database at 30, and a version 40 database showing the reload screen. §0 (CR-19M): a digit pressed
// right after the rating digit doesn't land in the next typed card's field.
// Pass 2 (R17): Make blank from the keyboard on Add card and in the edit sheet (D155(1), QA-20A D1); Add card numbers
// from the field only (D155(2)); Bold's own line on a blank; the sheet's key line clears on a Front edit (CR-20A F2);
// a card on screen whose blank another tab removed goes with the "isn't here" line on return (CR-20A F1).
// Pass 3 (R18): "Blanks go in Front" only when Back/Extra was the last field (D156(3)); Add card's numbering after a
// cleared Front in a test of its own, so it runs alone (CR-20B L2).
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { SCHED_KEYS } from '../src/lib/scheduler';
import { GUARD_WAIT_MS, MONDAY_10AM, countRecords, createDeck, installClock, rate, readAllStores, showAnswer } from './helpers';

const NBSP = ' ';
type Row = Record<string, unknown>;

const front = (page: Page | Locator) => page.getByLabel('Front', { exact: true });
const extra = (page: Page | Locator) => page.getByLabel('Extra (optional)');
const makeBlank = (page: Page | Locator) => page.getByRole('button', { name: 'Make blank', exact: true });
const zoneStatus = (page: Page) => page.locator('.add-zone .status');
const keys = (page: Page) => page.getByRole('group', { name: 'How well did you know it?' });
const selection = (field: Locator) => field.evaluate((el: HTMLTextAreaElement) => [el.value, el.selectionStart, el.selectionEnd] as const);

/** Focuses a field and selects `text` in it (the `from`th character on), as a person dragging over the words would. */
async function selectIn(field: Locator, text: string, from = 0) {
  await field.evaluate(
    (el: HTMLTextAreaElement, [t, f]) => {
      const i = el.value.indexOf(t as string, f as number);
      el.focus();
      el.setSelectionRange(i, i + (t as string).length);
    },
    [text, from] as const,
  );
}

/** On Add card: a front (and Extra), saved; checks the saved line's card counts. */
async function addCloze(page: Page, text: string, extraText: string, deck: string, made: number, total: number) {
  await front(page).fill(text);
  if (extraText) await extra(page).fill(extraText);
  await page.getByRole('button', { name: made === 1 ? 'Save card' : `Save ${made} cards` }).click();
  const line = made === 1 ? `Saved. ${deck} has ${total}${NBSP}${total === 1 ? 'card' : 'cards'}.` : `Saved ${made}${NBSP}cards. ${deck} has ${total}${NBSP}cards.`;
  await expect(zoneStatus(page)).toHaveText(line);
}

const deckIdOf = (page: Page) => page.evaluate(() => location.hash.split('/')[2]);
const sched = (c: Row) => JSON.stringify(SCHED_KEYS.map((k) => c[k]));

test('J19 RC3-1: Make blank, Extra, Save 2 cards, Preview, the saved line and the records; a double tap; Basic as before; every refusal', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  const key = makeBlank(page);
  // The bar's order: Bold, List, Make blank, Preview; one row at 390.
  await expect(page.locator('.format-bar.has-blank > button')).toHaveText(['Bold', 'List', 'Make blank', 'Preview']);
  const tops = await page.locator('.format-bar > button').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);

  await front(page).fill('Mitochondria make ATP');
  await selectIn(front(page), 'Mitochondria');
  await key.click();
  expect(await selection(front(page))).toEqual(['{{c1::Mitochondria}} make ATP', 6, 18]);
  await expect(front(page)).toBeFocused();
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.format-bar .sr-only')).toHaveText('Blank made. Back is now Extra, and optional.');
  await expect(extra(page)).toBeVisible();
  await expect(page.getByText("Blanks don't use Both directions or Type the answer.")).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Both directions' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save card' })).toBeVisible();
  await selectIn(front(page), 'ATP');
  await key.click();
  await expect(front(page)).toHaveValue('{{c1::Mitochondria}} make {{c2::ATP}}');
  await expect(page.getByRole('button', { name: 'Save 2 cards' })).toBeVisible();
  await expect(page.locator('.format-bar .sr-only')).toHaveText('Blank made. 2 blanks.');

  // Preview: 2 cards, each with its gap and its words.
  await page.getByRole('button', { name: 'Preview' }).click();
  const preview = page.getByRole('dialog', { name: 'Preview' });
  await expect(preview.getByText('2 cards, one for each blank.')).toBeVisible();
  const list = preview.getByRole('region', { name: 'Cards' });
  // QA-20A D2: the region holds a list (it isn't one), so a screen reader hears "list, 2 items".
  await expect(list.getByRole('list')).toHaveCount(1);
  await expect(list.getByRole('list').getByRole('listitem')).toHaveCount(2);
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.locator('.gap')).toHaveCount(2);
  await expect(list.getByRole('listitem').nth(0).locator('.answer')).toHaveText('Mitochondria');
  await expect(list.getByRole('listitem').nth(1).locator('.answer')).toHaveText('ATP');
  await preview.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Save 2 cards' }).click();
  await expect(zoneStatus(page)).toHaveText(`Saved 2${NBSP}cards. Biology has 2${NBSP}cards.`);
  let { notes, cards } = await readAllStores(page);
  expect(notes).toHaveLength(1);
  expect((notes[0] as Row).kind).toBe('cloze');
  expect((cards as Row[]).map((c) => [c.slot, c.reps, c.noteId === (notes[0] as Row).id]).sort()).toEqual([
    ['c1', 0, true],
    ['c2', 0, true],
  ]);
  for (const c of cards as Row[]) expect(new Date(c.dueAt as string).getTime()).toBeLessThanOrEqual(Date.parse('2026-11-09T15:01:00Z'));
  await expect(page.locator('.added-xp')).toHaveText(`+15${NBSP}XP`);
  await expect(page.locator('.added-list .tag').first()).toHaveText('2 blanks');

  // A double tap: one card written, 2 cards.
  await front(page).fill('{{c1::Osmosis}} moves {{c2::water}}');
  await page.getByRole('button', { name: 'Save 2 cards' }).evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(zoneStatus(page)).toHaveText(`Saved 2${NBSP}cards. Biology has 4${NBSP}cards.`);
  expect(await countRecords(page, 'notes')).toBe(2);
  expect(await countRecords(page, 'cards')).toBe(4);

  // A front with no blank: exactly as before.
  await front(page).fill('Cristae');
  await page.getByLabel('Back', { exact: true }).fill('The folds of the inner membrane');
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(zoneStatus(page)).toHaveText(`Saved. Biology has 5${NBSP}cards.`);
  ({ notes, cards } = await readAllStores(page));
  const basic = (notes as Row[]).find((x) => x.front === 'Cristae')!;
  expect(basic.kind).toBe('basic');
  expect((cards as Row[]).filter((c) => c.noteId === basic.id).map((c) => c.slot)).toEqual(['fwd']);

  // The key's refusals (§11.4): an ink line, the text unchanged, no aria-invalid.
  const before = await readAllStores(page);
  const keyCases: [string, string | null, string][] = [
    ['A cell makes ATP', null, 'Select the words to hide, then tap Make blank.'],
    ['A cell  makes ATP', '  ', 'Select a word, not just spaces.'],
    ['A cell makes {{c1::ATP}} here', 'makes {{c', 'Part of that is already a blank. Select words outside it.'],
    ['A cell\nmakes ATP', 'cell\nmakes', 'A blank has to fit on one line. Select words on one line.'],
    ['Paris', 'Paris', 'Leave some words outside the blank, so the card still asks something.'],
    ['A **cell** makes ATP', 'cell', "A blank can't be bold or inside bold. Remove the ** first."],
    ['A cell::makes ATP', 'cell::makes', "A blank can't contain ::. Select words without it."],
    [[1, 2, 3, 4, 5].map((i) => `w {{c${i}::${i}}}`).join(' ') + ' more', 'more', 'A front can have up to 5 blanks. Put the rest on a new card.'],
  ];
  for (const [text, sel, line] of keyCases) {
    await front(page).fill(text);
    if (sel === null) await front(page).evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(2, 2));
    else await selectIn(front(page), sel);
    await key.click();
    await expect(zoneStatus(page), line).toHaveText(line);
    await expect(zoneStatus(page)).toHaveClass(/is-note/);
    await expect(front(page)).toHaveValue(text);
    await expect(front(page)).not.toHaveAttribute('aria-invalid', 'true');
  }
  // Selection in Back/Extra, and the line clears on the next Front edit.
  await front(page).fill('A cell makes ATP');
  await page.getByLabel('Back', { exact: true }).fill('An answer');
  await selectIn(page.getByLabel('Back', { exact: true }), 'answer');
  await key.click();
  await expect(zoneStatus(page)).toHaveText('Blanks go in Front. Select the words to hide there.');
  await front(page).press('End');
  await front(page).pressSequentially('!');
  await expect(zoneStatus(page)).toHaveText('');
  await page.getByLabel('Back', { exact: true }).fill('');

  // The save's refusals: a red line, Front invalid and focused with the bad blank selected, nothing saved.
  const saveCases: [string, string, string][] = [
    ['A {{c1::   }} b', '{{c1::   }}', 'Not saved: a blank has no words in it.'],
    ['A {{c1::b {{c2::c}} d}}', '{{c1::b {{c2::c}}', "Not saved: a blank can't hold another blank."],
    ['A {{c1::b\nc}} d', '{{c1::b\nc}}', 'Not saved: a blank runs across two lines. Keep each blank on one line.'],
    ['{{c1::Paris}}', '{{c1::Paris}}', 'Not saved: a blank covers the whole front. Leave some words outside it.'],
    ['A **{{c1::b}}** c', '{{c1::b}}', "Not saved: a blank can't be bold or inside bold."],
    ['A {{c1::b::hint}} c', '{{c1::b::hint}}', "Not saved: a blank can't contain ::."],
    ['A {{c1::b c', '{{c1::b c', "Not saved: a blank isn't closed. End it with }}."],
    ['A {{c100::b}} c', '{{c100::b}}', 'Not saved: blank numbers run from c1 to c99.'],
    ['A {{c2::b}} {{c2::c}}', '{{c2::c}}', 'Not saved: two blanks are both c2. Give each its own number.'],
    [[1, 2, 3, 4, 5, 6].map((i) => `w {{c${i}::${i}}}`).join(' '), '{{c6::6}}', 'Not saved: a front can have up to 5 blanks. This one has 6.'],
  ];
  for (const [text, bad, line] of saveCases) {
    await front(page).fill(text);
    await page.locator('.add-zone .btn-primary').click();
    await expect(zoneStatus(page), line).toHaveText(line);
    await expect(zoneStatus(page)).toHaveClass(/is-error/);
    await expect(front(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(front(page)).toBeFocused();
    const [, s, e] = await selection(front(page));
    expect(text.slice(s, e), line).toBe(bad);
  }
  expect(await readAllStores(page)).toEqual(before);
});

test('J19 RC3-2: the gap reads as "blank", the other blank shows its words; Show answer adds the words and Extra without moving the question; one review on c1', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await addCloze(page, '{{c1::Mitochondria}} make {{c2::ATP}}', 'From cell biology', 'Biology', 2, 2);
  const deckId = await deckIdOf(page);
  await page.goto(`./#/deck/${deckId}/review`);
  const q = page.locator('.rcard .t-card');
  await expect(q).toBeVisible();
  // One gap (c1), named "blank" for screen readers; c2's words in place; the answer nowhere in the page yet.
  await expect(q.locator('.gap')).toHaveCount(1);
  await expect(q.locator('.gap')).toHaveText('blank');
  expect((await q.innerText()).replace(/\s+/g, ' ').trim()).toBe('blank make ATP');
  expect(await page.locator('body').innerText()).not.toContain('Mitochondria');
  // A fixed width: 3.5em of the question's font size, whatever the answer's length (layout sizes: the card's lift
  // animation scales its box while it arrives).
  const layout = () =>
    q.evaluate((el: HTMLElement) => {
      const g = el.querySelector<HTMLElement>('.gap')!;
      return { em: parseFloat(getComputedStyle(el).fontSize), gapW: g.offsetWidth, gapX: g.offsetLeft, gapY: g.offsetTop, h: el.offsetHeight, w: el.offsetWidth, top: el.offsetTop };
    });
  const was = await layout();
  expect(Math.abs(was.gapW - 3.5 * was.em)).toBeLessThan(1);
  await showAnswer(page);
  await expect(page.locator('.cloze-answer .answer')).toHaveText('Mitochondria');
  await expect(page.locator('.cloze-answer .extra')).toHaveText('From cell biology');
  await expect(page.locator('.cloze-answer')).toBeFocused();
  // The question doesn't move or change on reveal (the gap stays a gap, where it was).
  expect(await layout()).toEqual(was);
  await expect(q.locator('.gap')).toHaveCount(1);
  const { cards } = await readAllStores(page);
  const c1 = (cards as Row[]).find((c) => c.slot === 'c1')!;
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  const { reviews } = await readAllStores(page);
  expect((reviews as Row[]).map((r) => r.cardId)).toEqual([c1.id]);
  await expect(page.getByText(`Next: 1${NBSP}card tomorrow.`)).toBeVisible();

  // Practice shows the same: each card's gap, then its words and Extra.
  await page.goto(`./#/deck/${deckId}/practice`);
  const pq = page.locator('.rcard .t-card');
  await expect(pq.locator('.gap')).toHaveCount(1);
  const asked = (await pq.innerText()).includes('ATP') ? 'Mitochondria' : 'ATP';
  await page.waitForTimeout(GUARD_WAIT_MS);
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(page.locator('.cloze-answer .answer')).toHaveText(asked);
  await expect(page.locator('.cloze-answer .extra')).toHaveText('From cell biology');
});

test('J19 RC3-3: edits keep schedules; a removed reviewed blank asks first; a new blank is New as c4; refusals; review mode; a Basic card can’t gain blanks', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await addCloze(page, 'The {{c1::mitochondria}} makes {{c2::ATP}} from {{c3::glucose}}', '', 'Biology', 3, 3);
  await front(page).fill('Osmosis');
  await page.getByLabel('Back', { exact: true }).fill('Water moving across a membrane');
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(zoneStatus(page)).toHaveText(`Saved. Biology has 4${NBSP}cards.`);
  const deckId = await deckIdOf(page);
  // Review c1 (the only blank due today) once.
  await page.goto(`./#/deck/${deckId}/review`);
  await expect(page.locator('.rcard .t-card .gap')).toHaveCount(1);
  expect(await page.locator('.rcard .t-card').innerText()).toContain('makes ATP from glucose');
  await showAnswer(page);
  await rate(page, 'Good');
  await page.getByRole('link', { name: /End session/ }).click();
  await page.goto(`./#/deck/${deckId}`);

  // The row (its blank count changes as blanks go and come, so it's found by its words).
  const row = page.locator('.card-list li').filter({ hasText: 'glucose' });
  await expect(row).toHaveCount(1);
  await expect(row.locator('.tag')).toHaveText(['3 blanks']);
  await expect(row.locator('.f')).toHaveText('The […]blank makes […]blank from […]blank');
  await expect(row.locator('.b')).toHaveText('mitochondria, ATP, glucose');
  const sheet = page.getByRole('dialog', { name: 'Edit card' });

  // A wording change: every schedule byte-identical.
  let stored = await readAllStores(page);
  const before = new Map((stored.cards as Row[]).map((c) => [c.id, sched(c)]));
  await row.getByRole('button').click();
  await expect(extra(sheet)).toBeVisible();
  await expect(makeBlank(sheet)).toBeVisible();
  await expect(sheet.getByRole('checkbox')).toHaveCount(0);
  await front(sheet).fill('The {{c1::mitochondria}} makes {{c2::adenosine triphosphate}} from {{c3::glucose}}');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toHaveCount(0);
  stored = await readAllStores(page);
  for (const c of stored.cards as Row[]) expect(sched(c)).toBe(before.get(c.id));

  // Removing the reviewed blank (c1): the confirm names its review; Cancel saves nothing and goes back to Front.
  await row.getByRole('button').click();
  await front(sheet).fill('The mitochondria makes {{c2::adenosine triphosphate}} from {{c3::glucose}}');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Delete the card that asks for “mitochondria”?' });
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText('You removed this blank, so its card and its 1' + NBSP + 'review go. The other blanks keep their cards and reviews.');
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(front(sheet)).toBeFocused();
  expect(await readAllStores(page)).toEqual(stored);
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete card' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toHaveText(`Saved. Biology has 3${NBSP}cards.`);
  const c1 = (stored.cards as Row[]).find((c) => c.slot === 'c1')!;
  let after = await readAllStores(page);
  expect((after.cards as Row[]).some((c) => c.id === c1.id)).toBe(false);
  expect(after.reviews).toHaveLength(0);
  for (const c of after.cards as Row[]) expect(sched(c)).toBe(before.get(c.id));

  // A new blank: the next number (c4, above the stored c3), a New card.
  await row.getByRole('button').click();
  await selectIn(front(sheet), 'mitochondria');
  await makeBlank(sheet).click();
  await expect(front(sheet)).toHaveValue('The {{c4::mitochondria}} makes {{c2::adenosine triphosphate}} from {{c3::glucose}}');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toHaveCount(0);
  after = await readAllStores(page);
  const c4 = (after.cards as Row[]).find((c) => c.slot === 'c4')!;
  expect([c4.reps, c4.state]).toEqual([0, 0]);

  // Zero and malformed blanks: refused in red, nothing saved.
  await row.getByRole('button').click();
  for (const [text, line] of [
    ['The mitochondria makes ATP', 'Not saved: keep at least one blank in the front.'],
    ['The {{c4::mitochondria makes {{c2::ATP}}', "Not saved: a blank can't hold another blank."],
  ] as const) {
    await front(sheet).fill(text);
    await sheet.getByRole('button', { name: 'Save changes' }).click();
    await expect(sheet.locator('.sheet-save .status')).toHaveText(line);
    await expect(front(sheet)).toHaveAttribute('aria-invalid', 'true');
    expect(await readAllStores(page)).toEqual(after);
  }
  await sheet.getByRole('button', { name: 'Cancel' }).click();

  // A Basic card gaining blank markup is refused (D154(3)).
  await page.locator('.card-list li').filter({ hasText: 'Osmosis' }).last().getByRole('button').click();
  await expect(makeBlank(sheet)).toHaveCount(0);
  await front(sheet).fill('{{c1::Osmosis}} moves water');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet.locator('.sheet-save .status')).toHaveText("Not saved: blanks can't be added to this card. Write it again on Add card.");
  expect(await readAllStores(page)).toEqual(after);
  await sheet.getByRole('button', { name: 'Cancel' }).click();

  // Review mode: a blank's words can change; adding or removing one is refused.
  await page.goto(`./#/deck/${deckId}/review`);
  const blankCard = page.locator('.rcard .t-card .gap');
  for (let i = 0; i < 3 && (await blankCard.count()) === 0; i++) {
    await showAnswer(page);
    await rate(page, 'Good');
    await expect(page.locator('.rcard .t-card')).toBeVisible();
  }
  await expect(blankCard).toHaveCount(1);
  await showAnswer(page);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('dialog', { name: 'This card' }).getByRole('button', { name: 'Edit this card' }).click();
  await expect(sheet.getByText('This front makes 3 cards, and changes show on all of them. To add or remove a blank, use the deck page.')).toBeVisible();
  await expect(makeBlank(sheet)).toHaveCount(0);
  const now = await readAllStores(page);
  await front(sheet).fill('The {{c4::mitochondria}} makes ATP from {{c3::glucose}}');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet.locator('.sheet-save .status')).toHaveText("Not saved: here you can only change a blank's words. Add or remove blanks from the deck page.");
  expect(await readAllStores(page)).toEqual(now);
  await front(sheet).fill('The {{c4::mitochondrion}} makes {{c2::ATP}} from {{c3::glucose}}');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toHaveCount(0);
  const reworded = await readAllStores(page);
  for (const c of reworded.cards as Row[]) expect(sched(c)).toBe(sched((now.cards as Row[]).find((x) => x.id === c.id)!));
  expect((reworded.notes as Row[]).some((x) => x.front === 'The {{c4::mitochondrion}} makes {{c2::ATP}} from {{c3::glucose}}')).toBe(true);
});

test('J19 RC3-4: one blank a day without a test; the share with a test 2 days away; Study N early brings every blank in', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await addCloze(page, 'w1 {{c1::a}} w2 {{c2::b}} w3 {{c3::c}} w4 {{c4::d}} w5 {{c5::e}}', '', 'Biology', 5, 5);
  const deckId = await deckIdOf(page);
  // No test: one blank today, and Today's count is the session's.
  await page.goto('./#/');
  await page.getByRole('main').getByRole('link', { name: 'Review 1 card' }).click();
  await showAnswer(page);
  await rate(page, 'Good');
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  await expect(page.getByText(`Next: 1${NBSP}card tomorrow.`)).toBeVisible();

  // The test in 2 days (Wednesday): 4 unseen ÷ 2 days = 2 today (c1 was seen today: ⌈(4 + 1) ÷ 2⌉ − 1).
  await page.goto(`./#/deck/${deckId}/test`);
  await page.getByLabel('Test date').fill('2026-11-11');
  await page.getByRole('button', { name: 'Save test' }).click();
  await expect(page.getByRole('link', { name: /Edit test/ })).toBeVisible();
  await expect(page.locator('.test-info')).toContainText('4 not studied yet: 2 today, all by tomorrow');
  await page.getByRole('link', { name: 'Review 2 cards' }).click();
  for (let i = 0; i < 2; i++) {
    await showAnswer(page);
    await rate(page, 'Good');
  }
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  expect(await countRecords(page, 'reviews')).toBe(3);
  // The day before the test: the last 2 blanks are due (every blank in by the day before).
  await page.clock.setSystemTime(new Date('2026-11-10T09:00:00-05:00'));
  await page.goto(`./#/deck/${deckId}`);
  await expect(page.locator('.test-info')).toContainText('2 not studied yet, all due today');
  await expect(page.getByRole('link', { name: 'Review 2 cards' })).toBeVisible();

  // Study N early on an all-blank deck: a second deck, 2 cards of 3 and 2 blanks, the test in 5 days.
  await page.goto('./#/');
  await createDeck(page, 'Chemistry', 'Blue');
  await addCloze(page, 'A {{c1::mole}} is {{c2::6.02e23}} of {{c3::particles}}', '', 'Chemistry', 3, 3);
  await addCloze(page, '{{c1::Water}} is {{c2::H2O}}', '', 'Chemistry', 2, 5);
  const chem = await deckIdOf(page);
  await page.goto(`./#/deck/${chem}/test`);
  await page.getByLabel('Test date').fill('2026-11-15');
  await page.getByRole('button', { name: 'Save test' }).click();
  await expect(page.getByRole('link', { name: /Edit test/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Review 1 card' })).toBeVisible();
  await page.getByRole('link', { name: 'Study 4 cards early' }).click();
  for (let i = 0; i < 5; i++) {
    await showAnswer(page);
    await rate(page, 'Good');
  }
  await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
  const { cards } = await readAllStores(page);
  const ids = new Set((await readAllStores(page)).notes.filter((x) => (x as Row).deckId === chem).map((x) => (x as Row).id));
  expect((cards as Row[]).filter((c) => ids.has(c.noteId)).every((c) => (c.reps as number) > 0)).toBe(true);
});

test('J19 RC3-5: §7’s counts on screen; a format 3 round trip; format 1 and 2 files; broken files refused; the database at 30; a version 40 database', async ({ page, context }, testInfo) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  await addCloze(page, 'The {{c1::mitochondria}} makes {{c2::ATP}} from {{c3::glucose}}', '', 'Biology', 3, 3);
  await front(page).fill('Osmosis');
  await page.getByLabel('Back', { exact: true }).fill('Water');
  await page.getByRole('button', { name: 'Save card' }).click();
  await front(page).fill('la manzana');
  await page.getByLabel('Back', { exact: true }).fill('the apple');
  await page.getByRole('checkbox', { name: 'Both directions' }).check();
  await page.getByRole('button', { name: 'Save 2 cards' }).click();
  await expect(zoneStatus(page)).toHaveText(`Saved 2${NBSP}cards. Biology has 6${NBSP}cards.`);
  await expect(page.locator('.added-xp')).toHaveText(`+45${NBSP}XP`);
  const deckId = await deckIdOf(page);
  await page.goto(`./#/deck/${deckId}`);
  await expect(page.locator('.counts')).toContainText(`6${NBSP}cards`);
  await expect(page.locator('section').filter({ has: page.getByRole('heading', { name: 'Cards', exact: true }) }).locator('.card-list > li')).toHaveCount(3);
  await expect(page.getByRole('link', { name: 'Practice all 6 cards' })).toBeVisible();
  // The fit check: 6 cards at 20 seconds, the test tomorrow: 120 s, about 2 min.
  await page.getByRole('link', { name: /Add a test/ }).click();
  await page.getByLabel('Test date').fill('2026-11-10');
  await expect(page.locator('.fit')).toContainText(`6${NBSP}cards at 20${NBSP}seconds each, with 1${NBSP}day left, needs about 2${NBSP}min a day`);
  await page.getByRole('button', { name: 'Save test' }).click();
  await expect(page.locator('.test-info')).toContainText('6 not studied yet, all due today');

  // The database: IndexedDB 30.
  const native = () =>
    page.evaluate(
      () =>
        new Promise<number>((resolve, reject) => {
          const req = indexedDB.open('nigiri');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            resolve(req.result.version);
            req.result.close();
          };
        }),
    );
  expect(await native()).toBe(30);
  // A reload runs the self-repair on clean data: nothing changes.
  const stored = await readAllStores(page);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await readAllStores(page)).toEqual(stored);

  // Export: format 3, 3 written cards and 6 cards.
  await page.getByRole('link', { name: 'Settings' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  const file = testInfo.outputPath('rc3.json');
  await download.saveAs(file);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  expect([json.format, json.notes.length, json.cards.length]).toEqual([3, 3, 6]);
  const restoreLine = page.getByRole('status').nth(1);
  const restore = async (text: string, name: string) => {
    const path = testInfo.outputPath(name);
    writeFileSync(path, text);
    await page.locator('input[type="file"]').setInputFiles(path);
  };
  const confirmReplace = async () => {
    const dialog = page.getByRole('dialog', { name: 'Replace everything in this browser?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Replace everything' }).click();
  };

  // Broken files: refused before anything changes.
  const cloze = json.notes.find((x: Row) => x.kind === 'cloze');
  const mismatched = structuredClone(json);
  mismatched.cards.find((c: Row) => c.slot === 'c3').slot = 'c4';
  await restore(JSON.stringify(mismatched), 'mismatch.json');
  await expect(restoreLine).toHaveText("Not restored. A card in this backup doesn't match the blanks in its front, so nothing changed. Tap Restore a backup to pick another.");
  const nested = structuredClone(json);
  nested.notes.find((x: Row) => x.id === cloze.id).front = 'The {{c1::mito {{c2::ATP}} x}} {{c3::glucose}}';
  await restore(JSON.stringify(nested), 'nested.json');
  await expect(restoreLine).toHaveText("Not restored. A card's blanks in this backup can't be read, so nothing changed. Tap Restore a backup to pick another.");
  expect(await readAllStores(page)).toEqual(stored);

  // Format 2 (no Cloze) and format 1 files restore.
  const two = { ...json, format: 2, notes: json.notes.filter((x: Row) => x.kind !== 'cloze'), cards: json.cards.filter((c: Row) => c.noteId !== cloze.id) };
  await restore(JSON.stringify(two), 'two.json');
  await confirmReplace();
  await expect(restoreLine).toContainText('Restored');
  expect(await countRecords(page, 'cards')).toBe(3);
  const basicNote = json.notes.find((x: Row) => x.kind === 'basic');
  const basicCard = { ...json.cards.find((c: Row) => c.noteId === basicNote.id), front: basicNote.front, back: basicNote.back };
  delete basicCard.noteId;
  delete basicCard.slot;
  const one = { ...json, format: 1, notes: undefined, cards: [basicCard] };
  await restore(JSON.stringify(one), 'one.json');
  await confirmReplace();
  await expect(restoreLine).toContainText('Restored');
  expect(await countRecords(page, 'cards')).toBe(1);

  // The format 3 file round-trips exactly.
  await restore(readFileSync(file, 'utf8'), 'three.json');
  await confirmReplace();
  await expect(restoreLine).toContainText('Restored');
  expect(await readAllStores(page)).toEqual(stored);

  // A newer version (IndexedDB 40) opening the database in another window: this one shows the reload screen.
  await page.goto('./#/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const other = await context.newPage();
  await other.goto('./pwa-192.png');
  await other.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('nigiri', 40);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          req.result.close();
          resolve();
        };
      }),
  );
  await expect(page.getByRole('heading', { level: 1, name: 'Nigiri was updated' })).toBeVisible();
  await other.close();
});

test('J19 R17 (CR-20A F1): the card on screen loses its blank in another tab; on return the line says so and the next card comes, no review written', async ({ page, context }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  // Typed markup: blanks c3 and c5, so c3 is the card asked first (c5 rests behind it today).
  await addCloze(page, '{{c3::ATP}} comes from {{c5::glucose}}', '', 'Biology', 2, 2);
  const deckId = await deckIdOf(page);
  await page.goto(`./#/deck/${deckId}/review`);
  const q = page.locator('.rcard .t-card');
  await expect(q.locator('.gap')).toHaveCount(1);
  expect((await q.innerText()).replace(/\s+/g, ' ').trim()).toBe('blank comes from glucose');

  // Another tab removes that blank on the deck page (c3 has no reviews, so no confirm).
  const other = await context.newPage();
  await other.goto(`./#/deck/${deckId}`);
  await other.locator('.card-list li').filter({ hasText: 'glucose' }).getByRole('button').click();
  const sheet = other.getByRole('dialog', { name: 'Edit card' });
  await front(sheet).fill('ATP comes from {{c5::glucose}}');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toHaveCount(0);
  await other.close();

  // Back on this tab: the re-read finds the card gone.
  await page.bringToFront();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('.review-notice')).toHaveText("That card isn't here anymore.");
  await expect(q.locator('.gap')).toHaveCount(1);
  await expect(q).toHaveText(/ATP comes from/);
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeFocused();
  expect(await countRecords(page, 'reviews')).toBe(0);
  expect(await countRecords(page, 'cards')).toBe(1);
});

test('J19 R18 (D156(3), UI-CRIT-20B F2): "Blanks go in Front" only when Back/Extra was the last field; a selection left in Back after Bold doesn’t count', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  const key = makeBlank(page);
  const back = page.getByLabel('Back', { exact: true });
  await front(page).fill('Mitochondria make ATP');
  await back.fill('An answer here');
  // Bold on Back's selection: Back keeps "answer" selected while the caret goes to Front.
  await selectIn(back, 'answer');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await expect(back).toHaveValue('An **answer** here');
  const [, bs, be] = await selection(back);
  expect(bs).toBeLessThan(be);
  await front(page).press('End');
  await key.click();
  await expect(zoneStatus(page)).toHaveText('Select the words to hide, then tap Make blank.');
  await expect(front(page)).toHaveValue('Mitochondria make ATP');
  // A blank, then a selection in Extra with Front's caret outside the blank: the Extra line.
  await selectIn(front(page), 'ATP');
  await key.click();
  await expect(front(page)).toHaveValue('Mitochondria make {{c1::ATP}}');
  await front(page).press('Home');
  await extra(page).fill('From cell biology');
  await selectIn(extra(page), 'biology');
  await key.click();
  await expect(zoneStatus(page)).toHaveText('Blanks go in Front. Select the words to hide there.');
  await expect(front(page)).toHaveValue('Mitochondria make {{c1::ATP}}');
  await expect(extra(page)).toHaveValue('From cell biology');
});

test('J19 R18 (D155(2), CR-20B L2): Add card numbers a new blank from Front as it is; after c1 to c5 and a cleared Front, the next is c1', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  const key = makeBlank(page);
  await front(page).fill('w1 w2 w3 w4 w5 rest');
  for (const w of ['w1', 'w2', 'w3', 'w4', 'w5']) {
    await selectIn(front(page), w);
    await key.click();
  }
  await expect(front(page)).toHaveValue('{{c1::w1}} {{c2::w2}} {{c3::w3}} {{c4::w4}} {{c5::w5}} rest');
  await front(page).fill('');
  await front(page).fill('Ribosomes make proteins');
  await selectIn(front(page), 'proteins');
  await key.click();
  await expect(front(page)).toHaveValue('Ribosomes make {{c1::proteins}}');
  await expect(page.getByRole('button', { name: 'Save card' })).toBeVisible();
});

test('J19 R18 (D156(2), UI-CRIT-20B F1): Add card’s Front grows to fit up to about 6 lines, then scrolls; 1–2 lines stay 84px; back to 84px after a save', async ({ page }) => {
  await installClock(page, MONDAY_10AM);
  await page.goto('./#/');
  await createDeck(page, 'Biology', 'Green');
  const box = () => front(page).evaluate((el: HTMLTextAreaElement) => ({ h: Math.round(el.getBoundingClientRect().height), hidden: el.scrollHeight > el.clientHeight + 1 }));
  await front(page).fill('Mitochondria make ATP');
  expect(await box()).toEqual({ h: 84, hidden: false });
  // Three blanks: the markup takes the front to a third line, and every line shows.
  await front(page).fill('The {{c1::mitochondria}} turns {{c2::glucose}} and oxygen into {{c3::ATP}}.');
  const three = await box();
  expect(three.h).toBeGreaterThan(84);
  expect(three.hidden).toBe(false);
  // Far past six lines: it stops at about six (197px) and scrolls inside.
  await front(page).fill(Array.from({ length: 12 }, () => 'The mitochondria turns glucose into ATP.').join(' '));
  expect(await box()).toEqual({ h: 197, hidden: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.getByLabel('Back', { exact: true }).fill('Respiration');
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(zoneStatus(page)).toHaveText(`Saved. Biology has 1${NBSP}card.`);
  await expect(front(page)).toHaveValue('');
  expect(await box()).toEqual({ h: 84, hidden: false });
});

/** Presses Tab until `target` has focus (at most `max` times), as a keyboard user walks the form. */
async function tabTo(page: Page, target: Locator, max = 12) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

test.describe('on a laptop (a fine pointer)', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test('J19 R17 (D155(1), QA-20A D1): Make blank from the keyboard on Add card and in the edit sheet; numbering from the field; Bold’s line on a blank', async ({ page }) => {
    await installClock(page, MONDAY_10AM);
    await page.goto('./#/');
    await createDeck(page, 'Biology', 'Green');
    const key = makeBlank(page);
    // Select "ATP" with the keyboard, then Tab through Back, the boxes, Bold and List to Make blank.
    await front(page).fill('Mitochondria make ATP');
    await front(page).press('End');
    for (let i = 0; i < 3; i++) await front(page).press('Shift+ArrowLeft');
    await tabTo(page, key);
    await expect(key).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Enter');
    await expect(front(page)).toHaveValue('Mitochondria make {{c1::ATP}}');
    await expect(front(page)).toBeFocused();
    expect(await selection(front(page))).toEqual(['Mitochondria make {{c1::ATP}}', 24, 27]);
    await expect(page.locator('.format-bar .sr-only')).toHaveText('Blank made. Back is now Extra, and optional.');
    // Tab again (through Extra): the key arrives pressed, and Space removes the blank, its words selected.
    await tabTo(page, key);
    await expect(key).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Space');
    await expect(front(page)).toHaveValue('Mitochondria make ATP');
    await expect(front(page)).toBeFocused();
    expect(await selection(front(page))).toEqual(['Mitochondria make ATP', 18, 21]);
    await expect(zoneStatus(page)).toHaveText('');
    // Nothing selected in Front: the line that says what to do, and focus back on Front.
    await front(page).press('End');
    await tabTo(page, key);
    await page.keyboard.press('Enter');
    await expect(zoneStatus(page)).toHaveText('Select the words to hide, then tap Make blank.');
    await expect(front(page)).toBeFocused();

    // A card for the steps below (D155(2)'s numbering after a cleared Front has its own test, J19 R18 below).
    await front(page).fill('Ribosomes make proteins');
    await selectIn(front(page), 'proteins');
    await key.click();
    await expect(front(page)).toHaveValue('Ribosomes make {{c1::proteins}}');
    // UI-CRIT-20A: Bold with the caret inside a blank has its own line.
    await front(page).evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(el.value.indexOf('proteins') + 2, el.value.indexOf('proteins') + 2));
    await page.getByRole('button', { name: 'Bold', exact: true }).click();
    await expect(zoneStatus(page)).toHaveText("A blank can't be bold. Select words outside it.");
    await expect(front(page)).toHaveValue('Ribosomes make {{c1::proteins}}');
    await page.getByRole('button', { name: 'Save card' }).click();
    await expect(zoneStatus(page)).toHaveText(`Saved. Biology has 1${NBSP}card.`);

    // The deck page's edit sheet: the same by keyboard (Tab passes Extra), numbered above the stored c1.
    const deckId = await deckIdOf(page);
    await page.goto(`./#/deck/${deckId}`);
    await page.locator('.card-list li').filter({ hasText: 'proteins' }).getByRole('button').click();
    const sheet = page.getByRole('dialog', { name: 'Edit card' });
    const sheetKey = makeBlank(sheet);
    await front(sheet).focus();
    await front(sheet).press('Home');
    for (let i = 0; i < 'Ribosomes'.length; i++) await front(sheet).press('Shift+ArrowRight');
    await tabTo(page, sheetKey);
    await expect(sheetKey).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Enter');
    await expect(front(sheet)).toHaveValue('{{c2::Ribosomes}} make {{c1::proteins}}');
    await expect(front(sheet)).toBeFocused();
    await tabTo(page, sheetKey);
    await expect(sheetKey).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Space');
    await expect(front(sheet)).toHaveValue('Ribosomes make {{c1::proteins}}');
    await expect(front(sheet)).toBeFocused();
    // CR-20A F2: the key's line clears on the next Front edit, as on Add card.
    await front(sheet).press('Home');
    await sheetKey.click();
    const sheetStatus = sheet.locator('.sheet-save .status');
    await expect(sheetStatus).toHaveText('Select the words to hide, then tap Make blank.');
    await front(sheet).press('End');
    await front(sheet).pressSequentially('!');
    await expect(sheetStatus).toHaveText('');
    await sheet.getByRole('button', { name: 'Cancel' }).click();
  });

  test('J19 §0 (CR-19M): a digit right after the rating digit doesn’t land in the next typed card’s field', async ({ page }) => {
    await installClock(page, MONDAY_10AM);
    await page.goto('./#/');
    await createDeck(page, 'Spanish', 'Blue');
    await page.getByRole('checkbox', { name: 'Type the answer' }).check();
    for (const [f, b] of [
      ['yes', 'sí'],
      ['no', 'no'],
    ]) {
      await front(page).fill(f);
      await page.getByLabel('Back', { exact: true }).fill(b);
      await page.getByRole('button', { name: 'Save card' }).click();
      await expect(zoneStatus(page)).toContainText('Saved.');
    }
    const deckId = await deckIdOf(page);
    await page.goto(`./#/deck/${deckId}/review`);
    const field = page.getByLabel('Your answer');
    await expect(field).toBeFocused();
    await page.waitForTimeout(GUARD_WAIT_MS);
    await field.pressSequentially('si');
    await field.press('Enter');
    await expect(keys(page)).toBeVisible();
    await page.waitForTimeout(GUARD_WAIT_MS);
    // The clock stops: the next card's 400 ms can't run out before the second digit.
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 50);
    await page.waitForTimeout(100);
    await page.keyboard.press('3');
    await expect(keys(page)).toHaveCount(0);
    await expect(field).toBeFocused();
    await page.keyboard.press('4');
    await expect(field).toHaveValue('');
    expect(await countRecords(page, 'reviews')).toBe(1);
    // Past the guard, typing works as ever.
    await page.clock.runFor(500);
    await page.keyboard.press('4');
    await expect(field).toHaveValue('4');
    await page.clock.resume();
  });
});
