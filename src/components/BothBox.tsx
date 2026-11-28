// R-C1 (D142, UI-19C): the Both directions checkbox. Add card and the deck-mode edit sheet show it with its
// helper under Back's format hint; Paste a list shows it once, in step 2's sticky zone, with the helper for
// screen readers only. A checkbox (not a switch), like Paste a list's Add boxes, and ≥48px tall.
// Ticked: the deck's highlighter fill, a 2px pen border and the ink check (app.css's .add-box); with no deck
// picked yet (`noDeck`), an ink fill and a page-coloured check.
// R-C2 (D145, UI-19D; mockups/r-c2-plan.md §3): Type the answer, a second checkbox with the same markup 12px
// under Both directions' helper, and its Also accept fields, shown only while it's ticked, inside its group.
// R-C2 pass 3 (D146(6), CR-19J 2): a hidden list over 10 lines puts its line under the box that hides it; focus
// moves there (or to the field on screen) only once that line is drawn, and the line scrolls into view.
import { useCallback, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type Ref, type RefObject } from 'react';
import type { AcceptError, AcceptSide } from '../lib/answerCheck';
import { MAX_ACCEPT } from '../lib/db';
import { BoxCheck } from './Icons';

export const BOTH_LABEL = 'Both directions';
// R-C3 (D153, §11.8): "usually": with a test near, the share can bring a reverse card in on its forward card's day.
export const BOTH_HELP = 'Also makes a reverse card: it shows the back and asks for the front. It usually starts on a later day.';
/**
 * UI-CRIT-19E 1 (D143(5)): the edit sheet's helper, chosen from the state when the sheet opened (it doesn't
 * change while the box is ticked): a card with no reverse card yet, and one that has it.
 */
export const BOTH_HELP_ADD_REVERSE = 'Also makes a reverse card: it shows the back and asks for the front. It starts as a new card.';
export const BOTH_HELP_HAS_REVERSE = 'The reverse card shows the back and asks for the front. Turn this off and save to delete it.';

/** R-C2 (D145): the second box, its helper, and the deck page and Added this time tag. */
export const TYPE_LABEL = 'Type the answer';
export const TYPE_HELP = "In reviews, you type your answer first, then compare it with the card's answer.";

/** One checkbox with its helper: Both directions and Type the answer share it (BothBox's markup and CSS). */
function BoxField({
  id,
  label,
  help,
  checked,
  onChange,
  noDeck,
  helper,
  disabled,
  className,
  inputRef,
  error = null,
  children,
}: {
  id: string;
  label: string;
  help: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  noDeck: boolean;
  helper: 'shown' | 'sr';
  disabled: boolean;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
  /** A red line under the helper (the box gets aria-invalid and is described by it). */
  error?: string | null;
  children?: ReactNode;
}) {
  const helpId = `${id}-help`;
  const errId = `${id}-error`;
  return (
    <div className={['both-field', className].filter(Boolean).join(' ')}>
      <label className={noDeck ? 'add-box both-box no-deck' : 'add-box both-box'}>
        <input
          ref={inputRef}
          type="checkbox"
          id={id}
          checked={checked}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${errId} ${helpId}` : helpId}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="box" aria-hidden="true">
          <BoxCheck />
        </span>
        <span className="add-word">{label}</span>
      </label>
      <p className={helper === 'shown' ? 'helper both-help' : 'sr-only'} id={helpId}>
        {help}
      </p>
      {error && (
        <p className="field-error box-error" id={errId}>
          {error}
        </p>
      )}
      {children}
    </div>
  );
}

export function BothBox({
  id,
  checked,
  onChange,
  noDeck = false,
  helper = 'shown',
  disabled = false,
  className,
  inputRef,
  help = BOTH_HELP,
  hiddenError = null,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  noDeck?: boolean;
  /** 'shown' under the box (Add card, the edit sheet), or 'sr' (Paste a list's zone: no room for it). */
  helper?: 'shown' | 'sr';
  disabled?: boolean;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
  /** The helper's words: BOTH_HELP on Add card and Paste a list; the edit sheet picks its own when it opens. */
  help?: string;
  /**
   * D146(6): the line count of Also accept for Front when this box (unticked) is all that hides it (Type the answer
   * ticked) and it has more than 10 lines: the save stopped and the line under the box says so.
   */
  hiddenError?: number | null;
}) {
  return (
    <BoxField
      id={id}
      label={BOTH_LABEL}
      help={help}
      checked={checked}
      onChange={onChange}
      noDeck={noDeck}
      helper={helper}
      disabled={disabled}
      className={className}
      inputRef={inputRef}
      error={hiddenError === null ? null : hiddenFrontLine(hiddenError)}
    />
  );
}

/**
 * R-C2: Type the answer, with its Also accept fields (`children`) inside its group while it's ticked. D146(4):
 * `hiddenError`, the line count of a list it hides (unticked) that has more than 10 lines: the save stopped and
 * the line under the box says so.
 */
export function TypeBox({
  id,
  checked,
  onChange,
  noDeck = false,
  disabled = false,
  inputRef,
  hiddenError = null,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  noDeck?: boolean;
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  hiddenError?: number | null;
  children?: ReactNode;
}) {
  return (
    <BoxField
      id={id}
      label={TYPE_LABEL}
      help={TYPE_HELP}
      checked={checked}
      onChange={onChange}
      noDeck={noDeck}
      helper="shown"
      disabled={disabled}
      className="type-field"
      inputRef={inputRef}
      error={hiddenError === null ? null : hiddenAcceptLine(hiddenError)}
    >
      {checked ? children : null}
    </BoxField>
  );
}

/**
 * UI-19D: ticking either box leaves its top exactly where it was. `hold(box)` just before the change records
 * where the box is; after the next commit (fields shown or hidden below it), the nearest scrolling ancestor (the
 * page, or a sheet that scrolls) moves by however far the box moved. Where nothing can scroll (a sheet that
 * fits), the box moves with its sheet.
 */
export function useHoldTop(): (el: HTMLElement | null) => void {
  const held = useRef<{ el: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const h = held.current;
    if (!h) return;
    held.current = null;
    if (!h.el.isConnected) return;
    const delta = h.el.getBoundingClientRect().top - h.top;
    if (Math.abs(delta) < 0.5) return;
    let box: HTMLElement | null = h.el.parentElement;
    while (box && box !== document.body && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    if (box && box !== document.body) box.scrollTop += delta;
    else window.scrollBy(0, delta);
  });
  return useCallback((el: HTMLElement | null) => {
    held.current = el ? { el, top: el.getBoundingClientRect().top } : null;
  }, []);
}

/** Text boxes grow to fit (the CSS caps an Also accept field at 5 lines; it scrolls past that). */
export function growToFit(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
}

/** "Up to 10 lines. This has 12." under the field that has too many (D145). */
export const acceptErrorLine = (count: number): string => `Up to ${MAX_ACCEPT} lines. This has ${count}.`;

/** D146(4): under an unticked Type the answer box whose hidden list has too many lines. */
export const hiddenAcceptLine = (count: number): string => `Also accept has ${count} lines. Up to ${MAX_ACCEPT}. Tick ${TYPE_LABEL} to change it.`;

/** D146(6): under an unticked Both directions box whose hidden Front list (Type the answer ticked) has too many lines. */
export const hiddenFrontLine = (count: number): string => `Also accept for Front has ${count} lines. Up to ${MAX_ACCEPT}. Tick ${BOTH_LABEL} to change it.`;

/** Where an AcceptError's line is drawn: the ids each screen gives Both directions, Type the answer and AcceptFields. */
export interface AcceptErrorPlaces {
  both: { id: string; ref: RefObject<HTMLInputElement | null> };
  type: { id: string; ref: RefObject<HTMLInputElement | null> };
  /** AcceptFields' `idPrefix`, and its two fields. */
  fields: { idPrefix: string; back: RefObject<HTMLTextAreaElement | null>; front: RefObject<HTMLTextAreaElement | null> };
}

/**
 * CR-19J 2: a save stopped on an Also accept list. Call the returned `arm()` just before setting the error: once the
 * error line has been drawn (so aria-describedby already names it), focus moves to its field or box without
 * scrolling, then the line is scrolled into view by the nearest amount (the page's or the sheet's scroll-padding
 * keeps it clear of the sticky zone or footer). Call the hook after the screen's other layout effects.
 */
export function useRevealAcceptError(error: AcceptError | null, places: AcceptErrorPlaces): () => void {
  const armed = useRef(false);
  useLayoutEffect(() => {
    if (!armed.current || !error) return;
    armed.current = false;
    const [el, lineId] =
      error.hidden === 'type'
        ? [places.type.ref.current, `${places.type.id}-error`]
        : error.hidden === 'both'
          ? [places.both.ref.current, `${places.both.id}-error`]
          : [places.fields[error.side].current, `${places.fields.idPrefix}-${error.side}-error`];
    el?.focus({ preventScroll: true });
    document.getElementById(lineId)?.scrollIntoView({ block: 'nearest' });
  }, [error, places]);
  return useCallback(() => {
    armed.current = true;
  }, []);
}

/**
 * R-C2 (D145): "Also accept for Back", and "Also accept for Front" when the card has a reverse card. Each an
 * auto-growing textarea (one line 52px, up to 5 lines, 17px): Enter makes a new line, Ctrl/⌘+Enter saves
 * (`onKeyDown`). One helper after the last field, which every field is described by. More than 10 lines: the
 * caller sets `error` on that field (aria-invalid, a red line under it) and moves focus there.
 * `indented`: inside Type the answer's group (34px, the box's text); the review-mode edit sheet has no box.
 */
export function AcceptFields({
  idPrefix,
  back,
  front,
  showFront,
  onChange,
  error,
  backRef,
  frontRef,
  onFocusChange,
  onKeyDown,
  indented = true,
  disabled = false,
}: {
  idPrefix: string;
  back: string;
  front: string;
  showFront: boolean;
  onChange: (side: AcceptSide, text: string) => void;
  error: AcceptError | null;
  backRef: RefObject<HTMLTextAreaElement | null>;
  frontRef: RefObject<HTMLTextAreaElement | null>;
  /** True while one of the fields has focus (the format bar's Bold and List turn off: plain lines). */
  onFocusChange: (focused: boolean) => void;
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  indented?: boolean;
  disabled?: boolean;
}) {
  const helpId = `${idPrefix}-help`;
  const sides: AcceptSide[] = showFront ? ['back', 'front'] : ['back'];
  useLayoutEffect(() => {
    growToFit(backRef.current);
    growToFit(frontRef.current);
  }, [back, front, showFront, backRef, frontRef]);
  // A blur straight into the other field is still "in an Also accept field": the focus check waits a frame.
  const frame = useRef(0);
  const focusOut = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const a = document.activeElement;
      onFocusChange(a === backRef.current || a === frontRef.current);
    });
  };
  return (
    <div className={indented ? 'accept-group' : 'accept-group is-flat'}>
      {sides.map((side) => {
        const id = `${idPrefix}-${side}`;
        const errId = `${id}-error`;
        const bad = error !== null && error.side === side && !error.hidden;
        return (
          <div className="field accept-field" key={side}>
            <label htmlFor={id}>{side === 'back' ? 'Also accept for Back' : 'Also accept for Front'}</label>
            <textarea
              ref={side === 'back' ? backRef : frontRef}
              className="input accept-input"
              id={id}
              rows={1}
              value={side === 'back' ? back : front}
              disabled={disabled}
              aria-invalid={bad || undefined}
              aria-describedby={bad ? `${errId} ${helpId}` : helpId}
              onFocus={() => {
                cancelAnimationFrame(frame.current);
                onFocusChange(true);
              }}
              onBlur={focusOut}
              onKeyDown={onKeyDown}
              onChange={(e) => {
                onChange(side, e.target.value);
                growToFit(e.target);
              }}
            />
            {bad && (
              <p className="field-error" id={errId}>
                {acceptErrorLine(error!.count)}
              </p>
            )}
          </div>
        );
      })}
      <p className="helper accept-help" id={helpId}>
        {showFront ? `Other ways to write it, one per line. Up to ${MAX_ACCEPT} each.` : `Other ways to write it, one per line. Up to ${MAX_ACCEPT}.`}
      </p>
    </div>
  );
}
