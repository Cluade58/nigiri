// Preview (R-B §3): the card as a review shows it with the answer out (deck band, question, ink rule,
// answer), in the sheet (a 35rem dialog from 48em), without the pile's layers or its lift, draw and
// answer animations. An empty side says so in its place, in ink-2, not red. With no deck picked yet the
// band is Rules with "No deck chosen yet". The heading takes focus; Close, a scrim tap and Escape close
// it, and the caller puts the caret back in the same tap (iOS only reopens the keyboard from a tap).
// R-C3 (D154; mockups/r-c3-plan.md §11.5): a front with a blank previews every card it makes, in number order, in one
// list that scrolls (each card at its full height): the question with its gap, the ink rule, the blank's words and
// Extra. "3 cards, one for each blank." under the head from 2 cards. Markup that won't save previews nothing: "Can't
// preview: " and the Save line's reason in place of the cards. No motion.
import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { useHoldNav } from '../app/Nav';
import { deckStyle } from '../components/deckStyle';
import { blanksOf, previewLine } from '../lib/cloze';
import type { Deck } from '../lib/db';
import { isShortAnswer, plainMarks, renderMarks } from '../lib/marks';
import { faceOf } from '../lib/notes';
import { ClozeAnswer } from './CardPile';

export function PreviewSheet({ front, back, deck, onClose }: { front: string; back: string; deck: Pick<Deck, 'name' | 'colour'> | undefined; onClose: () => void }) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useHoldNav();
  useLayoutEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || !sheet.current) return;
    // Tab stays inside: Close, and the card when it scrolls.
    const items = [...sheet.current.querySelectorAll<HTMLElement>('button, [tabindex="0"]')];
    if (items.length === 0) return;
    const i = items.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : i === -1 || i === items.length - 1 ? 0 : i + 1;
    items[next].focus();
  }

  const f = front.trim();
  const b = back.trim();
  const parse = blanksOf(f);
  const band = (
    <div className={deck ? 'rcard-band' : 'rcard-band is-none'}>
      <span>{deck ? deck.name : 'No deck chosen yet'}</span>
    </div>
  );
  if (parse.starts > 0) {
    const numbers = parse.blanks.map((x) => x.n).sort((x, y) => x - y);
    const ok = parse.problem === null && numbers.length > 0;
    return (
      <>
        <div className="scrim" onClick={onClose} />
        <div className="sheet preview-sheet" ref={sheet} role="dialog" aria-modal="true" aria-labelledby="preview-title" onKeyDown={onKeyDown}>
          <span className="grip" aria-hidden="true" />
          <div className="sheet-head">
            <h2 className="t-title" id="preview-title" ref={titleRef} tabIndex={-1}>
              Preview
            </h2>
            <button className="btn-text" type="button" onClick={onClose}>
              Close
            </button>
          </div>
          {!ok ? (
            <p className="preview-refused">{previewLine(parse.problem!)}</p>
          ) : (
            <>
              {numbers.length > 1 && <p className="preview-count">{numbers.length} cards, one for each blank.</p>}
              {/* QA-20A D2: the scroller is the region, so the <ol> keeps its list semantics ("list, 3 items"); the
                  explicit role keeps it in Safari, which drops a list styled with list-style: none. */}
              <div className="preview-scroll" tabIndex={0} role="region" aria-label="Cards">
                <ol className="preview-list" role="list">
                  {numbers.map((n) => {
                    const face = faceOf({ front: f, back: b }, `c${n}`);
                    return (
                      <li key={n}>
                        <article className="rcard is-preview" style={deckStyle(deck?.colour)}>
                          {band}
                          <div className="rcard-body">
                            <div className={plainMarks(face.prompt).length > 140 ? 't-card is-long marks' : 't-card marks'}>{renderMarks(face.prompt, 'inline', { gap: true })}</div>
                            <hr className="ink-rule" />
                            <ClozeAnswer face={face} />
                          </div>
                        </article>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </>
          )}
        </div>
      </>
    );
  }
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet preview-sheet" ref={sheet} role="dialog" aria-modal="true" aria-labelledby="preview-title" onKeyDown={onKeyDown}>
        <span className="grip" aria-hidden="true" />
        <div className="sheet-head">
          <h2 className="t-title" id="preview-title" ref={titleRef} tabIndex={-1}>
            Preview
          </h2>
          <button className="btn-text" type="button" onClick={onClose}>
            Close
          </button>
        </div>
        <article className="rcard is-preview" style={deckStyle(deck?.colour)}>
          <div className={deck ? 'rcard-band' : 'rcard-band is-none'}>
            <span>{deck ? deck.name : 'No deck chosen yet'}</span>
          </div>
          <div className="rcard-body" tabIndex={0} role="region" aria-label="Card">
            {f ? (
              <div className={plainMarks(f).length > 140 ? 't-card is-long marks' : 't-card marks'}>{renderMarks(f, 'inline')}</div>
            ) : (
              <p className="preview-empty">The front is empty.</p>
            )}
            <hr className="ink-rule" />
            {b ? <div className={isShortAnswer(b) ? 'answer marks is-short' : 'answer marks'}>{renderMarks(b)}</div> : <p className="preview-empty">The back is empty.</p>}
          </div>
        </article>
      </div>
    </>
  );
}
