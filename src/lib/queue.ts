// Which cards are due, in what order, and what the review screen shows next (spec §2, D1, D3, D22).
// Pure: every function takes `now`.
// R-C1 (D141): one card per note per local day, decided here by claims in session order, so Today's
// count, the session and Test mode's share always agree. Nothing is written: a resting card keeps its
// schedule and, with k siblings due together, is at most k - 1 local days late (FSRS-7 uses the real elapsed
// time when it's reviewed; the cap of 5 blanks bounds k, D153).
// R-C3 (D153): when a test applies the share wins (the slots the one-card-per-note pass leaves unused go to resting
// New siblings), and study-ahead lifts the rest for New cards. Review cards rest as before, test or not.
import type { Card, Test } from './db';
import { State, isNewCard } from './scheduler';
import { byWritingOrder, deckNewCardShare, type DeckShare } from './testMode';

/** The longest set delay (Hard's 90 s on a learning card): the waiting and "left" window (D22). */
export const WAIT_WINDOW_MS = 90_000;

/** Due means due now: dueAt <= now, with no day boundary (D1). */
export function isDueAt(card: Pick<Card, 'dueAt'>, now: Date): boolean {
  return card.dueAt.getTime() <= now.getTime();
}

/** R-A (D133): a card that's been set aside (Set card aside) and not brought back. */
export function isSetAside(card: Pick<Card, 'suspendedAt'>): boolean {
  return card.suspendedAt != null;
}

/**
 * R-A (D133): the cards that take part in studying, i.e. not set aside. Applied to the input of
 * computeDue, the fit check, the next-due lines, the held-back counts, the milestone, "studied of M"
 * and Practice. Nothing is written: a set-aside card keeps its schedule and comes back by its own dueAt.
 */
export function activeCards<C extends Pick<Card, 'suspendedAt'>>(cards: readonly C[]): C[] {
  return cards.filter((c) => !isSetAside(c));
}

/** D141: Learning and Relearning cards always show (the 1-minute step is never stretched). */
export function isLearningCard(card: Pick<Card, 'state'>): boolean {
  return card.state === State.Learning || card.state === State.Relearning;
}

const NO_SKIPS: ReadonlySet<string> = new Set();

/** Session order for studied cards (D3): most overdue first, then writing order. */
export function byMostOverdue(a: Card, b: Card): number {
  return a.dueAt.getTime() - b.dueAt.getTime() || byWritingOrder(a, b);
}

export interface DueInput {
  cards: readonly Card[];
  tests: ReadonlyMap<string, Test>;
  /** Earliest review of each card reviewed today (for "first seen today"). */
  firstReviewAt: ReadonlyMap<string, Date>;
  /**
   * D141 (required): the notes with any card reviewed on now's local day (snapshot.ts's notesTodayOf, set-aside
   * cards' reviews included). Their other due cards rest today, unless they're Learning or Relearning.
   */
  notesToday: ReadonlySet<string>;
  now: Date;
}

export interface DueResult {
  /** Due now, in session order: studied cards most overdue first, then new cards in writing order. */
  due: Card[];
  dueIds: Set<string>;
  dueByDeck: Map<string, number>;
  /**
   * New cards Test mode holds back today: beyond the share, and (D153) resting siblings the share had no slot left
   * for. Empty with includeHeldBack.
   */
  heldBack: Set<string>;
  /**
   * D141: due cards whose note is taken today (a sibling came up first): they show from tomorrow. New cards rest
   * only on a deck without a test (D153), and never with study-ahead.
   */
  resting: Set<string>;
  shares: Map<string, DeckShare>;
}

export interface DueOptions {
  /**
   * D63, study ahead: the daily share is a pace, not a limit. A session started from the deck page's
   * "Study 3 cards early" also queues every new card the share holds back. The order doesn't change:
   * studied cards most overdue first, then new cards in writing order (D3). D153: it lifts the rest for New cards
   * too (those siblings queue after the deck's other new cards); Review cards still rest.
   */
  includeHeldBack?: boolean;
}

/**
 * D141's claims, in session order (D3): (1) the notes in notesToday, and every note with a due Learning or
 * Relearning card, are taken; (2) due studied cards, most overdue first: Learning and Relearning cards always
 * show; a Review card whose note is taken rests; any other shows and takes its note; (3) new cards per deck,
 * in writing order. No test: one whose note is taken rests; otherwise it shows and takes its note. A test (D153,
 * the share wins): the share's cards show, its siblings (`filled`) after the other new cards; the rest are held
 * back. Study-ahead: every due new card shows, those whose note was already taken after the others.
 */
export function computeDue({ cards: input, tests, firstReviewAt, notesToday, now }: DueInput, { includeHeldBack = false }: DueOptions = {}): DueResult {
  // Callers pass activeCards already; this keeps a set-aside card out even if one forgets (D133).
  const cards = activeCards(input);
  const taken = new Set(notesToday);
  const dueStudied: Card[] = [];
  const byDeck = new Map<string, Card[]>();
  for (const c of cards) {
    const list = byDeck.get(c.deckId);
    if (list) list.push(c);
    else byDeck.set(c.deckId, [c]);
    if (!isDueAt(c, now) || isNewCard(c)) continue;
    dueStudied.push(c);
    if (isLearningCard(c)) taken.add(c.noteId);
  }
  dueStudied.sort(byMostOverdue);
  const studied: Card[] = [];
  const resting = new Set<string>();
  for (const c of dueStudied) {
    if (isLearningCard(c)) studied.push(c);
    else if (taken.has(c.noteId)) resting.add(c.id);
    else {
      studied.push(c);
      taken.add(c.noteId);
    }
  }
  const shares = new Map<string, DeckShare>();
  const fresh: Card[] = [];
  /** D153: New siblings that show today (a share's fill, or study-ahead's lifted rest), queued after `fresh`. */
  const siblings: Card[] = [];
  const heldBack = new Set<string>();
  for (const [deckId, list] of byDeck) {
    const share = deckNewCardShare(list, tests.get(deckId), firstReviewAt, now, taken);
    if (share) shares.set(deckId, share);
    const dueNew = list.filter((c) => isNewCard(c) && isDueAt(c, now)).sort(byWritingOrder);
    for (const c of dueNew) {
      const noteTaken = taken.has(c.noteId);
      if (includeHeldBack) {
        (noteTaken ? siblings : fresh).push(c);
        taken.add(c.noteId);
      } else if (share) {
        if (share.filled.has(c.id)) siblings.push(c);
        else if (share.allowed.has(c.id)) fresh.push(c);
        else heldBack.add(c.id);
        if (share.allowed.has(c.id)) taken.add(c.noteId);
      } else if (noteTaken) resting.add(c.id);
      else {
        fresh.push(c);
        taken.add(c.noteId);
      }
    }
  }
  fresh.sort(byWritingOrder);
  siblings.sort(byWritingOrder);
  const due = [...studied, ...fresh, ...siblings];
  const dueByDeck = new Map<string, number>();
  for (const c of due) dueByDeck.set(c.deckId, (dueByDeck.get(c.deckId) ?? 0) + 1);
  return { due, dueIds: new Set(due.map((c) => c.id)), dueByDeck, heldBack, resting, shares };
}

export type SessionPick =
  | { kind: 'card'; card: Card }
  | { kind: 'wait'; card: Card; dueAt: Date }
  | { kind: 'done' };

/**
 * Cards from this session that come back within 90 s (not due yet). R-A (D133): never a skipped card or
 * one set aside. D141: a resting card is already due, so it never starts the wait.
 */
export function returningSoon(cards: readonly Card[], sessionIds: ReadonlySet<string>, now: Date, skipped: ReadonlySet<string> = NO_SKIPS): Card[] {
  const t = now.getTime();
  return cards
    .filter((c) => sessionIds.has(c.id) && !skipped.has(c.id) && !isSetAside(c) && c.dueAt.getTime() > t && c.dueAt.getTime() <= t + WAIT_WINDOW_MS)
    .sort(byMostOverdue);
}

/**
 * R-A (D133): Skip for this session filters computeDue's output, never its input, so Test mode's share
 * never pulls a held-back card forward in a skipped card's place. Nothing is written.
 */
export function withoutSkipped(due: readonly Card[], skipped: ReadonlySet<string>): Card[] {
  return skipped.size === 0 ? [...due] : due.filter((c) => !skipped.has(c.id));
}

/**
 * Picked again after every rating (D3). A due card first; otherwise count down to a card from this
 * session due within 90 s (D22); otherwise Done. A card is never shown early. Skipped cards are left out.
 */
export function pickNext(due: readonly Card[], cards: readonly Card[], sessionIds: ReadonlySet<string>, now: Date, skipped: ReadonlySet<string> = NO_SKIPS): SessionPick {
  const shown = withoutSkipped(due, skipped);
  if (shown.length > 0) return { kind: 'card', card: shown[0] };
  const soon = returningSoon(cards, sessionIds, now, skipped);
  if (soon.length > 0) return { kind: 'wait', card: soon[0], dueAt: soon[0].dueAt };
  return { kind: 'done' };
}

/** "N left": cards due now, plus cards from this session due again within 90 s, skipped ones left out. */
export function leftCount(due: readonly Card[], cards: readonly Card[], sessionIds: ReadonlySet<string>, now: Date, skipped: ReadonlySet<string> = NO_SKIPS): number {
  return withoutSkipped(due, skipped).length + returningSoon(cards, sessionIds, now, skipped).length;
}

/** The bar: ratings saved this session ÷ (ratings saved + cards left). */
export function progressFraction(saved: number, left: number): number {
  const total = saved + left;
  return total === 0 ? 1 : saved / total;
}
