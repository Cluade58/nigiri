// The Decks tab (D68, plan §5): every deck in Today's order, and New deck. While decks exist there's no
// filled button here; with none, one way forward.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useNow, useSnapshot } from '../app/hooks';
import { PlusIcon } from '../components/Icons';
import { DeckRows } from '../components/Tiles';
import { deckRowsOf } from '../lib/deckRows';
import { useArrivalFocus } from './useArrivalFocus';
import { useTitle } from './useTitle';

export function Decks() {
  useTitle('Decks');
  const now = useNow();
  const snap = useSnapshot(now);
  const rows = useMemo(() => (snap ? deckRowsOf(snap, now) : null), [snap, now]);
  const heading = useRef<HTMLHeadingElement>(null);
  useArrivalFocus(heading, rows !== null);
  const deletedLine = useDeletedLine(rows !== null);

  if (!rows) return <div className="booting" aria-busy="true" />;
  if (rows.length === 0) {
    return (
      <main className="screen decks-screen">
        <div className="empty">
          {deletedLine}
          <h1 className="t-hero" ref={heading} tabIndex={-1}>
            Make your first deck
          </h1>
          <p className="t-secondary">One for each class or unit.</p>
          <div className="study-row">
            <Link className="btn btn-primary btn-wide is-add" to="/new-deck">
              <PlusIcon />
              New deck
            </Link>
          </div>
        </div>
      </main>
    );
  }
  return (
    <main className="screen decks-screen">
      <header className="top">
        <h1 ref={heading} tabIndex={-1}>
          Decks
        </h1>
        <Link className="btn btn-secondary btn-compact" to="/new-deck">
          <PlusIcon />
          New deck
        </Link>
      </header>
      {deletedLine}
      <DeckRows rows={rows} stages />
    </main>
  );
}

/**
 * v3 A2: after Delete deck, one polite line at the top, "Deleted AP Bio unit 4." (focus is on the
 * heading). Its words are set just after the list is on screen, so the live region announces them. The note is
 * taken off the history entry, so a reload or a later visit doesn't say it again.
 */
function useDeletedLine(ready: boolean) {
  const location = useLocation();
  const [deleted] = useState<string | null>(() => {
    const st = location.state as { deleted?: unknown } | null;
    return typeof st?.deleted === 'string' ? st.deleted : null;
  });
  const [said, setSaid] = useState('');
  useEffect(() => {
    if (deleted === null || !ready) return;
    try {
      const h = window.history.state as { usr?: unknown } | null;
      if (h && h.usr) window.history.replaceState({ ...h, usr: undefined }, '');
    } catch {
      // the line may show again after a reload; nothing else depends on it
    }
    const t = window.setTimeout(() => setSaid(`Deleted ${deleted}.`), 100);
    return () => window.clearTimeout(t);
  }, [deleted, ready]);
  return (
    <p className={said ? 'status deleted-line' : 'status'} role="status">
      {said}
    </p>
  );
}
