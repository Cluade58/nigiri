// The practice round (D77; round1-plan.md "Pass 2 changes"). From the deck page: every card in the deck,
// shuffled once at the start, in Review's layout and card. Show answer, then Next card in the same spot,
// with the same 400 ms guard. No rating keys, no hint line, no return times.
// It writes nothing: no review, no card change, no XP, no streak, no draft. The only storage it touches
// is one read of the deck and its cards when it starts.
// Focus stays on the one button from Show answer to Next card (a keyboard round is Enter, Enter per card);
// the answer is announced through the polite live region instead (QA-7 m1, D78).
// Done: "Practice done." and "12 cards. Nothing was rescheduled." with Back to deck (filled) and Practice
// again (outlined, D78), which reshuffles the cards already read and starts over, still writing nothing.
// No tab bar or sidebar.
// R-C1 (D140, D141): every card, both directions of a Both directions card included (it ignores the
// one-card-per-day rest); each shows faceOf(note, slot), and a reverse card says so in its band.
// R-H (D193; mockups/r-h-plan.md §5.3): with `group`, a Stats list's round (#/deck/:id/stats/young/practice, Young or
// Mature): that list's cards that aren't due now, worked out once from one read-only snapshot (practice.ts). The
// header says the list on a second line; ✕ and Done's Back to list go back to the list (keeping ?days); Practice again
// reads the pool again, so a card that came due drops out, and an empty pool goes back to the list. Still nothing is
// written: no review, no card or note change, no XP, no session record.
// R-H pass 2 (D196(9), QA-H1 M4): every round (a list's or the whole deck's) puts focus on Show answer when it arrives,
// as Practice again already did, so a keyboard round starts with Enter.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate } from 'react-router';
import { useApp } from '../app/context';
import { CloseIcon } from '../components/Icons';
import { deckStyle } from '../components/deckStyle';
import { NBSP, cards as cardsText } from '../lib/copy';
import type { Card, Deck, Note } from '../lib/db';
import { plainMarks } from '../lib/marks';
import { faceOfCard } from '../lib/notes';
import { deckPracticePool, practiceListTitle, shuffled, type PracticeGroup } from '../lib/practice';
import { activeCards } from '../lib/queue';
import { readSnapshot } from '../lib/snapshot';
import { CardPile } from './CardPile';
import { StorageError } from './StorageError';
import { useTitle } from './useTitle';

/** D16: for 400 ms after a card or its answer appears, a tap on that spot does nothing. */
const GUARD_MS = 400;

type Load =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'gone' }
  | { kind: 'empty' }
  | { kind: 'ready'; deck: Deck; order: Card[]; notes: ReadonlyMap<string, Note> };

export function Practice({ deckId, group, days }: { deckId: string; group?: PracticeGroup; days?: string | null }) {
  const { db } = useApp();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [live, setLive] = useState('');
  /** performance.now() when the current card or answer appeared. */
  const shownAt = useRef(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  /** On arrival and after Practice again (Done's buttons are gone), the round's Show answer takes focus. */
  const focusShow = useRef(true);
  const done = load.kind === 'ready' && index >= load.order.length;
  /** R-H: a list round's second header line ("Young cards"), and where ✕ and Done go back to. */
  const listTitle = group ? practiceListTitle(group) : null;
  const backTo = group ? `/deck/${deckId}/stats/${group}${days ? `?days=${days}` : ''}` : `/deck/${deckId}`;
  useTitle(done ? 'Practice done' : listTitle ? `Practice: ${listTitle}` : 'Practice');

  /** The one read: the deck, its cards and their text (notes). The order is shuffled here, once. */
  const read = useCallback(async (): Promise<Load> => {
    if (group) {
      // R-H §5.3: the list's pool needs the deck page's due cards (tests and today's reviews), so the one read is a
      // read-only snapshot, without loadSnapshot's repair; the pool comes from the group at this moment.
      const now = new Date();
      const snap = await readSnapshot(db, now);
      const deck = snap.decks.find((d) => d.id === deckId);
      if (!deck) return { kind: 'gone' };
      const pool = deckPracticePool(snap, deckId, group, now);
      if (pool.length === 0) return { kind: 'empty' };
      shownAt.current = performance.now();
      return { kind: 'ready', deck, order: shuffled(pool), notes: snap.notesById };
    }
    const [deck, all, notes] = await db.transaction('r', [db.decks, db.cards, db.notes], () =>
      Promise.all([db.decks.get(deckId), db.cards.where('deckId').equals(deckId).toArray(), db.notes.where('deckId').equals(deckId).toArray()]),
    );
    if (!deck) return { kind: 'gone' };
    // D133: a card set aside stays out of practice too.
    const list = activeCards(all);
    if (list.length === 0) return { kind: 'empty' };
    shownAt.current = performance.now();
    return { kind: 'ready', deck, order: shuffled(list), notes: new Map(notes.map((n) => [n.id, n])) };
  }, [db, deckId, group]);

  useEffect(() => {
    let alive = true;
    read().then(
      (l) => {
        if (alive) setLoad(l);
      },
      () => {
        if (alive) setLoad({ kind: 'failed' });
      },
    );
    return () => {
      alive = false;
    };
  }, [read]);

  useEffect(() => {
    if (done || load.kind !== 'ready' || !focusShow.current) return;
    focusShow.current = false;
    buttonRef.current?.focus({ preventScroll: true });
  }, [done, load]);

  if (load.kind === 'gone') return <Navigate to="/" replace />;
  if (load.kind === 'empty') return <Navigate to={backTo} replace />;
  if (load.kind === 'failed') {
    return (
      <StorageError
        onRetry={async () => {
          try {
            setLoad(await read());
            return true;
          } catch {
            return false;
          }
        }}
      />
    );
  }
  if (load.kind === 'loading') return <div className="booting" aria-busy="true" />;

  const { deck, order, notes } = load;
  const total = order.length;
  if (done) {
    const restart = (next: Load) => {
      focusShow.current = true;
      setLoad(next);
      setIndex(0);
      setRevealed(false);
      setLive('');
    };
    const again = group
      ? () => {
          // R-H §5.3: a list round reads its pool again (a card that came due meanwhile drops out; none left: the list).
          read().then(restart, () => setLoad({ kind: 'failed' }));
        }
      : () => {
          // Same deck, same cards (no second read, nothing written), a new order.
          shownAt.current = performance.now();
          restart({ kind: 'ready', deck, order: shuffled(order), notes });
        };
    return <PracticeDone backTo={backTo} backLabel={group ? 'Back to list' : 'Back to deck'} total={total} onAgain={again} />;
  }

  const card = order[index];
  const face = faceOfCard(notes, card);
  const left = total - index;
  const layers = left >= 3 ? 2 : left === 2 ? 1 : 0;

  function tap() {
    if (performance.now() - shownAt.current < GUARD_MS) return;
    shownAt.current = performance.now();
    if (!revealed) {
      setRevealed(true);
      setLive(`Answer: ${plainMarks(face.answer).trim()}`);
      return;
    }
    setRevealed(false);
    setIndex((i) => i + 1);
    const nextLeft = left - 1;
    setLive(nextLeft > 0 ? `Next card. ${nextLeft}${NBSP}left.` : '');
  }

  return (
    <div className="session-wrap">
      <div className="session is-review is-practice" style={deckStyle(deck.colour)}>
        <header className="session-bar">
          <Link className="btn-icon" to={backTo} aria-label="End practice. Nothing was rescheduled.">
            <CloseIcon />
          </Link>
          {listTitle ? (
            // R-H §5.3: the list's name on a second line, 15px Secondary.
            <span className="count has-sub">
              <span className="count-main">
                Practice, {left}
                {NBSP}left
              </span>{' '}
              <span className="count-sub">{listTitle}</span>
            </span>
          ) : (
            <span className="count">
              Practice, {left}
              {NBSP}left
            </span>
          )}
          <span />
        </header>
        <div
          className="progress"
          role="progressbar"
          aria-label="Practice progress"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={index}
          aria-valuetext={`${index} done, ${left} left`}
        >
          <span style={{ width: `${((index / total) * 100).toFixed(1)}%` }} />
        </div>

        <CardPile face={face} slot={card.slot} deck={deck} revealed={revealed} layers={layers} cardKey={`${card.id}:${index}`} focusAnswer={false} />

        <div className="action-zone">
          <div className="slot">
            {/* One button in one spot, so focus stays on it from Show answer to Next card and back. */}
            <button className="btn btn-primary" type="button" onClick={tap} ref={buttonRef}>
              {revealed ? 'Next card' : 'Show answer'}
            </button>
          </div>
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {live}
        </p>
      </div>
    </div>
  );
}

function PracticeDone({ backTo, backLabel, total, onAgain }: { backTo: string; backLabel: string; total: number; onAgain: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="session-wrap">
      <div className="session">
        <main className="done is-practice">
          <h1 className="t-hero" tabIndex={-1} ref={heading}>
            <span className="mark" style={{ '--hl': 'var(--hl-done)', '--hl-alpha': 1 } as CSSProperties}>
              Practice done.
            </span>
          </h1>
          <p className="done-count">{cardsText(total)}. Nothing was rescheduled.</p>
          <div className="actions">
            <Link className="btn btn-primary" to={backTo}>
              {backLabel}
            </Link>
            <button className="btn btn-secondary" type="button" onClick={onAgain}>
              Practice again
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
