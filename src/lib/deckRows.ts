// The deck list's rows, shared by Today's Decks tile and the Decks tab: each deck's card count, due
// count, its test day in place of the count when a test is ahead (mockups/home.html), and the five stage
// counts for its bar (R-D1, D148, D150; D74's Solid is retired). Set-aside cards aren't in the bar: `aside`
// counts them, so the stage counts plus `aside` are the deck's card count.
import type { Card } from './db';
import { activeCards, computeDue, type DueInput, type DueOptions, type DueResult } from './queue';
import { notesTodayOf, type Snapshot } from './snapshot';
import { stageCounts } from './stages';
import { shortWhen } from './testCopy';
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
