// The review's ⋯ menu, "This card" (R-A, D135; mockups/r-a-plan.md §6). The edit sheet's container: a
// scrim, the sheet with its grip on phones, a 35rem centred dialog from 48em; the review behind it is inert.
// Rows: Edit this card (after Show answer only, D120), Flag for later or Remove flag, Skip for this session,
// Set card aside, then, on fine pointers, Keyboard shortcuts. A row that saves keeps the sheet open if
// the save fails, with one red line above the rows; the review closes it when a save works.
// Set card aside stays ink: nothing is lost (red is for Delete, D125).
// R-D1 (D149, D150): a third view, 'info', opened from the label row's (i) (never from ⋯): the stage's swatch and word
// as the title, then CardInfo. It reads only; Review returns focus to (i) when it closes.
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useHoldNav } from '../app/Nav';
import { Chevron } from '../components/Icons';
import { StageSwatch } from '../components/StageBadge';
import { STAGE_WORD } from '../lib/stages';
import { CardInfo, type CardInfoFacts } from './CardInfoSheet';

export type MenuView = 'menu' | 'shortcuts' | 'info';
export type MenuAction = 'edit' | 'flag' | 'skip' | 'aside' | 'shortcuts';

/** Spoken and shown as caps; Space and the digits are the keys' own names (D135). */
const SHORTCUTS: readonly [string, string][] = [
  ['Space', 'Show answer'],
  // R-C2 (D145): a typed card's Check answer.
  ['Enter', 'Check answer'],
  ['1', 'Again'],
  ['2', 'Hard'],
  ['3', 'Good'],
  ['4', 'Easy'],
  ['Ctrl/⌘ Z', 'Undo'],
  ['Esc', 'Close a menu'],
];

function Row({ label, sub, sign, disabled, onClick }: { label: string; sub?: string; sign: 'chevron' | 'underline'; disabled: boolean; onClick: () => void }) {
  return (
    <li>
      <button className={sign === 'underline' ? 'menu-row is-action' : 'menu-row'} type="button" disabled={disabled} onClick={onClick}>
        <span className="menu-text">
          <span className="menu-label">{label}</span>
          {sub && <span className="menu-sub">{sub}</span>}
        </span>
        {sign === 'chevron' && <Chevron />}
      </button>
    </li>
  );
}

export function ReviewMenu({
  view,
  revealed,
  flagged,
  finePointer,
  error,
  busy,
  info = null,
  onAction,
  onClose,
}: {
  view: MenuView;
  /** R-D1: the card's labels and facts, for the 'info' view. */
  info?: CardInfoFacts | null;
  revealed: boolean;
  flagged: boolean;
  finePointer: boolean;
  /** A failed save's line, red, above the rows. */
  error: string | null;
  /** A save is running: every row is off. */
  busy: boolean;
  onAction: (action: MenuAction) => void;
  onClose: () => void;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useHoldNav();

  // The heading takes focus when the sheet opens and when it switches to the shortcuts.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [view]);

  // Esc closes it; Tab stays inside (everything behind it is inert), the heading before the first control.
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || !sheet.current) return;
    const items = [...sheet.current.querySelectorAll<HTMLElement>('button:not([disabled])')];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const onControl = items.some((el) => el === active);
    if (e.shiftKey && (active === first || !onControl)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !onControl)) {
      e.preventDefault();
      first.focus();
    }
  }

  let body: ReactNode;
  if (view === 'info' && info) {
    body = <CardInfo info={info} />;
  } else if (view === 'shortcuts') {
    body = (
      <div className="shortcuts">
        <dl className="shortcut-list">
          {SHORTCUTS.map(([keys, what]) => (
            <div key={keys}>
              <dt>
                <kbd className="k-cap is-inline">{keys}</kbd>
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <p className="t-secondary shortcut-note">1 to 4 work once the answer shows.</p>
      </div>
    );
  } else {
    body = (
      <>
        <ul className="menu-rows">
          {revealed && <Row label="Edit this card" sub="Fix the front or back." sign="chevron" disabled={busy} onClick={() => onAction('edit')} />}
          {flagged ? (
            <Row label="Remove flag" sub="This card is flagged." sign="underline" disabled={busy} onClick={() => onAction('flag')} />
          ) : (
            <Row label="Flag for later" sub="Marks it on its deck page." sign="underline" disabled={busy} onClick={() => onAction('flag')} />
          )}
          <Row label="Skip for this session" sub="It stays due for next time." sign="underline" disabled={busy} onClick={() => onAction('skip')} />
          <Row label="Set card aside" sub="It stops coming up until you bring it back." sign="underline" disabled={busy} onClick={() => onAction('aside')} />
        </ul>
        {finePointer && (
          <ul className="menu-rows is-extra">
            <Row label="Keyboard shortcuts" sign="chevron" disabled={busy} onClick={() => onAction('shortcuts')} />
          </ul>
        )}
      </>
    );
  }

  const title = view === 'info' && info ? STAGE_WORD[info.stage] : view === 'shortcuts' ? 'Keyboard shortcuts' : 'This card';
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className={view === 'info' ? 'sheet review-menu is-info' : 'sheet review-menu'} ref={sheet} role="dialog" aria-modal="true" aria-labelledby="menu-title" onKeyDown={onKeyDown}>
        <span className="grip" aria-hidden="true" />
        <div className="sheet-head">
          {view === 'info' && info ? (
            <div className="info-head">
              <StageSwatch stage={info.stage} />
              <h2 className="t-title" id="menu-title" ref={titleRef} tabIndex={-1}>
                {title}
              </h2>
            </div>
          ) : (
            <h2 className="t-title" id="menu-title" ref={titleRef} tabIndex={-1}>
              {title}
            </h2>
          )}
          <button className="btn-text" type="button" onClick={onClose} disabled={busy}>
            Close
          </button>
        </div>
        {/* One block, so the empty status line adds no gap (it stays in the DOM for aria-live). */}
        <div className="menu-body">
          {view === 'menu' && (
            <p className={error ? 'status is-error' : 'status'} role="status" aria-live="polite">
              {error}
            </p>
          )}
          {body}
        </div>
      </div>
    </>
  );
}
