// J11, Nigi's onboarding (D166-D168, D175-D179; mockups/r-g-plan.md): a brand-new device sees one full-screen story
// that plays by itself and ends on "Are you ready to remember everything you learn?" and "I want to learn". The press
// saves nothing: Nigi travels into the questions, Goal then Subjects (D177). Start learning saves the goal and the
// subjects in one write, then the flag; the page fills with Cobalt and lands on Today with its heading focused. Skip
// intro (the first focus) and Esc go to Goal saving nothing; a step's Skip goes to Today with only the flag. Pause
// holds everything; reduced motion shows stills; each shot plays the set for the window; a clip that can't load
// leaves only that shot drawn. Light music (D179) starts on the first tap or click, never on bare keys, and a
// missing file or ?music=0 means no Music control; Android ticks (navigator.vibrate) only at the plan's moments.
import { expect, test, type Page } from '@playwright/test';
import { MONDAY_10AM, addCards, createDeck, installClock, rate, readAllStores, showAnswer } from './helpers';

// A brand-new device: none of the other journeys' "already onboarded" state.
test.use({ storageState: { cookies: [], origins: [] } });

async function settings(page: Page) {
  const all = await readAllStores(page);
  return all.settings[0] as { dailyGoalXp: number | null; subjects: string[] };
}
const todayHeading = (page: Page) => page.getByRole('heading', { name: 'Make your first deck', level: 1 });
const onboarded = (page: Page) => page.evaluate(() => localStorage.getItem('nigiri-onboarded'));
const question = (page: Page) => page.getByRole('heading', { name: 'Are you ready to remember everything you learn?', level: 1 });
const goalHeading = (page: Page) => page.getByRole('heading', { name: 'Pick a daily goal', level: 1 });
const subjectsHeading = (page: Page) => page.getByRole('heading', { name: 'What are you studying?', level: 1 });
const musicState = (page: Page) => page.locator('.ob-root').getAttribute('data-music');

/** Storage refuses writes once switched on (installed before the app loads, as in J12). */
async function refuseWritesWhenAsked(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __refuseWrites?: boolean };
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...args: Parameters<IDBDatabase['transaction']>) {
      if (w.__refuseWrites && args[1] === 'readwrite') throw new DOMException('Writes refused for the test', 'UnknownError');
      return real.apply(this, args);
    } as IDBDatabase['transaction'];
  });
}

test('J11: the story plays through to "I want to learn"; Goal, Subjects, Start learning save one write and land on Today', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./?clips=0#/');
  const skip = page.getByRole('button', { name: 'Skip intro' });
  await expect(skip).toBeFocused(); // D98, D168: the first focus
  const status = page.locator('.ob-story [role="status"]');
  await expect(status).toHaveText('Nigi says: Have you ever felt like you forget everything?');
  const before = await readAllStores(page);
  // Nothing to press along the way: no Next, OK or Back, and no stepper.
  for (const name of ['Next', 'OK', 'Back', 'Continue', 'Yes']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  const lines = [
    'You study all night for the test…',
    "…and a week later, it's gone.",
    "Wait. What if you didn't have to forget?",
    "It's called spaced repetition.",
    "Each card comes back right before you'd forget it.",
    'Short gaps at first. Longer ones once it sticks.',
  ];
  for (const line of lines) {
    await expect(status).toHaveText(line, { timeout: 12_000 });
    await expect(skip).toBeVisible();
  }
  await expect(question(page)).toBeVisible({ timeout: 10_000 });
  const learn = page.getByRole('button', { name: 'I want to learn' });
  await expect(learn).toBeFocused();
  await expect(skip).toHaveCount(0);

  // The press, held on its first frame: one Nigi, the anchor's, exactly where the story drew its Nigi (no jump). The
  // two drawings' boxes on screen (a <use> measures as what it draws).
  const press = await page.evaluate(async () => {
    const drawn = document.querySelector('.ob-layer.is-cur use[href="#ng-a-calm"]')!.getBoundingClientRect();
    (document.querySelector('.ob-learn') as HTMLButtonElement).click();
    await new Promise((r) => requestAnimationFrame(r));
    const box = document.querySelector('.ob-anchor .ob-nigi') as HTMLElement;
    const move = box.getAnimations()[0];
    move.pause();
    move.currentTime = 0;
    const r = box.querySelector('use')!.getBoundingClientRect();
    move.play();
    return {
      dx: Math.abs(r.left - drawn.left),
      dy: Math.abs(r.top - drawn.top),
      dw: Math.abs(r.width - drawn.width),
      handoffNigi: document.querySelectorAll('.ob-layer.is-handoff use[href^="#ng-a-"]').length,
      handoff: document.querySelectorAll('.ob-layer.is-handoff').length,
    };
  });
  expect(press.handoff).toBe(1);
  expect(press.handoffNigi).toBe(0);
  expect(Math.max(press.dx, press.dy, press.dw)).toBeLessThanOrEqual(2);

  // Goal, step 1 of 2, focused at the press; nothing saved, no flag (D177).
  await expect(goalHeading(page)).toBeFocused();
  await expect(page.locator('.ob-story')).toHaveCount(0, { timeout: 2000 });
  expect(await onboarded(page)).toBeNull();
  expect(await readAllStores(page)).toEqual(before);
  await expect(page.getByText('Step 1 of 2')).toBeAttached();
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0); // Goal has no Back
  await expect(page.getByRole('radio', { name: /^100 XP a day/ })).toBeChecked();
  await page.getByRole('radio', { name: /^200 XP a day/ }).check();
  await expect(page.getByRole('status').filter({ hasText: 'Ooh, serious. I like it.' })).toBeVisible();
  // Esc on a step does nothing (it would throw away picks).
  await page.keyboard.press('Escape');
  await expect(goalHeading(page)).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Subjects, step 2 of 2.
  await expect(subjectsHeading(page)).toBeFocused();
  await expect(page.getByText('Step 2 of 2')).toBeAttached();
  await page.getByRole('button', { name: 'Biology' }).click();
  await expect(page.getByRole('button', { name: 'Biology' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Something else').fill('German');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('button', { name: 'German' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Something else').fill('german');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText('Already on your list.')).toBeVisible();
  // Back keeps the picks and the typed subject; so does coming forward again.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(goalHeading(page)).toBeFocused();
  await expect(page.getByRole('radio', { name: /^200 XP a day/ })).toBeChecked();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('button', { name: 'Biology' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'German' })).toHaveAttribute('aria-pressed', 'true');
  expect(await readAllStores(page)).toEqual(before);

  // Start learning: one write, then the flag; the fill and cheer, nothing behind it reachable, then Today.
  await page.getByRole('button', { name: 'Start learning' }).click();
  await expect(page.locator('.ob-fill')).toBeVisible();
  await expect(page.locator('.ob[inert]')).toHaveCount(1);
  await expect(todayHeading(page)).toBeFocused({ timeout: 5000 });
  await expect(page.locator('.ob-root, .ob-finale')).toHaveCount(0);
  expect(await onboarded(page)).toBe('1');
  const after = await readAllStores(page);
  // Only the settings record changed, and in it only the goal and the subjects.
  expect({ ...after, settings: [] }).toEqual({ ...before, settings: [] });
  expect(after.settings).toEqual([{ ...(before.settings[0] as object), dailyGoalXp: 200, subjects: ['Biology', 'German'] }]);
  // D115: Nigi confirms the goal; no second wave straight from onboarding (D122).
  await expect(page.locator('.nigi-line')).toHaveText('Nigi says: Goal set: 200 XP a day.');
  await expect(page.locator('.today-nigi.is-wave')).toHaveCount(0);
  // New deck offers the subjects as name ideas.
  await page.getByRole('main').getByRole('link', { name: 'New deck' }).click();
  await page.getByRole('button', { name: 'German' }).click();
  await expect(page.getByLabel('Deck name')).toHaveValue('German');
  // Once per device: a reload goes straight to Today.
  await page.goto('./#/');
  await expect(todayHeading(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip intro' })).toHaveCount(0);
});

test('J11: Skip intro (the first focus) and Esc go to Goal saving nothing; a step\'s Skip goes to Today with only the flag', async ({ page }) => {
  await page.goto('./#/');
  const skip = page.getByRole('button', { name: 'Skip intro' });
  await expect(skip).toBeFocused();
  const before = await readAllStores(page);
  await page.keyboard.press('Enter');
  await expect(goalHeading(page)).toBeFocused();
  expect(await onboarded(page)).toBeNull();
  expect(await readAllStores(page)).toEqual(before);
  // Goal's Skip: Today, the flag and nothing else.
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(todayHeading(page)).toBeFocused({ timeout: 5000 });
  await expect(page.locator('.ob-root')).toHaveCount(0);
  expect(await onboarded(page)).toBe('1');
  expect(await readAllStores(page)).toEqual(before);
  await expect(page.locator('.nigi-line')).toHaveText("Nigi says: Hi, I'm Nigi."); // D115: no goal

  // A new device again: Esc mid-story, with focus anywhere, goes to Goal; Subjects' Skip saves no picks.
  await page.evaluate(() => localStorage.clear());
  await page.goto('./?clips=0&t=9#/');
  await expect(page.locator('.ob-story')).toBeVisible();
  await page.locator('.ob-story [role="status"]').filter({ hasText: /\S/ }).waitFor();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Escape');
  await expect(goalHeading(page)).toBeFocused();
  expect(await onboarded(page)).toBeNull();
  await page.getByRole('radio', { name: /^300 XP a day/ }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Physics' }).click();
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(todayHeading(page)).toBeFocused({ timeout: 5000 });
  expect(await onboarded(page)).toBe('1');
  expect(await readAllStores(page)).toEqual(before);
});

test('J11: a Start learning that fails to save says so, writes nothing, and Back and Skip work again (CR-13 m5)', async ({ page }) => {
  await refuseWritesWhenAsked(page);
  await page.goto('./?ob=subjects&music=0#/');
  await expect(subjectsHeading(page)).toBeFocused();
  const before = await readAllStores(page);
  await page.getByRole('button', { name: 'Chemistry' }).click();
  await page.evaluate(() => {
    (window as unknown as { __refuseWrites?: boolean }).__refuseWrites = true;
  });
  const start = page.getByRole('button', { name: 'Start learning' });
  await start.click();
  await expect(page.getByRole('alert')).toHaveText('Not saved. Try again.');
  await expect(start).toBeEnabled();
  await expect(start).toBeFocused();
  await expect(page.locator('.ob-fill')).toHaveCount(0);
  // The top bar was inert only while saving: it's back. Nothing was written and there's no flag.
  await expect(page.locator('.ob-top[inert]')).toHaveCount(0);
  expect(await onboarded(page)).toBeNull();
  expect(await readAllStores(page)).toEqual(before);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(goalHeading(page)).toBeFocused();
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(todayHeading(page)).toBeVisible({ timeout: 5000 });
  expect((await settings(page)).dailyGoalXp).toBeNull();
  expect(await onboarded(page)).toBe('1');
});

test('J11: while the page fills after Start learning, nothing behind it is reachable (inert)', async ({ page }) => {
  await page.goto('./?ob=goal&music=0#/');
  await expect(goalHeading(page)).toBeFocused();
  await page.getByRole('button', { name: 'Continue' }).click();
  const start = page.getByRole('button', { name: 'Start learning' });
  await start.click();
  await expect(page.locator('.ob-fill')).toBeVisible();
  await expect(page.locator('.ob[inert]')).toHaveCount(1);
  // A focusable probe put behind the fill can't be reached by Tab or focus(): without `inert` it would be.
  await page.evaluate(() => {
    const probe = document.createElement('button');
    probe.id = 'inert-probe';
    probe.textContent = 'Probe';
    document.querySelector('.ob-comp')!.append(probe);
  });
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.ob'))).toBe(false);
  }
  expect(
    await page.evaluate(() => {
      const probe = document.getElementById('inert-probe') as HTMLButtonElement;
      probe.focus();
      return document.activeElement === probe;
    }),
  ).toBe(false);
  await expect(todayHeading(page)).toBeFocused({ timeout: 5000 });
  // Start learning with nothing picked saves the goal and no subjects.
  expect(await settings(page)).toMatchObject({ dailyGoalXp: 100, subjects: [] });
});

test('J11: Pause holds the caption, the drawing and the bar; Play carries on from the same point', async ({ page }) => {
  await page.goto('./?clips=0&music=0#/');
  const status = page.locator('.ob-story [role="status"]');
  await expect(status).toHaveText('Nigi says: Have you ever felt like you forget everything?');
  // Second in Tab order, after Skip intro.
  await page.keyboard.press('Tab');
  const pause = page.getByRole('button', { name: 'Pause', exact: true });
  await expect(pause).toBeFocused();
  await pause.press('Enter');
  const play = page.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeFocused();
  const frozen = () =>
    page.evaluate(() => ({
      bar: (document.querySelector('.ob-bar i') as HTMLElement | null)?.style.transform,
      running: document.querySelector('.ob-story')!.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
    }));
  const held = await frozen();
  expect(held.running).toBe(0);
  // Well past shot 1's end (5.0 s): still shot 1's line, the bar where it was, nothing running.
  await page.waitForTimeout(6000);
  await expect(status).toHaveText('Nigi says: Have you ever felt like you forget everything?');
  expect(await frozen()).toEqual(held);
  await play.press('Enter');
  await expect(pause).toBeVisible();
  await expect(status).toHaveText('You study all night for the test…', { timeout: 8000 });

  // Space pauses when focus isn't on a control; a hidden tab pauses too and carries on when it's back.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Space');
  await expect(play).toBeVisible();
  await page.keyboard.press('Space');
  await expect(pause).toBeVisible();
  const setHidden = (hidden: boolean) =>
    page.evaluate((h) => {
      Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await setHidden(true);
  await expect.poll(async () => (await frozen()).running).toBe(0);
  await expect(pause).toBeVisible(); // the student didn't pause it
  await setHidden(false);
  await expect.poll(async () => (await frozen()).running).toBeGreaterThan(0);
});

test('J11: reduced motion shows stills with all their lines, no video, and still reaches the questions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/');
  const status = page.locator('.ob-story [role="status"]');
  await expect(status).toHaveText('Nigi says: Have you ever felt like you forget everything?');
  await expect(page.locator('video')).toHaveCount(0);
  // Shot 1's still is Nigi looking up at the empty space (D178): no cards.
  await expect(page.locator('.ob-layer.is-cur use[href="#ng-a-lookup"]')).toHaveCount(1);
  await expect(page.locator('.ob-layer.is-cur use[href="#ng-card-plain"]')).toHaveCount(0);
  // 4.8 s on, shot 2's still with both its lines at once.
  await expect(status).toHaveText("You study all night for the test… …and a week later, it's gone.", { timeout: 8000 });
  await expect(page.locator('video')).toHaveCount(0);
  // Near the end (?t=25), the last still, then the question and the button together.
  await page.goto('./?t=25#/');
  await expect(status).toHaveText('Short gaps at first. Longer ones once it sticks.');
  await expect(question(page)).toBeVisible({ timeout: 8000 });
  const learn = page.getByRole('button', { name: 'I want to learn' });
  await expect(learn).toBeFocused();
  await expect(page.locator('video')).toHaveCount(0);
  // No travel: the story crossfades into Goal.
  await learn.click();
  await expect(goalHeading(page)).toBeFocused();
  await expect(page.locator('.ob-layer.is-handoff')).toHaveCount(0);
});

test('J11: each shot plays the set for the window: tall on a phone, wide at 1440x900, or as ?set= says', async ({ page }) => {
  await page.goto('./#/');
  await expect(page.locator('video').first()).toHaveAttribute('src', /\/nigi\/tall\/shot-1\.mp4$/);
  await page.goto('./?set=wide#/');
  await expect(page.locator('video').first()).toHaveAttribute('src', /\/nigi\/wide\/shot-1\.mp4$/);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('./#/');
  await expect(page.locator('video').first()).toHaveAttribute('src', /\/nigi\/wide\/shot-1\.mp4$/);
  // Shot 2 preloads as shot 1 starts.
  await expect(page.locator('video[src$="/nigi/wide/shot-2.mp4"]')).toHaveCount(1);
  await page.goto('./?set=tall#/');
  await expect(page.locator('video').first()).toHaveAttribute('src', /\/nigi\/tall\/shot-1\.mp4$/);
});

test('J11: a clip that fails leaves only its own shot drawn; the story still reaches the end', async ({ page }) => {
  test.setTimeout(60_000);
  const failed: string[] = [];
  await page.route('**/nigi/tall/shot-4.mp4', (route) => {
    failed.push(route.request().url());
    return route.abort();
  });
  // From just before shot 4 (tall: 17.5 s).
  await page.goto('./?t=15#/');
  const status = page.locator('.ob-story [role="status"]');
  await expect(status).toHaveText("It's called spaced repetition.", { timeout: 10_000 });
  expect(failed.length).toBeGreaterThan(0);
  // Shot 4 is drawn and running (not a held poster), with no clip showing, and the same captions.
  await expect(page.locator('.ob-layer.is-cur:not(.is-held)')).toHaveCount(1);
  await expect(page.locator('.ob-clipbox.is-on')).toHaveCount(0);
  await expect(status).toHaveText("Each card comes back right before you'd forget it.", { timeout: 8000 });
  // Shot 5's clip, preloaded meanwhile, plays.
  await expect(status).toHaveText('Short gaps at first. Longer ones once it sticks.', { timeout: 10_000 });
  await expect(page.locator('.ob-clipbox.is-on video[src$="/nigi/tall/shot-5.mp4"]')).toHaveCount(1);
  await expect(question(page)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'I want to learn' })).toBeFocused();
});

test('J11: a clip the browser stops, or refuses to resume, gives way to the drawing and the story goes on', async ({ page }) => {
  test.setTimeout(60_000);
  const status = page.locator('.ob-story [role="status"]');
  const playingClip = async () => {
    await expect(page.locator('.ob-clipbox.is-on video[src$="/nigi/tall/shot-1.mp4"]')).toHaveCount(1, { timeout: 10_000 });
    await expect
      .poll(() => page.evaluate(() => (document.querySelector('.ob-clipbox.is-on video') as HTMLVideoElement).currentTime))
      .toBeGreaterThan(0.3);
  };
  const refusePlay = () =>
    page.evaluate(() => {
      HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('Refused', 'NotAllowedError'));
    });
  const drawn = async () => {
    await expect(page.locator('.ob-clipbox.is-on')).toHaveCount(0, { timeout: 3000 });
    await expect(page.locator('.ob-layer.is-cur:not(.is-held)')).toHaveCount(1);
    await expect(status).toHaveText('You study all night for the test…', { timeout: 10_000 });
  };

  // The browser pauses the clip by itself (no `waiting`) and won't play it again.
  await page.goto('./?set=tall&music=0#/');
  await playingClip();
  await refusePlay();
  await page.evaluate(() => (document.querySelector('.ob-clipbox.is-on video') as HTMLVideoElement).pause());
  await drawn();

  // The student pauses, and the browser refuses the resume (a new address, so the page really loads again).
  await page.goto('./?set=tall&music=0&again=1#/');
  await playingClip();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await refusePlay();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await drawn();
});

test('J11: a clip still loading on a slow network never takes over late: the drawing goes on and the clock never holds', async ({ page }) => {
  // Slow data for shot 1's clip (D173): it shows its first or seek frame and play() was called, but it has no data
  // to go on (readyState 2) and its play never settles, until __release() lets the data arrive. Before the fix, a
  // shown frame was enough to join: the clip took over and the story waited for it.
  await page.addInitScript(() => {
    const w = window as Window & { __stall?: boolean; __release?: () => void; __bar?: { at: number; bar: string; on: boolean }[] };
    w.__stall = true;
    const slow = (el: HTMLMediaElement) => el.dataset.clip === 'tall:0' && !!w.__stall;
    const proto = HTMLMediaElement.prototype;
    const readyState = Object.getOwnPropertyDescriptor(proto, 'readyState')!.get!;
    const paused = Object.getOwnPropertyDescriptor(proto, 'paused')!.get!;
    const { play, pause } = proto;
    const wanted = new WeakMap<HTMLMediaElement, boolean>();
    Object.defineProperty(proto, 'readyState', { configurable: true, get(this: HTMLMediaElement) { return slow(this) ? Math.min(readyState.call(this), 2) : readyState.call(this); } });
    Object.defineProperty(proto, 'paused', { configurable: true, get(this: HTMLMediaElement) { return slow(this) ? !wanted.get(this) : paused.call(this); } });
    proto.play = function (this: HTMLMediaElement) {
      if (!slow(this)) return play.call(this);
      wanted.set(this, true);
      return new Promise<void>(() => {});
    };
    proto.pause = function (this: HTMLMediaElement) {
      wanted.set(this, false);
      pause.call(this);
    };
    // The data arrives: a clip the page still wants playing plays on.
    w.__release = () => {
      w.__stall = false;
      document.querySelectorAll<HTMLVideoElement>('video[data-clip="tall:0"]').forEach((v) => {
        if (wanted.get(v)) play.call(v).catch(() => {});
      });
    };
    // Every frame: the progress bar (the story clock) and whether shot 1's clip is on screen.
    w.__bar = [];
    const tick = () => {
      const bar = document.querySelector<HTMLElement>('.ob-bar i')?.style.transform ?? '';
      const on = !!document.querySelector('.ob-clipbox.is-on video[data-clip="tall:0"]');
      w.__bar!.push({ at: performance.now(), bar, on });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  // From 0.3 s into shot 1, so its clip is asked to play from a seek.
  await page.goto('./?set=tall&t=0.3&music=0#/');
  const status = page.locator('.ob-story [role="status"]');
  await expect(status).toHaveText('Nigi says: Have you ever felt like you forget everything?');
  // The data arrives after shot 1's join window (its first second), then the shot plays on to 3.3 s or so.
  await page.waitForTimeout(1500);
  await page.evaluate(() => (window as Window & { __release?: () => void }).__release!());
  await page.waitForTimeout(1500);
  const frames = await page.evaluate(() => (window as Window & { __bar?: { at: number; bar: string; on: boolean }[] }).__bar!.filter((f) => f.bar));
  // Shot 1 stayed drawn the whole time: its clip never came on.
  expect(frames.filter((f) => f.on)).toHaveLength(0);
  await expect(page.locator('.ob-layer.is-cur:not(.is-held)')).toHaveCount(1);
  // The clock never held: the bar moved on every stretch longer than a few frames.
  let held = 0;
  for (let i = 1, since = frames[0].at; i < frames.length; i++) {
    if (frames[i].bar !== frames[i - 1].bar) since = frames[i].at;
    held = Math.max(held, frames[i].at - since);
  }
  expect(held).toBeLessThan(250);
  await expect(status).toHaveText('You study all night for the test…', { timeout: 8000 });
});

// ---------- Music (D179) ----------

/**
 * A stand-in for Web Audio that starts suspended, as a browser does before a gesture, and records what the page asks
 * of it: resumes, suspends, closes, sources started, the context's state, every value set and every gain ramp
 * ([value, seconds]). With `refuse` on, resume() leaves it suspended, as a browser does for a click it didn't count as
 * a gesture.
 */
async function fakeAudio(page: Page) {
  await page.addInitScript(() => {
    const log = { created: 0, resumes: 0, suspends: 0, closes: 0, starts: 0, refuse: false, state: 'none', sets: [] as number[], ramps: [] as [number, number][] };
    (window as unknown as { __audio: typeof log }).__audio = log;
    class FakeParam {
      value = 0;
      cancelScheduledValues() {}
      cancelAndHoldAtTime() {}
      setValueAtTime(v: number) {
        log.sets.push(v);
        this.value = v;
      }
      linearRampToValueAtTime(v: number, t: number) {
        log.ramps.push([Math.round(v * 1000) / 1000, Math.round(t * 1000) / 1000]);
        this.value = v;
      }
    }
    class FakeContext {
      state = 'suspended';
      currentTime = 0;
      destination = {};
      constructor() {
        log.created++;
        log.state = this.state;
      }
      createGain() {
        return { gain: new FakeParam(), connect() {} };
      }
      createBufferSource() {
        return { buffer: null, onended: null, connect() {}, start: () => void log.starts++, stop() {} };
      }
      decodeAudioData() {
        return Promise.resolve({ duration: 60 });
      }
      resume() {
        log.resumes++;
        if (!log.refuse) this.state = 'running';
        log.state = this.state;
        return Promise.resolve();
      }
      suspend() {
        log.suspends++;
        this.state = 'suspended';
        log.state = this.state;
        return Promise.resolve();
      }
      close() {
        log.closes++;
        this.state = 'closed';
        log.state = this.state;
        return Promise.resolve();
      }
    }
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeContext;
  });
}
interface AudioLog {
  created: number;
  resumes: number;
  suspends: number;
  closes: number;
  starts: number;
  refuse: boolean;
  state: string;
  sets: number[];
  ramps: [number, number][];
}
const audioLog = (page: Page) => page.evaluate(() => (window as unknown as { __audio: AudioLog }).__audio);
const refuseResume = (page: Page, refuse: boolean) =>
  page.evaluate((r) => {
    (window as unknown as { __audio: AudioLog }).__audio.refuse = r;
  }, refuse);

test('J11: the music never starts on bare keys, starts on the first tap, follows Pause, Music and a hidden tab, and fades on Skip', async ({ page }) => {
  await fakeAudio(page);
  const fetches: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/nigi/music.m4a')) fetches.push(r.url());
  });
  await page.goto('./?clips=0#/');
  await expect.poll(() => musicState(page)).toBe('ready');
  const music = page.getByRole('button', { name: 'Music' });
  await expect(music).toHaveAttribute('aria-pressed', 'false'); // not pressed before the first gesture
  expect(fetches).toHaveLength(1);
  // Bare keys: Tab around, Space (the story's own Pause) twice. Nothing starts.
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  expect(await musicState(page)).toBe('ready');
  expect((await audioLog(page)).resumes).toBe(0);
  expect((await audioLog(page)).starts).toBe(0);
  // A tap anywhere on the story: it starts, fading in over 2 s to the constant level (-17.5 LUFS to about -24: 0.473).
  await page.mouse.click(195, 600);
  await expect.poll(() => musicState(page)).toBe('playing');
  let log = await audioLog(page);
  expect(log.resumes).toBeGreaterThanOrEqual(1);
  expect(log.starts).toBe(1);
  expect(log.ramps.at(-1)).toEqual([0.473, 2]);
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  // Pause: 200 ms out, then suspended. Play: 400 ms in.
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect.poll(() => musicState(page)).toBe('paused');
  expect((await audioLog(page)).ramps.at(-1)).toEqual([0, 0.2]);
  await expect.poll(async () => (await audioLog(page)).suspends).toBeGreaterThanOrEqual(1);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => musicState(page)).toBe('playing');
  expect((await audioLog(page)).ramps.at(-1)).toEqual([0.473, 0.4]);
  // A hidden tab suspends it; back, it comes in over 400 ms.
  const setHidden = (hidden: boolean) =>
    page.evaluate((h) => {
      Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  const setsBefore = (await audioLog(page)).sets.length;
  await setHidden(true);
  await expect.poll(() => musicState(page)).toBe('paused');
  // CR L1: silent first (the gain set to 0), then suspended, so coming back starts from silence.
  log = await audioLog(page);
  expect(log.sets.slice(setsBefore)).toEqual([0]);
  expect(log.state).toBe('suspended');
  const setsWhileHidden = log.sets.length;
  await setHidden(false);
  await expect.poll(() => musicState(page)).toBe('playing');
  log = await audioLog(page);
  expect(log.sets.length).toBe(setsWhileHidden); // nothing set it back to the level at once
  expect(log.ramps.at(-1)).toEqual([0.473, 0.4]); // from 0 to the level over 400 ms
  expect(log.state).toBe('running');
  // Music off: 300 ms out; remembered on this device.
  await music.click();
  await expect.poll(() => musicState(page)).toBe('off');
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  expect((await audioLog(page)).ramps.at(-1)).toEqual([0, 0.3]);
  expect(await page.evaluate(() => localStorage.getItem('nigiri-music'))).toBe('off');

  // Reloaded with "off" stored: the pill is there (unpressed) and nothing is fetched until it's pressed.
  fetches.length = 0;
  await page.reload();
  await expect.poll(() => musicState(page)).toBe('off');
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.click(195, 600); // a tap doesn't turn on music that's off
  await page.waitForTimeout(1500);
  expect(fetches).toHaveLength(0);
  expect(await musicState(page)).toBe('off');
  await music.click();
  await expect.poll(() => musicState(page)).toBe('playing');
  expect(fetches).toHaveLength(1);
  expect(await page.evaluate(() => localStorage.getItem('nigiri-music'))).toBe('on');
  // Into the questions it plays on; a step's Skip fades it out (250 ms) and the context closes.
  await page.getByRole('button', { name: 'Skip intro' }).click();
  await expect(goalHeading(page)).toBeVisible();
  expect(await musicState(page)).toBe('playing');
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(todayHeading(page)).toBeVisible({ timeout: 5000 });
  log = await audioLog(page);
  expect(log.ramps.at(-1)).toEqual([0, 0.25]);
  await expect.poll(async () => (await audioLog(page)).closes).toBeGreaterThanOrEqual(1);
});

test('J11: arrow keys on the goals never start the music; Start learning fades it over the fill and cheer', async ({ page }) => {
  await fakeAudio(page);
  await page.goto('./?ob=goal#/');
  await expect.poll(() => musicState(page)).toBe('ready');
  await page.getByRole('radio', { name: /^100 XP a day/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: /^200 XP a day/ })).toBeChecked();
  expect(await musicState(page)).toBe('ready');
  expect((await audioLog(page)).resumes).toBe(0);
  await page.getByRole('button', { name: 'Continue' }).click(); // a click: it starts
  await expect.poll(() => musicState(page)).toBe('playing');
  await page.getByRole('button', { name: 'Start learning' }).click();
  await expect(todayHeading(page)).toBeVisible({ timeout: 5000 });
  expect((await audioLog(page)).ramps.at(-1)).toEqual([0, 1.3]);
  await expect.poll(async () => (await audioLog(page)).closes).toBeGreaterThanOrEqual(1);
});

test('J11: with ?music=0, or no music file, there is no Music control and the story is unchanged', async ({ page }) => {
  const fetches: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/nigi/music.m4a')) fetches.push(r.url());
  });
  await page.goto('./?clips=0&music=0#/');
  const status = page.locator('.ob-story [role="status"]');
  await expect(status).toHaveText('Nigi says: Have you ever felt like you forget everything?');
  await page.waitForTimeout(1800);
  expect(await musicState(page)).toBe('none');
  await expect(page.getByRole('button', { name: 'Music' })).toHaveCount(0);
  expect(fetches).toHaveLength(0);
  await page.getByRole('button', { name: 'Skip intro' }).click();
  await expect(goalHeading(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Music' })).toHaveCount(0);

  // The file is missing (404): silently no music and no control.
  await page.route('**/nigi/music.m4a', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('./?clips=0#/');
  await expect(status).toHaveText('Nigi says: Have you ever felt like you forget everything?');
  await expect.poll(() => fetches.length).toBeGreaterThan(0);
  await expect.poll(() => musicState(page)).toBe('none');
  await expect(page.getByRole('button', { name: 'Music' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await expect(status).toHaveText('You study all night for the test…', { timeout: 10_000 });
});

test('J11: a later tap resumes music the browser held back (CR M2): the first click was refused, the next tap plays it', async ({ page }) => {
  await fakeAudio(page);
  await page.goto('./?clips=0#/');
  await expect.poll(() => musicState(page)).toBe('ready');
  // The first click isn't counted as a gesture: resume() leaves the context suspended.
  await refuseResume(page, true);
  await page.mouse.click(195, 600);
  await expect.poll(() => musicState(page)).toBe('playing');
  let log = await audioLog(page);
  expect(log.state).toBe('suspended');
  const asked = log.resumes;
  expect(asked).toBeGreaterThanOrEqual(1);
  // The next tap is a real gesture: it asks again, and now it runs (the 2 s fade-in was already set).
  await refuseResume(page, false);
  await page.mouse.click(195, 600);
  await expect.poll(async () => (await audioLog(page)).state).toBe('running');
  log = await audioLog(page);
  expect(log.resumes).toBeGreaterThan(asked);
  expect(log.starts).toBe(1);
  expect(log.ramps.at(-1)).toEqual([0.473, 2]);
  // Once it runs, a tap asks for nothing more.
  const running = log.resumes;
  await page.mouse.click(195, 600);
  await page.waitForTimeout(200);
  expect((await audioLog(page)).resumes).toBe(running);
  // While it's paused, a tap doesn't wake it either (Pause owns it then).
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect.poll(async () => (await audioLog(page)).state).toBe('suspended');
  const paused = (await audioLog(page)).resumes;
  await page.mouse.click(195, 600);
  await page.waitForTimeout(200);
  expect((await audioLog(page)).resumes).toBe(paused);
  expect(await musicState(page)).toBe('paused');
});

test('J11: Music sits in the top-right corner, in one box on the story, the end, Goal and Subjects, and never dips at the hand-off', async ({ page }) => {
  await fakeAudio(page);
  type Box = { left: number; right: number; top: number; bottom: number };
  /** The Music pills that can be seen: their box and their opacity on screen (with every ancestor's). */
  const seen = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.ob-music')].flatMap((m) => {
        let o = 1;
        for (let n: Element | null = m; n; n = n.parentElement) {
          const cs = getComputedStyle(n);
          if (cs.visibility === 'hidden') return [];
          o *= Number(cs.opacity);
        }
        const r = m.getBoundingClientRect();
        return [{ left: r.left, right: r.right, top: r.top, bottom: r.bottom, opacity: Math.round(o * 1000) / 1000, inStory: !!m.closest('.ob-story') }];
      }),
    );
  const box = (b: Box) => [b.left, b.right, b.top, b.bottom].map((v) => Math.round(v));
  const right = (sel: string) => page.locator(sel).evaluate((e) => e.getBoundingClientRect().right);

  // The story: [Pause] ... [Skip intro][Music]. Tab: Skip intro (the first focus), Pause, Music.
  await page.goto('./?clips=0#/');
  await expect.poll(() => musicState(page)).toBe('ready');
  const music = page.getByRole('button', { name: 'Music' });
  await expect(page.getByRole('button', { name: 'Skip intro' })).toBeFocused();
  const story = await seen();
  expect(story).toHaveLength(1);
  expect(box(story[0])).toEqual([326, 374, 28, 76]); // 390 wide: 16 px from the right, under the bar
  expect(Math.round(await right('.ob-skip'))).toBe(318); // Skip intro just left of it, 8 px apart
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(music).toBeFocused();

  // The end: Music alone in the same box; I want to learn hands over to the questions' Music on the press frame,
  // in the same box at full opacity, the story's own hidden.
  await page.goto('./?end=1&clips=0#/');
  await expect.poll(() => musicState(page)).toBe('ready');
  await expect(page.getByRole('button', { name: 'I want to learn' })).toBeVisible();
  const end = await seen();
  expect(end.map(box)).toEqual([[326, 374, 28, 76]]);
  const press = await page.evaluate(async () => {
    (document.querySelector('.ob-learn') as HTMLButtonElement).click();
    await new Promise((r) => requestAnimationFrame(r));
    const out: { t: number; pills: { left: number; opacity: number; inStory: boolean }[] }[] = [];
    const t0 = performance.now();
    // Every frame until the story has gone and the bar has come in.
    while (performance.now() - t0 < 600) {
      const pills = [...document.querySelectorAll('.ob-music')].flatMap((m) => {
        let o = 1;
        for (let n: Element | null = m; n; n = n.parentElement) {
          const cs = getComputedStyle(n);
          if (cs.visibility === 'hidden') return [];
          o *= Number(cs.opacity);
        }
        return [{ left: Math.round(m.getBoundingClientRect().left), opacity: Math.round(o * 1000) / 1000, inStory: !!m.closest('.ob-story') }];
      });
      out.push({ t: Math.round(performance.now() - t0), pills });
      await new Promise((r) => requestAnimationFrame(r));
    }
    return out;
  });
  expect(press.length).toBeGreaterThan(10);
  for (const f of press) expect(f.pills).toEqual([{ left: 326, opacity: 1, inStory: false }]);

  // Goal and Subjects: [Back] ... dots ... [Skip][Music], the same box. Tab: Back, Skip, Music.
  await expect(goalHeading(page)).toBeFocused();
  expect((await seen()).map(box)).toEqual([[326, 374, 28, 76]]);
  expect(Math.round(await right('.ob-skip-s'))).toBe(318);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(subjectsHeading(page)).toBeFocused();
  expect((await seen()).map(box)).toEqual([[326, 374, 28, 76]]);
  const back = page.getByRole('button', { name: 'Back', exact: true });
  await back.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Skip', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(music).toBeFocused();
});

test('J11: a typed subject cut at 40 characters never ends in a space, and saves (CR L3)', async ({ page }) => {
  await page.goto('./?ob=subjects&music=0#/');
  await expect(subjectsHeading(page)).toBeFocused();
  // 45 characters, a space at the 40th: more than the field takes by typing, as a paste or a keyboard's
  // suggestion can give.
  const long = 'World History and Geography for Year 10 Students';
  expect(long[39]).toBe(' ');
  const cut = long.slice(0, 40).trim();
  const field = page.getByLabel('Something else');
  await field.evaluate((el, v) => {
    const input = el as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, long);
  await page.getByRole('button', { name: 'Add' }).click();
  const chip = page.getByRole('button', { name: cut, exact: true });
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  expect(await chip.evaluate((e) => e.textContent)).toBe(cut);
  await page.getByRole('button', { name: 'Start learning' }).click();
  await expect(todayHeading(page)).toBeVisible({ timeout: 5000 });
  expect((await settings(page)).subjects).toEqual([cut]);
});

// ---------- Haptics (D179) ----------

test('J11: navigator.vibrate is called only at the plan\'s moments', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __vib: (number | number[])[] };
    w.__vib = [];
    Object.defineProperty(Navigator.prototype, 'vibrate', {
      configurable: true,
      value: (p: number | number[]) => {
        w.__vib.push(p);
        return true;
      },
    });
  });
  const vib = () => page.evaluate(() => (window as unknown as { __vib: (number | number[])[] }).__vib);
  // The story playing, Pause and Play: nothing.
  await page.goto('./?clips=0&music=0#/');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForTimeout(1000);
  expect(await vib()).toEqual([]);
  // From the end: I want to learn (15), a goal (8), Continue (nothing), a chip on and off (8, 8), Add that adds (8),
  // Add with nothing typed (nothing), Back and Continue (nothing), Start learning saved ([12, 80, 20]).
  await page.goto('./?end=1&clips=0&music=0#/');
  await page.getByRole('button', { name: 'I want to learn' }).click();
  await expect(goalHeading(page)).toBeVisible();
  expect(await vib()).toEqual([15]);
  await page.getByRole('radio', { name: /^50 XP a day/ }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByLabel('Something else').fill('Latin');
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText('Write a subject first.')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  expect(await vib()).toEqual([15, 8, 8, 8, 8]);
  await page.getByRole('button', { name: 'Start learning' }).click();
  await expect(todayHeading(page)).toBeVisible({ timeout: 5000 });
  expect(await vib()).toEqual([15, 8, 8, 8, 8, [12, 80, 20]]);
  expect(await settings(page)).toMatchObject({ dailyGoalXp: 50, subjects: ['Latin'] });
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
    await expect(page.locator('.done-xp .sr-only')).toHaveText('+50 XP');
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
    await expect(page.locator('.done-xp .sr-only')).toHaveText('+40 XP');
  });
});
