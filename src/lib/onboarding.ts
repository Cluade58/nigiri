// Nigi's onboarding (D105-D112, D177): who sees it, what it saves, and the daily goal's reading of XP. Its last
// step, Start learning, saves the goal and the subjects in one write (D91); a step's Skip saves nothing but the
// onboarded flag. The flags live in localStorage on this device only, like the theme: never exported, and Restore
// leaves them alone (D91, D112). The goal only reads today's XP by D73's rules; it adds none (D89).
import { DAILY_GOALS, getSettings, SETTINGS_ID, type DailyGoal, type NigiriDb } from './db';
import { isValidSubjectList } from './subjects';
import { localDayKey } from './time';
import { XP_PER_CARD, isWritten, xpOfDay, type XpCard, type XpNote, type XpReview } from './xp';

/** Set once onboarding's answers are saved (Start learning), or on a step's Skip (D177). */
export const ONBOARDED_KEY = 'nigiri-onboarded';
/** Set once Today has shown Nigi's very first line. */
export const MET_NIGI_KEY = 'nigiri-met-nigi';
/** The local day Nigi last waved on Today, so the wave happens on the first open of each day. */
export const NIGI_WAVED_KEY = 'nigiri-nigi-waved';

function read(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // A private window: the flag holds until the app closes.
  }
}

export const readOnboarded = (): boolean => read(ONBOARDED_KEY) !== null;
export const markOnboarded = (): void => write(ONBOARDED_KEY, '1');
export const readMetNigi = (): boolean => read(MET_NIGI_KEY) !== null;
export const markMetNigi = (): void => write(MET_NIGI_KEY, '1');
export const readWavedDay = (): string | null => read(NIGI_WAVED_KEY);
export const markWavedDay = (day: string): void => write(NIGI_WAVED_KEY, day);

/**
 * D112: once per device, for a device with no decks that hasn't finished or skipped it. Existing
 * users with decks never see it. `force` is the ?onboarding=1 address QA uses.
 */
export function shouldShowOnboarding({ deckCount, onboarded, force }: { deckCount: number; onboarded: boolean; force: boolean }): boolean {
  if (force) return true;
  return !onboarded && deckCount === 0;
}

/**
 * v3 A5 (PLAN-17, LS-6), at startup: a device that has decks but no flag (its decks predate onboarding)
 * gets the flag now, so deleting every deck later never shows onboarding, whose Start learning would overwrite
 * the goal and the subjects.
 */
export function markOnboardedIfDecks(deckCount: number): void {
  if (deckCount > 0 && !readOnboarded()) markOnboarded();
}

/** ?onboarding=1 before the hash shows onboarding on any device (for QA); it saves only on Start learning. */
export function forcedByUrl(search: string): boolean {
  return new URLSearchParams(search).get('onboarding') === '1';
}

export const isDailyGoal = (v: unknown): v is DailyGoal => (DAILY_GOALS as readonly unknown[]).includes(v);

/**
 * D91: the goal and the subjects in one write, on Start learning (D177). Anything that doesn't check out saves
 * nothing. Every other setting is kept as it is (D125(3): on a replay, only these two change).
 */
export async function saveOnboarding(db: NigiriDb, input: { goal: DailyGoal | null; subjects: string[] }): Promise<void> {
  if (input.goal !== null && !isDailyGoal(input.goal)) throw new Error('not a daily goal');
  if (!isValidSubjectList(input.subjects)) throw new Error('not a subjects list');
  await db.transaction('rw', db.settings, async () => {
    const current = await getSettings(db);
    await db.settings.put({ ...current, id: SETTINGS_ID, dailyGoalXp: input.goal, subjects: [...input.subjects] });
  });
}

/** Each goal as cards and minutes, for the onboarding Goal step and Settings' Daily goal tile. */
export const GOAL_EG: Record<DailyGoal, string> = {
  50: 'About 5 cards, 2 minutes',
  100: 'About 10 cards, 4 minutes',
  200: 'About 20 cards, 7 minutes',
  300: 'About 30 cards, 10 minutes',
};

/** Settings' Daily goal tile (D89): one tap saves. */
export async function saveDailyGoal(db: NigiriDb, goal: DailyGoal | null): Promise<void> {
  if (goal !== null && !isDailyGoal(goal)) throw new Error('not a daily goal');
  await db.transaction('rw', db.settings, async () => {
    const current = await getSettings(db);
    await db.settings.put({ ...current, id: SETTINGS_ID, dailyGoalXp: goal });
  });
}

/**
 * Today's XP for the goal, read by D73's rules and never stored: review XP and the bonus earned
 * today, plus 15 for each card written today (NIGI-1 P3: writing cards counts toward the goal).
 * D137: a pasted card isn't written, so it adds nothing here; reviewing it counts like any card.
 * R-C1 (D140): writing counts notes by the note's createdAt (Both directions earns 15 once).
 */
export function xpToday(cards: readonly XpCard[], reviews: readonly XpReview[], notes: readonly (XpNote & { createdAt: Date })[], now: Date): number {
  const key = localDayKey(now);
  const day = xpOfDay(cards, reviews, key);
  const written = notes.filter((n) => isWritten(n) && localDayKey(n.createdAt) === key).length;
  return day.review + day.bonus + XP_PER_CARD * written;
}

/** The goal ring's words: "40 of 100 XP", or "Goal done" once it's reached. */
export function goalLabel(xp: number, goal: number): string {
  return xp >= goal ? 'Goal done' : `${xp} of ${goal} XP`;
}

export type NigiPose = 'calm' | 'wave' | 'sleepy';

export interface NigiTodayInput {
  /** Nigi's very first line on this device hasn't been shown yet. */
  firstMeeting: boolean;
  /** The first open of Today on this local day. */
  firstOfDay: boolean;
  /** D45's welcome back is showing; it takes the line slot. */
  welcome: boolean;
  decks: number;
  cards: number;
  dueCount: number;
  goal: number | null;
  todayXp: number;
  hour: number;
}

/**
 * Nigi's very first line on Today. Straight after onboarding (no decks yet), D115: it confirms the goal
 * ("Goal set: 100 XP a day."), or after a step's Skip with no goal, "Hi, I'm Nigi.". A device that already
 * had decks keeps the hello with its invitation.
 */
function firstLine(decks: number, goal: number | null): string {
  if (decks > 0) return "Hi, I'm Nigi. Ready to learn?";
  return goal !== null ? `Goal set: ${goal} XP a day.` : "Hi, I'm Nigi.";
}

/**
 * D92 as amended by D101 and D115: one line at a time, never false. The welcome back wins the slot; then the
 * very first meeting; then nothing due, goal done, late at night and the first open of the day.
 */
export function nigiToday(i: NigiTodayInput): { line: string | null; pose: NigiPose; wave: boolean } {
  if (i.welcome) return { line: null, pose: 'wave', wave: true };
  if (i.firstMeeting) return { line: firstLine(i.decks, i.goal), pose: 'wave', wave: true };
  const goalDone = i.goal !== null && i.todayXp >= i.goal;
  if (i.decks > 0 && i.cards > 0 && i.dueCount === 0) {
    return { line: i.goal !== null && !goalDone ? 'Nothing due. A good time to write a card.' : 'All done for today. See you tomorrow.', pose: 'sleepy', wave: false };
  }
  if (goalDone) return { line: 'Goal done today.', pose: 'calm', wave: false };
  if (i.dueCount > 0 && (i.hour >= 22 || i.hour < 5)) return { line: "Studying late? I'll keep you company.", pose: 'sleepy', wave: false };
  if (i.dueCount > 0 && i.firstOfDay) return { line: 'Ready to learn?', pose: 'wave', wave: true };
  return { line: null, pose: 'calm', wave: false };
}

// ---------- Focus into Today after onboarding (D109: focus to Today's heading) ----------
let focusTodayHeading = false;
export const requestTodayHeadingFocus = (): void => {
  focusTodayHeading = true;
};
/** D122: Today arriving straight from onboarding (read without taking it), so Nigi doesn't wave again. */
export const arrivingFromOnboarding = (): boolean => focusTodayHeading;
export function takeTodayHeadingFocus(): boolean {
  const v = focusTodayHeading;
  focusTodayHeading = false;
  return v;
}

// ---------- Nigi on Done and on Add card (D105 item 4; plan "Nigi across the app") ----------

/** The local day Nigi last cheered on Done, so the sparkle burst comes on the day's first Done only. */
export const NIGI_DONE_DAY_KEY = 'nigiri-nigi-done-day';
/** Set once Add card has shown "Your first card. The hard part's done." */
export const NIGI_FIRST_CARD_KEY = 'nigiri-nigi-first-card';

export const readDoneDay = (): string | null => read(NIGI_DONE_DAY_KEY);
export const markDoneDay = (day: string): void => write(NIGI_DONE_DAY_KEY, day);
export const readFirstCardShown = (): boolean => read(NIGI_FIRST_CARD_KEY) !== null;
export const markFirstCardShown = (): void => write(NIGI_FIRST_CARD_KEY, '1');

export const FIRST_CARD_LINE = "Your first card. The hard part's done.";
export const GOAL_DONE_LINE = 'Daily goal done.';

/** The goal and today's goal XP at one moment, with the local day they were read on. */
export interface GoalDay {
  goal: DailyGoal | null;
  xp: number;
  day: string;
}

/** One read of the goal and today's goal XP (D89: read only, never stored). */
export async function loadGoalDay(db: NigiriDb, now: Date): Promise<GoalDay> {
  const [settings, notes, cards, reviews] = await db.transaction('r', [db.settings, db.notes, db.cards, db.reviews], () =>
    Promise.all([getSettings(db), db.notes.toArray(), db.cards.toArray(), db.reviews.toArray()]),
  );
  return { goal: settings.dailyGoalXp, xp: xpToday(cards, reviews, notes, now), day: localDayKey(now) };
}

/**
 * Whether this session, with at least one rating, took today's XP from under the goal to the goal or
 * past it. Unknown start (that read failed): no. A session that began yesterday counts today's XP from zero.
 */
export function goalCrossed(start: GoalDay | null, end: GoalDay, count: number): boolean {
  // LS L1: a session with no rating can't have crossed it (cards written elsewhere meanwhile).
  if (count <= 0 || start === null || end.goal === null || end.xp < end.goal) return false;
  const before = start.day === end.day ? start.xp : 0;
  return before < end.goal;
}

/** Done's goal row: "70 of 100 XP", and "80 of 50 XP" past it (D116; "Daily goal done." is the one celebration). */
export function doneGoalText(xp: number, goal: number): string {
  return `${xp} of ${goal} XP`;
}

const DONE_LINES = ["That's how it sticks.", 'Nice session.', 'Your future self says thanks.'] as const;

export interface NigiDone {
  line: string;
  /** cheer: the cheer move; proud: a proud double hop; still: no move (a rank-up has the stage). */
  move: 'cheer' | 'proud' | 'still';
  sparkles: boolean;
}

/**
 * Nigi on Done: one line, one move. A rank-up keeps Nigi still and sparkle-free, so there's one move
 * on screen; crossing the goal is proud and says "See you tomorrow." (the goal row has the one
 * celebration line); otherwise a cheer with a line picked by the session's size. Sparkles only on the
 * day's first Done.
 */
export function nigiDone(i: { count: number; crossed: boolean; rankUp: boolean; firstDoneToday: boolean }): NigiDone {
  const line = i.crossed ? 'See you tomorrow.' : DONE_LINES[i.count % DONE_LINES.length];
  if (i.rankUp) return { line, move: 'still', sparkles: false };
  return { line, move: i.crossed ? 'proud' : 'cheer', sparkles: i.firstDoneToday };
}

/**
 * What Done draws for Nigi and the goal. Nigi needs a rating, the XP read and a settled goal read (CR
 * m3), and is never drawn under a rank-up (D114). The goal is the row with its meter, or, under a
 * rank-up, one compact ledger line (D114); nothing with no goal set.
 */
export function doneLayout(i: { count: number; xpRead: boolean; goalSettled: boolean; rankUp: boolean; hasGoal: boolean }): {
  nigi: boolean;
  goal: 'row' | 'line' | null;
} {
  return {
    nigi: i.count > 0 && i.xpRead && i.goalSettled && !i.rankUp,
    goal: !i.hasGoal ? null : i.rankUp ? 'line' : 'row',
  };
}
