// J11, Nigi's onboarding (D105-D112, D122): a brand-new device sees the intro; Skip intro goes to the
// goal; the goal and subjects are picked; Enter completes the hold at once; Yes saves both in one write
// and lands on Today with the goal ring. The intro also runs with no clips at all (drawn fallback).
// D122: no auto-advance (Next settles a playing shot, then moves on), Skip on every step including the
// hold and the question, Back on Goal returns to shot 5 settled.
import { expect, test, type Page } from '@playwright/test';
import { MONDAY_10AM, addCards, createDeck, installClock, rate, readAllStores, showAnswer } from './helpers';

// A brand-new device: none of the other journeys' "already onboarded" state.
test.use({ storageState: { cookies: [], origins: [] } });

async function settings(page: Page) {
  const all = await readAllStores(page);
  return all.settings[0] as { dailyGoalXp: number | null; subjects: string[] };
}

test('J11: skip the intro, pick a goal and subjects, hold with Enter, Yes, Today with the goal', async ({ page }) => {
  await page.goto('./#/');
  const skip = page.getByRole('button', { name: 'Skip intro' });
  await expect(skip).toBeFocused(); // Skip intro is the first focus (D98, D122)
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeVisible();
  await skip.click();

  // Goal, step 1 of 2: 100 XP is picked to start.
  await expect(page.getByRole('heading', { name: 'Pick a daily goal' })).toBeVisible();
  await expect(page.getByText('Step 1 of 2')).toBeAttached();
  await expect(page.getByRole('radio', { name: /100 XP a day/ })).toBeChecked();
  await page.getByRole('radio', { name: /200 XP a day/ }).check();
  await expect(page.getByRole('status').filter({ hasText: 'Ooh, serious. I like it.' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Subjects, step 2 of 2.
  await expect(page.getByRole('heading', { name: 'What are you studying?' })).toBeVisible();
  await page.getByRole('button', { name: 'Biology' }).click();
  await expect(page.getByRole('button', { name: 'Biology' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Something else').fill('German');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('button', { name: 'German' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Something else').fill('german');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText('Already on your list.')).toBeVisible();
  // Keyboard only: Enter on Continue. Focus lands on the hold button by itself (QA-13 D1), and is
  // still there 600 ms on, never on the page.
  await page.getByRole('button', { name: 'Continue' }).press('Enter');

  // The hold: Enter completes at once; focus moves to Yes. Nothing saved yet.
  const hold = page.getByRole('button', { name: 'Hold here' });
  await expect(hold).toBeFocused();
  await page.waitForTimeout(600);
  expect(await hold.evaluate((el) => el === document.activeElement)).toBe(true);
  await page.keyboard.press('Enter');
  const yes = page.getByRole('button', { name: 'Yes' });
  await expect(yes).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Are you ready to remember everything you learn?' })).toBeVisible();
  expect((await settings(page)).dailyGoalXp).toBeNull();

  await yes.click();
  // The fill and cheer, then Today; focus on Today's heading.
  const heading = page.getByRole('heading', { name: 'Make your first deck', level: 1 });
  await expect(heading).toBeVisible({ timeout: 5000 });
  await expect(heading).toBeFocused();
  // R-E (D162): the goal ring is in the Goal + rank tile, which comes with the first deck (below); Nigi says the goal.
  // Nigi's line waits on the review history, so the ring's absence is checked once the line shows.
  await expect(page.locator('.nigi-line')).toHaveText('Nigi says: Goal set: 200 XP a day.'); // D115
  await expect(page.getByRole('img', { name: /^Daily goal/ })).toHaveCount(0);
  // D122: shot 1's greeting was the greeting; straight from onboarding Nigi doesn't wave again (its line stays).
  await expect(page.locator('.today-nigi')).toHaveCount(1);
  await expect(page.locator('.today-nigi.is-wave')).toHaveCount(0);
  const st = await settings(page);
  expect(st.dailyGoalXp).toBe(200);
  expect(st.subjects).toEqual(['Biology', 'German']);
  expect(await page.evaluate(() => localStorage.getItem('nigiri-onboarded'))).toBe('1');

  // New deck offers the subjects as name ideas; a tap fills the name.
  await page.getByRole('main').getByRole('link', { name: 'New deck' }).click();
  await page.getByRole('button', { name: 'German' }).click();
  await expect(page.getByLabel('Deck name')).toHaveValue('German');

  // Once per device: a reload doesn't show onboarding again.
  await page.goto('./#/');
  await expect(heading).toBeVisible();

  // With the first deck, the Goal + rank tile shows the goal ring (R-E, D162), still at 0 of 200 XP.
  await createDeck(page, 'German', 'Green');
  await page.goto('./#/');
  const goalRank = page.getByRole('region', { name: 'Rice Grain' });
  await expect(goalRank.getByRole('img', { name: 'Daily goal: 0 of 200 XP' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Daily goal/ })).toHaveCount(1);
});

test('J11: with no clips the drawn intro runs, Next settles a shot then moves on, and Skip on the goal saves nothing', async ({ page }) => {
  const clipRequests: string[] = [];
  // Every clip fails (404), as if public/nigi were missing.
  await page.route('**/nigi/shot-*.mp4', (route) => {
    clipRequests.push(route.request().url());
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto('./#/');
  const live = page.locator('[aria-live="polite"][aria-label="Nigi\'s intro"]');
  await expect(live).toHaveText('Nigi says: Have you ever felt like you forget everything?');
  await expect(page.locator('.ob-clip.is-on')).toHaveCount(0); // no video showing, the drawing does
  // The frame tap is pointer-only: no second "Next" for screen readers or Tab (D122).
  await expect(page.locator('.ob-next-line')).toHaveAttribute('aria-hidden', 'true');
  const bar = page.locator('.ob-storybar > span');
  const next = page.getByRole('button', { name: 'Next', exact: true });
  // Mid-shot, Next settles shot 1 at once (still shot 1); the next Next goes to shot 2.
  await next.click();
  await expect(bar.nth(0)).not.toHaveClass(/is-done/);
  await expect(live).toHaveText('Nigi says: Have you ever felt like you forget everything?');
  await next.click();
  await expect(bar.nth(0)).toHaveClass(/is-done/);
  await expect(live).toHaveText('Nigi says: You study all night for the test…');
  // Next mid-shot shows the rest of shot 2's lines together, never skipping one; focus stays on Next.
  await next.click();
  await expect(live).toHaveText("Nigi says: You study all night for the test… …and a week later, it's gone.");
  await expect(next).toBeFocused();
  // → on a settled shot moves on; on the next shot's first frame it settles that one.
  await page.keyboard.press('ArrowRight');
  await expect(bar.nth(1)).toHaveClass(/is-done/);
  await page.keyboard.press('ArrowRight');
  await expect(live).toHaveText("Nigi says: Wait. What if you didn't have to forget?");
  expect(clipRequests.length).toBeGreaterThan(0);
  // Escape is Skip intro: to the goal screen. Skip there goes to Today and saves nothing.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Pick a daily goal' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Make your first deck', level: 1 })).toBeVisible();
  await expect(page.locator('.nigi-line')).toHaveText("Nigi says: Hi, I'm Nigi."); // D115: no goal
  expect((await settings(page)).dailyGoalXp).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('nigiri-onboarded'))).toBe('1');
});

test('J11: reduced motion with ?clips=0: stills, both lines, Next through all five shots', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?clips=0#/');
  // Reduced motion: stills with both lines and a Next button; no video elements at all.
  await expect(page.locator('video')).toHaveCount(0);
  const nextBtn = page.getByRole('button', { name: 'Next', exact: true });
  for (let i = 0; i < 5; i++) await nextBtn.click();
  await expect(page.getByRole('heading', { name: 'Pick a daily goal' })).toBeVisible();
});

test('J11: the intro never moves on by itself, and once a shot settles nothing runs or loops (D122)', async ({ page }) => {
  await page.goto('./?clips=0#/');
  const live = page.locator('[aria-live="polite"][aria-label="Nigi\'s intro"]');
  await expect(live).toHaveText('Nigi says: Have you ever felt like you forget everything?');
  const next = page.getByRole('button', { name: 'Next', exact: true });
  const running = () =>
    page.evaluate(() => {
      const all = document.querySelector('.ob-root')?.getAnimations({ subtree: true }) ?? [];
      return { running: all.filter((a) => a.playState === 'running').length, infinite: all.filter((a) => a.effect?.getTiming().iterations === Infinity).length };
    });
  // Shot 1 lasts 4 s; well past it, it's still shot 1, settled, with Next there and nothing running.
  await page.waitForTimeout(6000);
  await expect(page.locator('.ob-storybar > span').nth(0)).not.toHaveClass(/is-done/);
  await expect(next).toBeVisible();
  expect(await running()).toEqual({ running: 0, infinite: 0 });
  // Shot 2 (the rain), settled at once: 1.5 s on, nothing running and no infinite rain.
  await next.click();
  await expect(live).toHaveText('Nigi says: You study all night for the test…');
  await next.click();
  await page.waitForTimeout(1500);
  expect(await running()).toEqual({ running: 0, infinite: 0 });
});

test('J11: Back on Goal returns to shot 5 settled with focus on Next; Next goes to Goal again', async ({ page }) => {
  await page.goto('./?clips=0#/');
  await page.getByRole('button', { name: 'Skip intro' }).click();
  await expect(page.getByRole('heading', { name: 'Pick a daily goal' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  const live = page.locator('[aria-live="polite"][aria-label="Nigi\'s intro"]');
  await expect(live).toHaveText("Nigi says: Short gaps at first. Longer ones once it sticks. Let's set you up.");
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await expect(next).toBeFocused();
  // Shot 5's four earlier segments are done: settled, no replay.
  await expect(page.locator('.ob-storybar > span.is-done')).toHaveCount(4);
  await next.click();
  await expect(page.getByRole('heading', { name: 'Pick a daily goal' })).toBeFocused();
});

/** From a new device's first screen to the hold finale: Skip the intro, Continue twice. */
async function toHold(page: Page) {
  await page.goto('./#/');
  await page.reload();
  await page.getByRole('button', { name: 'Skip intro' }).click();
  await expect(page.getByRole('heading', { name: 'Pick a daily goal' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'What are you studying?' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  const hold = page.getByRole('button', { name: 'Hold here' });
  await expect(hold).toBeVisible();
  await expect(hold).toBeFocused(); // QA-13 D1: focus moves there on arrival
  return hold;
}

test('J11: sliding off the hold button counts as letting go; twice offers "Tap to continue instead"', async ({ page }) => {
  const hold = await toHold(page);
  const question = page.getByRole('heading', { name: 'Are you ready to remember everything you learn?' });
  const tapInstead = page.getByRole('button', { name: 'Tap to continue instead' });
  const ringOffset = () => page.locator('.ob-ring-fill').evaluate((c) => Number.parseFloat((c as SVGCircleElement).style.strokeDashoffset || '0'));
  const ring = 2 * Math.PI * 84;
  await expect(tapInstead).toBeHidden();
  for (let i = 0; i < 2; i++) {
    const box = (await hold.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.waitForTimeout(300);
    // Slide 150 px off while still pressed, and keep holding past the 1.5 s the ring needs.
    await page.mouse.move(cx + 150, cy, { steps: 6 });
    await page.waitForTimeout(2000);
    await expect(question).toHaveCount(0);
    await expect(page.getByText('Keep holding until the ring fills.')).toBeVisible();
    expect(await ringOffset()).toBeCloseTo(ring, 0); // drained
    await page.mouse.up();
  }
  await expect(tapInstead).toBeVisible();
  // A real hold, kept on the button, still completes.
  const box = (await hold.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(question).toBeVisible({ timeout: 4000 });
  await page.mouse.up();
});

test('J11: Skip on the hold and on the question saves nothing, marks onboarding done and lands on Today', async ({ page }) => {
  await toHold(page);
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  const heading = page.getByRole('heading', { name: 'Make your first deck', level: 1 });
  await expect(heading).toBeVisible();
  expect((await settings(page)).dailyGoalXp).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('nigiri-onboarded'))).toBe('1');
  await page.reload();
  await expect(heading).toBeVisible();

  // And from the question card, as a new device again.
  await page.evaluate(() => localStorage.clear());
  await toHold(page);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Yes' })).toBeFocused();
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(heading).toBeVisible();
  const st = await settings(page);
  expect(st.dailyGoalXp).toBeNull();
  expect(st.subjects).toEqual([]);
  await page.reload();
  await expect(heading).toBeVisible();
});

test('J11: a Yes that fails to save says so, and Back and Skip work again (CR-13 m5)', async ({ page }) => {
  // Storage refuses writes once switched on (installed before the app loads, as in J12).
  await page.addInitScript(() => {
    const w = window as unknown as { __refuseWrites?: boolean };
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...args: Parameters<IDBDatabase['transaction']>) {
      if (w.__refuseWrites && args[1] === 'readwrite') throw new DOMException('Writes refused for the test', 'UnknownError');
      return real.apply(this, args);
    } as IDBDatabase['transaction'];
  });
  await toHold(page);
  await page.keyboard.press('Enter');
  const yes = page.getByRole('button', { name: 'Yes' });
  await expect(yes).toBeFocused();
  await page.evaluate(() => {
    (window as unknown as { __refuseWrites?: boolean }).__refuseWrites = true;
  });
  await yes.click();
  await expect(page.getByText('Not saved. Try Yes again.')).toBeVisible();
  await expect(yes).toBeFocused();
  // The top bar was inert only while saving: it's back, and Skip leaves with nothing saved.
  await expect(page.locator('.ob-top[inert]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Make your first deck', level: 1 })).toBeVisible();
  expect((await settings(page)).dailyGoalXp).toBeNull();
});

test('J11: while the page fills after Yes, nothing behind the fill is reachable (inert)', async ({ page }) => {
  await toHold(page);
  await page.keyboard.press('Enter');
  const yes = page.getByRole('button', { name: 'Yes' });
  await expect(yes).toBeFocused();
  await yes.click();
  // The fill is up for 1.3 s: the onboarding (Back included) is inert, and Tab reaches nothing in it.
  await expect(page.locator('.ob-fill')).toBeVisible();
  await expect(page.locator('.ob[inert]')).toHaveCount(1);
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.ob'))).toBe(false);
  }
  await expect(page.getByRole('heading', { name: 'Make your first deck', level: 1 })).toBeFocused({ timeout: 5000 });
});

// D105 item 4: Nigi on Add card's very first card (once per device) and on Done, with the Daily goal row.
async function pickGoal(page: Page, label: string) {
  await page.goto('./#/settings');
  // click, not check(): the row shows as checked once the save's live read comes back, a moment later.
  const radio = page.getByRole('radio', { name: new RegExp(`^${label}`) });
  await radio.click();
  await expect(radio).toBeChecked();
  await expect.poll(async () => (await settings(page)).dailyGoalXp).toBe(Number.parseInt(label, 10));
  await page.goto('./#/');
}

test.describe('J11: Nigi on Add card and Done', () => {
  test.use({ storageState: 'e2e/onboarded.state.json' });

  test('the first card ever gets the line once; a session under the goal shows the row, no celebration', async ({ page }) => {
    await installClock(page, MONDAY_10AM);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./#/');
    await pickGoal(page, '200 XP a day');
    await createDeck(page, 'Biology', 'Green');
    const front = page.getByLabel('Front');
    await addCards(page, 'Biology', [['Osmosis', 'Water through a membrane']]);
    // Beside "Added this time", under the form; focus stays on Front (D18), the form is unchanged.
    const added = page.getByRole('region', { name: 'Added this time' });
    await expect(added.getByText("Your first card. The hard part's done.")).toBeVisible();
    await expect(front).toBeFocused();
    await expect(page.locator('form').getByText("Your first card. The hard part's done.")).toHaveCount(0);
    await addCards(page, 'Biology', [['Glycolysis', 'In the cytoplasm']], 1);
    await expect(added.getByText("Your first card. The hard part's done.")).toHaveCount(1);
    // A later visit never shows it again.
    await page.goto('./#/');
    await page.goto('./#/add');
    await page.getByRole('radio', { name: 'Biology' }).check();
    await addCards(page, 'Biology', [['Cristae', 'Folds of the inner membrane']], 2);
    await expect(page.getByText("Your first card. The hard part's done.")).toHaveCount(0);

    // 3 cards written = 45 XP; 3 reviewed + the bonus = 50 more: 95 of 200, so no celebration line.
    await page.goto('./#/');
    await page.getByRole('main').getByRole('link', { name: 'Review 3 cards' }).click();
    for (let i = 0; i < 3; i++) {
      await showAnswer(page);
      await expect(page.locator('.nigi-moment')).toHaveCount(0); // never on Review or the card
      await rate(page, 'Good');
    }
    await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
    await expect(page.locator('.done-goal-row')).toHaveText('Daily goal95 of 200 XP');
    await expect(page.getByText('Daily goal done.')).toHaveCount(0);
    await expect(page.locator('.nigi-moment.is-done')).toContainText('Nigi says:');
    // The ledger's numbers are unchanged by the goal.
    await expect(page.locator('.done-xp .sr-only')).toHaveText('+50 XP');
  });

  test('a session that crosses the goal says "Daily goal done." once', async ({ page }) => {
    await installClock(page, MONDAY_10AM);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./#/');
    await pickGoal(page, '50 XP a day');
    await createDeck(page, 'Biology', 'Green');
    await addCards(page, 'Biology', [
      ['Osmosis', 'Water through a membrane'],
      ['Glycolysis', 'In the cytoplasm'],
    ]);
    await page.goto('./#/');
    await expect(page.getByRole('img', { name: 'Daily goal: 30 of 50 XP' })).toBeVisible();
    await page.getByRole('main').getByRole('link', { name: 'Review 2 cards' }).click();
    for (let i = 0; i < 2; i++) {
      await showAnswer(page);
      await rate(page, 'Good');
    }
    // 30 + 20 reviewed + 20 bonus = 70: the row, the one celebration line, and Nigi's other line.
    await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
    await expect(page.locator('.done-goal-row')).toHaveText('Daily goal70 of 50 XP'); // D116: same wording
    await expect(page.getByText('Daily goal done.')).toHaveCount(1);
    await expect(page.locator('.nigi-moment.is-done')).toHaveText('Nigi says: See you tomorrow.');
    await expect(page.locator('.done-xp .sr-only')).toHaveText('+40 XP');
  });
});
