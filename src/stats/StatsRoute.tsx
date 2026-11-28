// R-D2 (D159(2); mockups/r-d2-plan.md §B R15, §C1, §C7): the lazy Stats chunk's entry, #/deck/:deckId/stats/*. One
// parent for the Stats page (index) and its card lists (:group), holding the single read of the deck's history, so a
// count and the list it opens come from the same read, and neither a range switch nor opening a list reads again. It
// reads when the page opens, again when the page becomes visible, after an edit-sheet save or delete (refresh), and
// when the local day changes. Due now follows the live snapshot (computeDue, the deck page's number, R6). Nothing
// here writes.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Route, Routes, useParams } from 'react-router';
import { useApp } from '../app/context';
import { useNow, useSnapshot } from '../app/hooks';
import type { Card, Deck } from '../lib/db';
import { deckDue } from '../lib/deckRows';
import type { Snapshot } from '../lib/snapshot';
import { readDeckHistory, statsView, type DeckHistory, type StatsView } from '../lib/stats';
import { localDayKey } from '../lib/time';
import { CardListPage } from './CardListPage';
import type { ListGroup } from './copy';
import { StatsPage } from './StatsPage';
import './stats.css';

export type StatsRead =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ok'; history: DeckHistory; view: StatsView; /** When it was read: the page's "today". */ at: Date };

export interface StatsContext {
  deckId: string;
  /** The deck from the live snapshot; null once it's gone (deleted in another tab). */
  deck: Deck | null;
  /** The deck's name and colour as last seen, for the cover after it's deleted. */
  shown: Pick<Deck, 'name' | 'colour'> | null;
  snap: Snapshot | undefined;
  read: StatsRead;
  /** R6: the deck's due cards in session order, from the live snapshot; null until it's read. */
  due: Card[] | null;
  refresh: () => void;
  retry: () => void;
  /** The Stats row that opened a list, so focus goes back to it (§C4). */
  openedFrom: ListGroup | null;
  setOpenedFrom: (g: ListGroup | null) => void;
}

export default function StatsRoute() {
  const { deckId = '' } = useParams();
  const { db } = useApp();
  const now = useNow();
  const snap = useSnapshot(now);
  const today = localDayKey(now);
  const [version, setVersion] = useState(0);
  const [read, setRead] = useState<StatsRead>({ status: 'loading' });
  const [openedFrom, setOpenedFrom] = useState<ListGroup | null>(null);

  useEffect(() => {
    let alive = true;
    readDeckHistory(db, deckId).then(
      (history) => {
        if (!alive) return;
        const at = new Date();
        setRead({ status: 'ok', history, view: statsView(history, at), at });
      },
      () => {
        // A failed re-read keeps what's on screen; only a first read that fails says so.
        if (alive) setRead((r) => (r.status === 'ok' ? r : { status: 'failed' }));
      },
    );
    return () => {
      alive = false;
    };
  }, [db, deckId, today, version]);

  // Read again when the page comes back on screen (another tab may have rated or edited meanwhile).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setVersion((v) => v + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const retry = useCallback(() => {
    setRead({ status: 'loading' });
    setVersion((v) => v + 1);
  }, []);

  const deck = snap?.decks.find((d) => d.id === deckId) ?? null;
  // The cover keeps the deck's name after it's deleted (derived state: set while rendering, React's pattern).
  const [shown, setShown] = useState<Pick<Deck, 'name' | 'colour'> | null>(null);
  if (deck && (shown?.name !== deck.name || shown?.colour !== deck.colour)) setShown({ name: deck.name, colour: deck.colour });

  const due = useMemo(() => (snap && deck ? deckDue(snap, deckId, now).due : null), [snap, deck, deckId, now]);

  const ctx: StatsContext = { deckId, deck, shown, snap, read, due, refresh, retry, openedFrom, setOpenedFrom };
  return (
    <Routes>
      <Route index element={<StatsPage ctx={ctx} />} />
      <Route path=":group" element={<CardListPage ctx={ctx} />} />
    </Routes>
  );
}
