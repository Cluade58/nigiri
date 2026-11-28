// Test mode (spec §2, fsrs-notes §10). It only chooses which NEW cards are due, and it never writes
// a card (D29): adding, editing or removing a test changes the share and the fit check, nothing else.
import type { Card, Test } from './db';
import { isNewCard } from './scheduler';
import { daysBetweenKeys, localDayKey } from './time';

/** Fixed for everyone, on the safe side, never measured (spec §2). */
export const SECONDS_PER_CARD = 20;
/** The top of the minutes-a-day stepper (D33, D59). */
export const MAX_MINUTES_PER_DAY = 120;
export const MIN_MINUTES_PER_DAY = 5;

/** A test applies on its day and on every day before it. From the next calendar day the deck acts as if it has none (D30). */
export function testApplies(test: Test | undefined, now: Date): test is Test {
  return !!test && daysBetweenKeys(localDayKey(now), test.date) >= 0;
}

/** Calendar days from local today to the test day, at least 1 (rule 1; a test today divides by 1). */
export function daysLeft(testDate: string, now: Date): number {
  return Math.max(1, daysBetweenKeys(localDayKey(now), testDate));
}

/** Today's share = ⌈(unseen new + new first seen today) ÷ days left⌉ − new first seen today, never below 0. */
export function newCardShare(unseenNew: number, firstSeenToday: number, days: number): number {
  return Math.max(0, Math.ceil((unseenNew + firstSeenToday) / Math.max(1, days)) - firstSeenToday);
}

export function byWritingOrder(a: Card, b: Card): number {
  return a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export interface DeckShare {
  /**
   * The new cards allowed today: the one-card-per-note pass's, then (D153) the resting siblings that took the slots
   * it left unused.
   */
  allowed: Set<string>;
  /** D153: the siblings among `allowed` (queued after the deck's other new cards). */
  filled: Set<string>;
  /** How many new cards show today: allowed.size. What the plan line says ("2 today"), not `share`. */
  shown: number;
  /** Every new card, resting ones included. */
  unseen: number;
  firstSeenToday: number;
  share: number;
  daysLeft: number;
}

/**
 * The claims for new cards, in writing order: a card whose note is already taken rests; otherwise it shows while
 * slots last (and takes its note, so its sibling rests); after that it's held back. Then (D153: when a test applies,
 * the share wins) the slots this pass left unused go to the resting siblings, in writing order (`filled`). Pure.
 */
export function claimNewCards<C extends Pick<Card, 'id' | 'noteId'>>(
  newCards: readonly C[],
  taken: ReadonlySet<string>,
  slots: number,
): { shown: C[]; filled: C[]; resting: C[]; held: C[] } {
  const took = new Set(taken);
  const shown: C[] = [];
  const waiting: C[] = [];
  const held: C[] = [];
  for (const c of newCards) {
    if (took.has(c.noteId)) waiting.push(c);
    else if (shown.length < slots) {
      shown.push(c);
      took.add(c.noteId);
    } else held.push(c);
  }
  const free = Math.max(0, slots - shown.length);
  return { shown, filled: waiting.slice(0, free), resting: waiting.slice(free), held };
}

/**
 * Which of one deck's new cards are due today. Null when no test applies: then every new card is
 * due as soon as it's made. `firstReviewAt` holds the earliest review of each card reviewed today
 * ("first seen today" means that review falls on today's local calendar day).
 * R-C1 (D141): `taken` (required) is the notes already claimed today (reviewed today, or by a due studied
 * card); a new card of a taken note rests in the first pass, and still counts as unseen.
 * R-C3 (D153): the share wins. Slots that pass leaves unused go to those resting siblings in writing order, so the
 * day's new count is the share, and every card is in by the day before the test (D28).
 */
export function deckNewCardShare(
  deckCards: readonly Card[],
  test: Test | undefined,
  firstReviewAt: ReadonlyMap<string, Date>,
  now: Date,
  taken: ReadonlySet<string>,
): DeckShare | null {
  if (!testApplies(test, now)) return null;
  const today = localDayKey(now);
  const unseen = deckCards.filter(isNewCard).sort(byWritingOrder);
  let firstSeenToday = 0;
  for (const c of deckCards) {
    const first = firstReviewAt.get(c.id);
    if (first && localDayKey(first) === today) firstSeenToday++;
  }
  const days = daysLeft(test.date, now);
  const share = newCardShare(unseen.length, firstSeenToday, days);
  const { shown, filled } = claimNewCards(unseen, taken, share);
  return {
    allowed: new Set([...shown, ...filled].map((c) => c.id)),
    filled: new Set(filled.map((c) => c.id)),
    shown: shown.length + filled.length,
    unseen: unseen.length,
    firstSeenToday,
    share,
    daysLeft: days,
  };
}

export interface FitEntry {
  deckId: string;
  cardCount: number;
  test: Test | undefined;
}

export interface FitDeck {
  deckId: string;
  daysLeft: number;
  isToday: boolean;
  seconds: number;
  minutes: number;
}

export interface FitResult {
  decks: FitDeck[];
  /**
   * The sum of each deck's rounded-up minutes (D61(3)), over every deck with a test today or ahead,
   * so the numbers on screen always add up ("adds 9, so 12 in all").
   */
  minutesNeeded: number;
  minutesPerDay: number;
  fits: boolean;
  /** Above the stepper's top (D33): say so, skip nothing. */
  overMax: boolean;
  /** Every test is today, so the copy says "today" instead of "a day". */
  allToday: boolean;
}

const ceilMinutes = (seconds: number) => Math.ceil(seconds / 60 - 1e-9);

/** The fit check (spec §2, D33). Decks without a test that applies are left out. */
export function fitCheck(entries: readonly FitEntry[], minutesPerDay: number, now: Date): FitResult {
  const today = localDayKey(now);
  const decks: FitDeck[] = [];
  let minutesNeeded = 0;
  for (const e of entries) {
    if (!testApplies(e.test, now)) continue;
    const days = daysLeft(e.test.date, now);
    const seconds = (e.cardCount * SECONDS_PER_CARD) / days;
    const minutes = ceilMinutes(seconds);
    minutesNeeded += minutes;
    decks.push({ deckId: e.deckId, daysLeft: days, isToday: e.test.date === today, seconds, minutes });
  }
  return {
    decks,
    minutesNeeded,
    minutesPerDay,
    fits: minutesNeeded <= minutesPerDay,
    overMax: minutesNeeded > MAX_MINUTES_PER_DAY,
    allToday: decks.length > 0 && decks.every((d) => d.isToday),
  };
}

/** D133: one deck's cards as the screens count them. */
export interface DeckTally {
  /** Not set aside: what the fit check, the share and "studied of M" count. */
  active: number;
  /** Studied (not new), among the active ones. */
  studied: number;
  /** Set aside: left out of every count, and named in the note instead. */
  aside: number;
}

/** Each deck's tally (D133). A card is set aside while `suspendedAt` is set (queue.ts's isSetAside). */
export function tallyByDeck(cards: readonly Pick<Card, 'deckId' | 'suspendedAt' | 'state'>[]): Map<string, DeckTally> {
  const out = new Map<string, DeckTally>();
  for (const c of cards) {
    let t = out.get(c.deckId);
    if (!t) out.set(c.deckId, (t = { active: 0, studied: 0, aside: 0 }));
    if (c.suspendedAt != null) t.aside += 1;
    else {
      t.active += 1;
      if (!isNewCard(c)) t.studied += 1;
    }
  }
  return out;
}

/**
 * The fit check as Today's Tests tile and the test screen show it (D33, D61(3), D133): every deck with a
 * test today or ahead, counting only the cards not set aside, and how many set-aside cards those same
 * decks hold, for the note under the verdict ("Not counting 5 cards set aside."). `typed` is the test
 * screen's date as typed, in place of its deck's saved test.
 */
export function fitWithAside(
  deckIds: readonly string[],
  tally: ReadonlyMap<string, DeckTally>,
  tests: ReadonlyMap<string, Test>,
  minutesPerDay: number,
  now: Date,
  typed?: Test,
): { fit: FitResult; aside: number } {
  const fit = fitCheck(
    deckIds.map((id) => ({ deckId: id, cardCount: tally.get(id)?.active ?? 0, test: typed && typed.deckId === id ? typed : tests.get(id) })),
    minutesPerDay,
    now,
  );
  return { fit, aside: fit.decks.reduce((sum, d) => sum + (tally.get(d.deckId)?.aside ?? 0), 0) };
}
