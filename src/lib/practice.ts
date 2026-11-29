// The practice round (D77): every card in a deck, shuffled once at the start. It reads only; nothing in
// this file or the practice screen writes to storage.
// R-H (D193; mockups/r-h-plan.md §5.3): a Stats list's round, Young and Mature only, is that list's cards that aren't
// due now. It's worked out once, when the round starts, from the group (never a list of ids), with the Stats lists'
// own rule (stageOf, set-aside cards left out) minus deckDue's cards (the deck page's Review cards). A resting card
// (one card per note per day, D141) isn't due, so it can be practised.
import type { Card } from './db';
import { deckDue } from './deckRows';
import { isSetAside } from './queue';
import type { Snapshot } from './snapshot';
import { STAGE_WORD, stageOf, type Stage } from './stages';

/** A shuffled copy (Fisher–Yates). `random` is Math.random unless a test passes its own. */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * R-H (D193, LS-H1 Q1): the only lists with a practice round. With 1-minute steps, Missed, Learning and Relearning
 * cards are due within 90 s of their last answer, and practising New cards first would inflate their first rating.
 */
export type PracticeGroup = Extract<Stage, 'young' | 'mature'>;

export function isPracticeGroup(g: string | null | undefined): g is PracticeGroup {
  return g === 'young' || g === 'mature';
}

/** "Young cards": the list's title, and the round's second header line. */
export const practiceListTitle = (g: PracticeGroup): string => `${STAGE_WORD[g]} cards`;

/**
 * A list round's cards: `cards` (one deck's) in `group` by stageOf, not set aside, and not in `dueIds`, in the order
 * given. Pure.
 */
export function practicePool(group: PracticeGroup, cards: readonly Card[], dueIds: ReadonlySet<string>): Card[] {
  return cards.filter((c) => !isSetAside(c) && stageOf(c) === group && !dueIds.has(c.id));
}

/** The round's own read: the deck's cards in the snapshot, minus the deck page's due cards at `now`. Pure. */
export function deckPracticePool(snap: Snapshot, deckId: string, group: PracticeGroup, now: Date): Card[] {
  return practicePool(
    group,
    snap.cards.filter((c) => c.deckId === deckId),
    deckDue(snap, deckId, now).dueIds,
  );
}
