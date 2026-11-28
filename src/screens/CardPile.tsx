// The review card on its pile (plan §1, §7, §8a), shared by Review and the practice round (D77): the
// deck band, the question with its marks, and once revealed the ink rule and the answer. When the
// answer appears it takes focus (so it's read out; Practice turns this off with focusAnswer={false}, keeps
// focus on its one button and announces the answer itself, QA-7 m1), and a long question scrolls the card body (never
// the page) so the rule sits 24px from the top. A body that overflows becomes a named, focusable region.
// R-C1 (D142): the card shows its `face` (faceOf(note, slot)); a reverse card says "Reverse card" in the
// band after the deck name, so screen readers hear "Biology, Reverse card" before the question.
// R-C2 (D144, D145; mockups/r-c2-plan.md §4): a typed card, once checked, shows under the ink rule "Your answer"
// (plain text, as typed) and "Expected answer" side by side (stacked on phones), an "Also accepted: …" line when
// an Also accept entry matched, and one status line; the wrapper takes focus the way the answer does. The
// question and the cue carry ids, so the typed field can be described by them. Pass 2 (D146(1)): instead of the
// rule's smooth scroll, the body scrolls instantly by the least amount that shows Expected answer through the status.
// R-D1 (D150; mockups/r-d1-plan.md §3): Review passes `labels`, the stage row, drawn first in the body above the
// question and the same before and after the answer shows; Practice and Preview pass none.
// R-C3 (D154; mockups/r-c3-plan.md §11.6): a Cloze card's question shows its own blank as the gap (a fixed-width ink
// underline read as "blank") and the other blanks as their words; it never changes on reveal. The answer is the
// blank's words (large when short), with Extra 12px under it; the two take focus together. No band cue.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { TYPED_STATUS, isBlankAttempt, type CompareResult } from '../lib/answerCheck';
import type { CardSlot, Deck } from '../lib/db';
import { isShortAnswer, plainMarks, renderMarks } from '../lib/marks';
import type { Face } from '../lib/notes';

/** The question's id and the "Reverse card" cue's, for Review's typed field (aria-describedby). */
export const QUESTION_ID = 'rcard-question';
export const CUE_ID = 'rcard-cue';

/** A checked typed card: what was typed (never stored) and compareTyped's result (null: no status). */
export interface TypedView {
  attempt: string;
  result: CompareResult | null;
}

export function CardPile({
  face,
  slot,
  deck,
  revealed,
  layers,
  cardKey,
  focusAnswer = true,
  typed = null,
  labels = null,
}: {
  face: Face;
  slot: CardSlot;
  deck: Deck | undefined;
  revealed: boolean;
  layers: number;
  cardKey: string;
  /** Move focus to the answer when it appears (Review). Default true. */
  focusAnswer?: boolean;
  /** R-C2: a typed card after Check answer (Review only); null shows the answer as usual. */
  typed?: TypedView | null;
  /** R-D1: the stage row above the question (Review only). */
  labels?: ReactNode;
}) {
  const answerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const ruleRef = useRef<HTMLHRElement>(null);
  const [overflows, setOverflows] = useState(false);
  const phaseKey = `${cardKey}:${revealed}`;

  const isTyped = typed !== null;
  useLayoutEffect(() => {
    if (!revealed) return;
    if (focusAnswer) answerRef.current?.focus({ preventScroll: true });
    const body = bodyRef.current;
    const rule = ruleRef.current;
    const result = answerRef.current;
    if (isTyped && body && result) {
      revealTyped(body, result);
    } else if (body && rule) {
      const ruleTop = rule.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
      if (ruleTop > body.scrollTop + body.clientHeight - 24) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        body.scrollTo({ top: ruleTop - 24, behavior: reduce ? 'auto' : 'smooth' });
      }
    }
  }, [phaseKey, revealed, focusAnswer, isTyped]);

  useEffect(() => {
    const body = bodyRef.current;
    const content = contentRef.current;
    if (!body || !content || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setOverflows(body.scrollHeight > body.clientHeight + 1));
    ro.observe(body);
    ro.observe(content);
    return () => ro.disconnect();
  }, [phaseKey]);

  return (
    <main className="card-stack">
      <div className="pile">
        <span className={layers >= 2 ? 'layer l2' : 'layer l2 is-gone'} aria-hidden="true" />
        <span className={layers >= 1 ? 'layer l1' : 'layer l1 is-gone'} aria-hidden="true" />
        <article className="rcard" key={cardKey}>
          <div className="rcard-band">
            <span>{deck?.name}</span>
            {slot === 'rev' && (
              <span className="rcard-cue" id={CUE_ID}>
                <span className="sr-only">, </span>Reverse card
              </span>
            )}
          </div>
          <div className="rcard-body" ref={bodyRef} tabIndex={overflows ? 0 : undefined} role={overflows ? 'region' : undefined} aria-label={overflows ? 'Card' : undefined}>
            <div ref={contentRef}>
              {labels}
              <h1 className={plainMarks(face.prompt).trim().length > 140 ? 't-card is-long marks' : 't-card marks'} id={QUESTION_ID}>
                {renderMarks(face.prompt, 'inline', { gap: face.cloze })}
              </h1>
              {revealed && (
                <>
                  <hr className="ink-rule" ref={ruleRef} />
                  {typed ? (
                    <TypedResult face={face} typed={typed} focusable={focusAnswer} answerRef={answerRef} />
                  ) : face.cloze ? (
                    <ClozeAnswer face={face} tabIndex={focusAnswer ? -1 : undefined} answerRef={answerRef} />
                  ) : (
                    <div className={isShortAnswer(face.answer) ? 'answer marks is-short' : 'answer marks'} tabIndex={focusAnswer ? -1 : undefined} ref={answerRef}>
                      {renderMarks(face.answer)}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </article>
      </div>
    </main>
  );
}

/**
 * R-C3 §11.6: a Cloze card's answer, its blank's words (22px/500 when short), and Extra under it (17px ink-2). Preview
 * draws the same, without focus.
 */
export function ClozeAnswer({ face, tabIndex, answerRef }: { face: Face; tabIndex?: number; answerRef?: RefObject<HTMLDivElement | null> }) {
  return (
    <div className="cloze-answer" tabIndex={tabIndex} ref={answerRef}>
      <div className={isShortAnswer(face.answer) ? 'answer marks is-short' : 'answer marks'}>{renderMarks(face.answer)}</div>
      {face.extra && <div className="extra marks">{renderMarks(face.extra)}</div>}
    </div>
  );
}

/** `el`'s top in `body`'s scrolling content (0 = the top of its padding box), or null if `body` isn't its offsetParent. */
function offsetIn(el: HTMLElement, body: HTMLElement): number | null {
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== body) {
    y += node.offsetTop;
    node = node.offsetParent instanceof HTMLElement ? node.offsetParent : null;
  }
  return node === body ? y : null;
}

/**
 * UI-CRIT-19G 1 (D146(1)): after Check, the card body scrolls instantly, by the least amount, so everything from the
 * "Expected answer" label to the status (its value and "Also accepted" between) is in view with as much of the
 * body's own padding around it as fits; a block taller than the body shows its top. A block already in view doesn't
 * move anything.
 * Offsets, not rects: the result is still sliding in (answer-in's translateY), and hero.css makes the body the
 * offsetParent. Focus stays where CardPile put it (the wrapper, preventScroll).
 */
function revealTyped(body: HTMLElement, result: HTMLElement) {
  const from = result.querySelector<HTMLElement>('.typed-expected');
  const to = result.querySelector<HTMLElement>('.typed-status') ?? from;
  if (!from || !to) return;
  const top = offsetIn(from, body);
  const end = offsetIn(to, body);
  if (top === null || end === null) return;
  const bottom = end + to.offsetHeight;
  const view = body.clientHeight;
  const s = body.scrollTop;
  if (top >= s && bottom <= s + view) return;
  const cs = getComputedStyle(body);
  const padTop = parseFloat(cs.paddingTop) || 0;
  const padBottom = parseFloat(cs.paddingBottom) || 0;
  // QA-19I / CR-19J 1: least scroll; the body's paddings are kept only as far as they fit beside the block.
  const slack = view - (bottom - top);
  const target = slack < 0 ? top
    : bottom > s + view ? bottom - view + Math.min(padBottom, slack)
    : top - Math.min(padTop, slack);
  body.scrollTo({ top: Math.max(0, target), behavior: 'instant' });
}

/**
 * R-C2 (D145): the two answers and the status. Values at the expected answer's size (22px/500 when short, else
 * 17px); "Your answer" is plain text exactly as typed, or "Nothing typed". The status is never a live region: it
 * is read once with the focused wrapper. No icon, no colour, no highlighter: it describes the text only.
 */
function TypedResult({ face, typed, focusable, answerRef }: { face: Face; typed: TypedView; focusable: boolean; answerRef: RefObject<HTMLDivElement | null> }) {
  const short = isShortAnswer(face.answer);
  const blank = isBlankAttempt(typed.attempt);
  return (
    <div className="typed-result" tabIndex={focusable ? -1 : undefined} ref={answerRef}>
      <dl className="typed-sides">
        <div>
          <dt>Your answer</dt>
          <dd className={blank ? 'typed-mine is-none' : short ? 'typed-mine is-short' : 'typed-mine'}>{blank ? 'Nothing typed' : typed.attempt}</dd>
        </div>
        <div className="typed-expected">
          <dt>Expected answer</dt>
          <dd>
            <div className={short ? 'answer marks is-short' : 'answer marks'}>{renderMarks(face.answer)}</div>
            {typed.result?.via != null && <p className="typed-via">Also accepted: {typed.result.via}</p>}
          </dd>
        </div>
      </dl>
      {typed.result && <p className="typed-status">{TYPED_STATUS[typed.result.level]}</p>}
    </div>
  );
}
