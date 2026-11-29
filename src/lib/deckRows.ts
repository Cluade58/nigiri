// The deck list's rows, shared by Today's Decks tile and the Decks tab: each deck's card count, due
// count, its test day in place of the count when a test is ahead (mockups/home.html), and the five stage
// counts for its bar (R-D1, D148, D150; D74's Solid is retired). Set-aside cards aren't in the bar: `aside`
// counts them, so the stage counts plus `aside` are the deck's card count.
import type { Card } from './db';
import { activeCards, computeDue, type DueInput, type DueOptions, type DueResult } from './queue';
import { notesTodayOf, type Snapshot } from './snapshot';
import { stageCounts, stageLine, type StageCounts } from './stages';
import { shortWhen, withAside } from './testCopy';
import { testApplies } from './testMode';
import { orderDecks } from './today';

export function deckRowsOf(snap: Snapshot, now: Date, dueByDeck?: ReadonlyMap<string, number>) {
  const due = dueByDeck ?? computeDue({ cards: snap.cards, tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, now), now }).dueByDeck;
  const byDeck = new Map<string, Card[]>();
  for (const c of snap.cards) {
    const list = byDeck.get(c.deckId);
    if (list) list.push(c);
    else byDeck.set(c.deckId, [c]);
  }
  return orderDecks(snap.decks, snap.tests, now).map((deck) => {
    const t = snap.tests.get(deck.id);
    const list = byDeck.get(deck.id) ?? [];
    return {
      deck,
      count: list.length,
      stages: stageCounts(list),
      aside: list.filter((c) => c.suspendedAt != null).length,
      due: due.get(deck.id) ?? 0,
      testDay: testApplies(t, now) ? shortWhen(t.date, now) : null,
    };
  });
}

/**
 * R-D2 R6: one deck's due input, exactly as the deck page counts it (D133: set-aside cards left out; D141: the notes
 * reviewed today). The deck page and the Stats page both go through it, so Stats' Due now is the deck page's Review
 * number. computeDue keeps each deck's share to that deck's cards, so this equals deckRowsOf's due for the deck.
 */
export function deckDueInput(snap: Snapshot, deckId: string, now: Date): DueInput {
  return {
    cards: activeCards(snap.cards.filter((c) => c.deckId === deckId)),
    tests: snap.tests,
    firstReviewAt: snap.firstReviewAt,
    notesToday: notesTodayOf(snap, now),
    now,
  };
}

/** R6: the deck's due cards in session order (`.due`), the deck page's computeDue over deckDueInput. */
export function deckDue(snap: Snapshot, deckId: string, now: Date, options?: DueOptions): DueResult {
  return computeDue(deckDueInput(snap, deckId, now), options);
}

/**
 * The words after a deck's card count (R-D1, D150): "3 mature, 3 young, 2 learning, 1 relearning, 3 new", in the bar's
 * order, zero parts left out, then ", 1 set aside" (D133: in words only, never in the bar). Every card set aside:
 * "3 set aside". The Decks tab and Progress's "Where your cards are now" both say it.
 */
export function stageParts(stages: StageCounts, aside: number): string {
  return withAside(stageLine(stages), aside).replace(/^, /, '');
}

const NO_DUE: ReadonlyMap<string, number> = new Map();

/**
 * R-H §5.4 (D194): Progress's "Where your cards are now": each deck that has cards, in orderDecks' order, with its stage
 * and set-aside counts exactly as the Decks tab has them (deckRowsOf). No due count is worked out or shown here.
 */
export function stageRowsOf(snap: Snapshot, now: Date) {
  return deckRowsOf(snap, now, NO_DUE).filter((r) => r.count > 0);
}

/**
 * R-H §5.1 (D192, LS-H1 Q2): Add card's "Review N cards", the deck page's due count (deckDue) at the later of the
 * minute tick and the last save on this visit. A save is stamped with the moment of the tap, so a card saved after the
 * tick is due from its save time, which the tick alone would miss.
 */
export function dueAfterSave(snap: Snapshot, deckId: string, tick: Date, lastSaveAt: Date): number {
  const now = lastSaveAt.getTime() > tick.getTime() ? lastSaveAt : tick;
  return deckDue(snap, deckId, now).due.length;
}
