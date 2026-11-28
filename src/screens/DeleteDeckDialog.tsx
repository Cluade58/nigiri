// The delete-deck dialog (v3 A2, D119; LS-6). A native modal dialog, drawn as the sheet on phones and
// the centred dialog from 48em, like Restore's confirm. Focus starts on Cancel; Escape and the scrim
// cancel. What it lists was read when it opened. No blame words and no XP preview: XP is counted from
// what's saved, so it can go either way. Export backup works from here, with the same lines as Settings.
// The delete is one transaction; a double tap deletes once; a failure keeps the dialog and every record.
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { useApp } from '../app/context';
import { cards as cardsText } from '../lib/copy';
import { clearDraft } from '../lib/draft';
import { exportFailedLine, exportToFile } from '../lib/exportFile';
import { deleteDeck, type DeckDeleteFacts } from '../lib/saves';
import { clearSessionFor } from '../lib/session';
import { testOnLine } from '../lib/testCopy';

export const DELETE_FAILED = 'Not deleted. Nothing changed. Tap Delete deck again.';

/** "12 cards and their review history", "1 card and its review history", or the empty deck's line. */
export function deletesLine(n: number): string {
  if (n === 0) return 'the deck, which has no cards yet';
  return `${cardsText(n)} and ${n === 1 ? 'its' : 'their'} review history`;
}

type ExportLine = { ok: true; name: string } | { ok: false; text: string } | null;

export function DeleteDeckDialog({
  deckId,
  facts,
  onCancel,
  onDeleting,
  onDeleted,
}: {
  deckId: string;
  facts: DeckDeleteFacts;
  onCancel: () => void;
  /** The delete is starting (true) or failed (false), so the screen behind doesn't leave on its own. */
  onDeleting: (on: boolean) => void;
  onDeleted: () => void;
}) {
  const { db } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState<'export' | 'delete' | null>(null);
  /** Set in the same tick as the tap, so a double tap on Delete deck deletes once (CR-1 M4). */
  const busyRef = useRef(false);
  const [exported, setExported] = useState<ExportLine>(null);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    cancelRef.current?.focus();
    return () => {
      if (d?.open) d.close();
    };
  }, []);

  // After a failed delete, focus goes back to Delete deck: the line under it says to tap it again.
  useEffect(() => {
    if (busy === null && error) deleteRef.current?.focus();
  }, [busy, error]);

  async function exportNow() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy('export');
    setExported(null);
    setError('');
    try {
      setExported({ ok: true, name: await exportToFile(db) });
    } catch (err) {
      setExported({ ok: false, text: exportFailedLine(err) });
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  async function remove() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy('delete');
    setError('');
    onDeleting(true);
    try {
      // 'missing' (deleted in another tab meanwhile) ends the same way: the deck is gone.
      await deleteDeck(db, deckId);
    } catch {
      onDeleting(false);
      setError(DELETE_FAILED);
      busyRef.current = false;
      setBusy(null);
      return;
    }
    clearDraft(deckId);
    // R-A (D133): that deck's session in progress can't be continued.
    clearSessionFor(deckId);
    onDeleted(); // the guard stays on: this screen is leaving
  }

  function cancel() {
    if (busyRef.current) return;
    onCancel();
  }

  // The scrim: a click on the backdrop lands on the dialog element itself, outside its box.
  function onClick(e: MouseEvent<HTMLDialogElement>) {
    if (e.target !== e.currentTarget) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) cancel();
  }

  return (
    <dialog
      ref={ref}
      className="sheet confirm delete-deck"
      role="alertdialog"
      aria-labelledby="del-title"
      aria-describedby="del-body"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      onClick={onClick}
    >
      <h2 className="t-title" id="del-title">
        Delete {facts.name}?
      </h2>
      <div id="del-body" className="del-body">
        <p>This deletes:</p>
        <ul className="del-list">
          <li>{deletesLine(facts.cards)}</li>
          {facts.testDate && <li>{testOnLine(facts.testDate)}</li>}
        </ul>
        <p>Your XP, level, streak and days studied are counted from what's saved, so they can change. Your other decks stay as they are.</p>
        <p>This can't be undone. To keep a copy, export a backup first.</p>
      </div>
      <div className="del-export">
        <button className="btn btn-secondary" type="button" onClick={() => void exportNow()} disabled={busy !== null}>
          Export backup
        </button>
        <p className={exported?.ok === false ? 'status is-error' : 'status'} role="status">
          {exported?.ok ? (
            <>
              Exported. Look for <span className="file-name">{exported.name}</span> in your downloads.
            </>
          ) : (
            exported?.text
          )}
        </p>
      </div>
      <div className="del-actions">
        <div className="del-go">
          {/* UI-CRIT-12: words in the error colour and a border, never the filled block (D39e). */}
          <button className="btn btn-secondary is-danger" type="button" ref={deleteRef} onClick={() => void remove()} disabled={busy !== null}>
            Delete deck
          </button>
          <p className={error ? 'status is-error' : 'status'} role="status" aria-live="polite">
            {error}
          </p>
        </div>
        <button className="btn-text" type="button" ref={cancelRef} onClick={cancel} disabled={busy !== null}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}
