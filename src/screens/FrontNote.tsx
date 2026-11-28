// The one note under Front (R-B §4, D137): the same question already saved ("Biology already has this
// front." with Show it on Add card), or else the multi-part tip with Hide tip. A fact, never red, never
// stops Save. The container is a polite status, always in the page, and Front's description points at it.
import { useRef, type MouseEvent, type Ref } from 'react';
import { deckStyle } from '../components/deckStyle';
import type { Deck } from '../lib/db';
import { duplicateLine, tipLine } from '../lib/quality';

export type Note = { kind: 'duplicate'; deck: Pick<Deck, 'name' | 'colour'> } | { kind: 'tip'; questions: number } | null;

export function FrontNote({
  id,
  note,
  onShowIt,
  showItRef,
  onHideTip,
}: {
  id: string;
  note: Note;
  /** Add card only: opens the saved card in the edit sheet. */
  onShowIt?: (button: HTMLButtonElement) => void;
  showItRef?: Ref<HTMLButtonElement>;
  /** `fromKeyboard`: no pointer pressed it, so focus moves on to Back. */
  onHideTip: (fromKeyboard: boolean) => void;
}) {
  const pointer = useRef(false);
  return (
    <div className="front-note" id={id} role="status">
      {note?.kind === 'duplicate' && (
        <p className="dup-line" style={deckStyle(note.deck.colour)}>
          <span className="swatch is-small" aria-hidden="true" />
          <span className="dup-text">{duplicateLine(note.deck)}</span>
          {onShowIt && (
            <button className="btn-text dup-show" type="button" ref={showItRef} onClick={(e: MouseEvent<HTMLButtonElement>) => onShowIt(e.currentTarget)}>
              Show it
            </button>
          )}
        </p>
      )}
      {note?.kind === 'tip' && (
        <p className="tip-line">
          <span>{tipLine(note.questions)}</span>{' '}
          <button
            className="btn-text tip-hide"
            type="button"
            onPointerDown={(e) => {
              // Hide keeps the caret where it was (D138).
              e.preventDefault();
              pointer.current = true;
            }}
            onClick={() => {
              onHideTip(!pointer.current);
              pointer.current = false;
            }}
          >
            Hide tip
          </button>
        </p>
      )}
    </div>
  );
}
