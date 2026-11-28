// Done's "This session" rows and its "Next" line (round 1 plan, pass 2 R3, D76). Counted from the cards
// rated in this session and the cards' stored dueAt: nothing new is stored. Pure: every function takes
// `now`; none reads the clock. Days are the phone's local calendar days (D58).
import { format } from 'date-fns';
import { cards as cardsText } from './copy';
import type { Card, Deck, Test } from './db';
import { byMostOverdue, computeDue } from './queue';
import { daysBetweenKeys, localDayKey, startOfLocalDayOffset } from './time';

export interface SessionDeckRow {
  deck: Deck;
  count: number;
}

/** One row per deck with a card rated this session: highest count first, ties by name. */
export function sessionDeckRows(session: ReadonlySet<string>, cardList: readonly Pick<Card, 'id' | 'deckId'>[], decks: readonly Deck[]): SessionDeckRow[] {
  const perDeck = new Map<string, number>();
  for (const c of cardList) if (session.has(c.id)) perDeck.set(c.deckId, (perDeck.get(c.deckId) ?? 0) + 1);
  const rows: SessionDeckRow[] = [];
  for (const deck of decks) {
    const count = perDeck.get(deck.id);
    if (count) rows.push({ deck, count });
  }
  return rows.sort((a, b) => b.count - a.count || a.deck.name.localeCompare(b.deck.name));
}

/**
 * CR-7 m1 (D78): the new cards Test mode holds back today that tomorrow's share lets through. Their dueAt
 * is already past, so without this they'd never count. Tomorrow's share is the same rule as today's
 * (deckNewCardShare at the start of tomorrow, nothing first seen or reviewed yet that day), and only cards
 * held back today count, so it's never more than the held-back count. `cardList` is the session's scope.
 * R-C1 (D141): plus the cards resting today (their sibling came up first): they show from tomorrow.
 * R-C3 (D153(4)): a held-back or resting card counts for tomorrow only if computeDue, run at the end of tomorrow
 * with nothing reviewed or first seen that day, would show it. So a 3-blank note whose c1 was studied today counts
 * one card tomorrow (c2 shows, c3 rests again), not two; tomorrow's share and its fill decide the new cards (LS-19F
 * F2: a reverse card added today is last in writing order, so tomorrow's share may hold it back).
 * LS-20B F1, CR-20B F1 (D156(1)): the result also carries `rests`, the cards that rest at the end of tomorrow behind a
 * sibling that is itself counted for tomorrow (one in the result, or whose own dueAt is tomorrow), so nextDueLine
 * leaves them out: two Review siblings due the same day count once. A card resting behind a sibling due today (later
 * today, or skipped today) isn't in `rests`: that sibling isn't counted for tomorrow, so the resting one stands for
 * the note. R-D2 R16 (LS-20D): with two or more such resting cards due tomorrow, only the first in session order
 * (dueAt, then writing order) stands for the note; the later ones go in `rests`, so the note counts once.
 */
export function heldBackDueTomorrow(
  cardList: readonly Card[],
  tests: ReadonlyMap<string, Test>,
  firstReviewAt: ReadonlyMap<string, Date>,
  notesToday: ReadonlySet<string>,
  now: Date,
): ComingTomorrow {
  const { heldBack, resting } = computeDue({ cards: cardList, tests, firstReviewAt, notesToday, now });
  const endOfTomorrow = new Date(startOfLocalDayOffset(now, 2).getTime() - 1);
  const then = computeDue({ cards: cardList, tests, firstReviewAt: new Map(), notesToday: new Set(), now: endOfTomorrow });
  const out = new Set<string>();
  for (const id of [...heldBack, ...resting]) if (then.dueIds.has(id)) out.add(id);
  // The notes a card shown tomorrow takes and is counted for tomorrow.
  const tomorrow = localDayKey(startOfLocalDayOffset(now, 1));
  const counted = new Set<string>();
  for (const c of then.due) if (out.has(c.id) || localDayKey(c.dueAt) === tomorrow) counted.add(c.noteId);
  // R16 (LS-20D): the resting cards in session order. One whose note is counted rests behind it. Otherwise the first
  // one due tomorrow stands for its note and every later one of that note rests; one due today or earlier needs no
  // entry (nextDueLine skips it).
  const rests = new Set<string>();
  const standsFor = new Set<string>();
  const restingCards = cardList.filter((c) => then.resting.has(c.id)).sort(byMostOverdue);
  for (const c of restingCards) {
    if (counted.has(c.noteId)) rests.add(c.id);
    else if (localDayKey(c.dueAt) === tomorrow) {
      if (standsFor.has(c.noteId)) rests.add(c.id);
      else standsFor.add(c.noteId);
    }
  }
  return Object.assign(out, { rests });
}

/**
 * heldBackDueTomorrow's result: the held-back and resting cards that tomorrow shows, and (`rests`) the cards that
 * rest tomorrow behind a sibling counted for tomorrow. A plain set (no `rests`) counts each card by its own dueAt, as
 * before D153.
 */
export type ComingTomorrow = ReadonlySet<string> & { readonly rests?: ReadonlySet<string> };

/**
 * "Next: 14 cards tomorrow." / "Next: 6 cards on Thursday." / "Next: 3 cards on Nov 20.": the cards whose
 * next due falls on the first local day after today that has any due. A weekday within 6 days, else the
 * date. null when nothing is due after today (the line is left out). Cards in `comingTomorrow` (held-back
 * new cards tomorrow's share lets through, and resting cards: heldBackDueTomorrow) count as due tomorrow;
 * a card in its `rests` (it rests tomorrow behind a sibling that's counted then) doesn't count.
 */
export function nextDueLine(cardList: readonly (Pick<Card, 'dueAt'> & { id?: string })[], now: Date, comingTomorrow: ComingTomorrow = new Set()): string | null {
  const today = localDayKey(now);
  const tomorrow = localDayKey(startOfLocalDayOffset(now, 1));
  const rests = comingTomorrow.rests;
  let first: string | null = null;
  let count = 0;
  for (const c of cardList) {
    const coming = c.id !== undefined && comingTomorrow.has(c.id);
    const key = coming ? tomorrow : localDayKey(c.dueAt);
    if (key <= today) continue;
    if (!coming && c.id !== undefined && rests?.has(c.id)) continue;
    if (first === null || key < first) {
      first = key;
      count = 1;
    } else if (key === first) count += 1;
  }
  if (first === null) return null;
  const days = daysBetweenKeys(today, first);
  const [y, m, d] = first.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const when = days === 1 ? 'tomorrow' : days <= 6 ? `on ${format(date, 'EEEE')}` : `on ${format(date, 'MMM d')}`;
  return `Next: ${cardsText(count)} ${when}.`;
}

/**
 * The line after a successful Undo (D126, D133). Back on a card: "Your Good rating is undone." Landing on
 * Done again (UI-CRIT-19B), the card can't be shown, so the line says where it went: set aside (another
 * window set it aside meanwhile, so it won't come up) or still due (skipped for this session). R-B §0.
 */
export function undoneNote(label: string, landedOnDone: boolean, restored: Pick<Card, 'suspendedAt'> | undefined): string {
  const head = `Your ${label} rating is undone.`;
  if (!landedOnDone) return head;
  return restored?.suspendedAt != null ? `${head} That card is set aside.` : `${head} That card is still due.`;
}
