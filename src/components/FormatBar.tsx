// The format bar (R-B §3, D138): Bold and List, and on Add card Preview, in the sticky zone above Save
// card (and in the edit sheet above Save changes, without Preview). It acts on the field that had focus
// last (Front to start with). A tap keeps the field's focus, caret and keyboard (pointerdown is
// prevented); a press from the keyboard or a screen reader acts on that field and puts focus back there
// with the new selection. Each edit goes through the browser's own text editing where it can, so the
// browser's undo takes it back. Bold and List show their on state (aria-pressed); a hidden polite line
// says what changed. The marks stay text; nothing here renders HTML.
// R-C2 (D145): `plain` while an Also accept field has focus (its lines are plain text): Bold and List are
// aria-disabled and do nothing; Preview stays.
// R-C3 (D154; mockups/r-c3-plan.md §1, §11.1): Make blank, a fourth key after Bold and List, acts on Front only.
// Pressed while the caret or selection is inside (or exactly over) one blank: pressing removes that blank and keeps
// its words selected. Otherwise it wraps the selection (src/lib/cloze.ts's makeBlank) and leaves the words selected
// inside the markup. A refusal changes nothing and goes to the screen's status line (blanks.onRefuse); a keyboard
// press then puts focus back on Front, a pointer press leaves it where it was. No keyboard shortcut (D154(2)). Bold
// refuses too when its selection touches a blank. A bar with the key is "has-blank" (its phone fit, D154(1)).
// R-C3 pass 2 (D155(1), QA-20A D1): Make blank always works on Front's own selection, which a textarea keeps while
// it's unfocused, whatever field had focus last: from the keyboard, Tab passes Back/Extra on the way to the key.
// Its pressed state follows Front's selection too. "Blanks go in Front" only when Front has nothing selected (and
// no caret in a blank) while Back/Extra, the field focused last (D156(3)), holds a selection. Bold and List still act
// on the field focused last.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type Ref, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { blankAt, makeBlank, touchesBlank, type KeyRefusal } from '../lib/cloze';
import { boldActive, listActive, listEnter, toggleBold, toggleList, type TextState } from '../lib/formatting';
import { BlankIcon, BoldIcon, ListIcon, PreviewIcon } from './Icons';

export type Field = 'front' | 'back';

const stateOf = (el: HTMLTextAreaElement): TextState => ({ value: el.value, start: el.selectionStart, end: el.selectionEnd });

/**
 * Puts `next` into the field: the smallest changed stretch is replaced with the browser's insertText (so
 * Ctrl/⌘+Z undoes it, and React hears an ordinary input), falling back to setting the value when that
 * isn't offered. Then the new selection. The field takes focus first.
 */
export function applyEdit(el: HTMLTextAreaElement, next: TextState, setValue: (value: string) => void): void {
  if (document.activeElement !== el) el.focus({ preventScroll: true });
  const old = el.value;
  if (old !== next.value) {
    let a = 0;
    while (a < old.length && a < next.value.length && old[a] === next.value[a]) a += 1;
    let b = 0;
    while (b < old.length - a && b < next.value.length - a && old[old.length - 1 - b] === next.value[next.value.length - 1 - b]) b += 1;
    const insert = next.value.slice(a, next.value.length - b);
    let ok: boolean;
    try {
      el.setSelectionRange(a, old.length - b);
      ok = insert ? document.execCommand('insertText', false, insert) : document.execCommand('delete');
    } catch {
      ok = false;
    }
    if (!ok || el.value !== next.value) flushSync(() => setValue(next.value));
  }
  el.setSelectionRange(next.start, next.end);
}

/** Enter while an input method is composing (isComposing, or the 229 key code some keyboards send). */
export const isComposing = (e: KeyboardEvent): boolean => e.nativeEvent.isComposing || e.keyCode === 229;

/** Ctrl+Enter or ⌘+Enter. */
export const isSaveChord = (e: KeyboardEvent): boolean => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.altKey;

/** R-C3: what Make blank needs from its screen. */
export interface BlankOptions {
  /**
   * Numbers a new blank must go above, besides the field's own: the edit sheet's stored slots and every number this
   * edit has used (cloze.ts's sheetReserve). Add card has none (D155(2)).
   */
  reserved?: () => Iterable<number>;
  /** A press that changed nothing: the screen shows KEY_LINE[reason] (ink) in its status line. */
  onRefuse: (reason: KeyRefusal) => void;
  /** Any bar press (the key line clears then). */
  onPress?: () => void;
  /** The edit sheet on a Cloze card: Back is always Extra, so the spoken lines don't mention it. */
  extraAlways?: boolean;
}

type Kind = 'bold' | 'list' | 'blank';

export interface Formatting {
  /** The field Bold and List act on: the one that had focus last. Make blank always acts on Front. */
  last: RefObject<Field>;
  on: { bold: boolean; list: boolean; blank: boolean };
  live: string;
  /** R-C3: fromKeyboard is a press from the keyboard or a screen reader (click detail 0): focus returns to Front after a refusal. */
  press: (kind: Kind, fromKeyboard?: boolean) => void;
  /** Enter on a list line: carries the list on, or ends it on an empty "- ". True when it handled the key. */
  listKey: (e: KeyboardEvent<HTMLTextAreaElement>, field: Field) => boolean;
}

/** The bar's state for two fields. `setValue` must set that field's React state. `blanks` (R-C3): Make blank's needs. */
export function useFormatting(
  front: RefObject<HTMLTextAreaElement | null>,
  back: RefObject<HTMLTextAreaElement | null>,
  setValue: (field: Field, value: string) => void,
  blanks?: BlankOptions,
): Formatting {
  const last = useRef<Field>('front');
  const setter = useRef(setValue);
  const blankOpts = useRef(blanks);
  useLayoutEffect(() => {
    setter.current = setValue;
    blankOpts.current = blanks;
  });
  const [on, setOn] = useState({ bold: false, list: false, blank: false });
  const [live, setLive] = useState('');

  const fieldOf = useCallback((f: Field) => (f === 'front' ? front.current : back.current), [front, back]);

  const recompute = useCallback(() => {
    const el = fieldOf(last.current);
    if (!el) return;
    const s = stateOf(el);
    // D155(1): Make blank's pressed state is Front's, wherever focus is (Tab reaches the key through Back/Extra).
    const f = front.current;
    const next = { bold: boldActive(s), list: listActive(s), blank: !!blankOpts.current && !!f && blankAt(stateOf(f)) !== null };
    setOn((cur) => (cur.bold === next.bold && cur.list === next.list && cur.blank === next.blank ? cur : next));
  }, [fieldOf, front]);

  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      if (e.target === front.current) last.current = 'front';
      else if (e.target === back.current) last.current = 'back';
      else return;
      recompute();
    };
    const onAny = () => recompute();
    document.addEventListener('focusin', onFocus);
    document.addEventListener('selectionchange', onAny);
    document.addEventListener('input', onAny);
    document.addEventListener('keyup', onAny);
    document.addEventListener('pointerup', onAny);
    const id = requestAnimationFrame(onAny);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('selectionchange', onAny);
      document.removeEventListener('input', onAny);
      document.removeEventListener('keyup', onAny);
      document.removeEventListener('pointerup', onAny);
    };
  }, [front, back, recompute]);

  /** A repeat of the same words still changes the line, so it's read again. */
  const announce = useCallback((text: string) => {
    if (text) setLive((cur) => (cur === text ? `${text}\u00A0` : text));
  }, []);

  const press = useCallback(
    (kind: Kind, fromKeyboard = false) => {
      const opts = blankOpts.current;
      opts?.onPress?.();
      const field = last.current;
      const el = fieldOf(field);
      if (!el) return;
      const s = stateOf(el);
      /** R-C3 §11.4: nothing changes; a keyboard press puts focus back on Front, a pointer press leaves it. */
      const refuse = (reason: KeyRefusal) => {
        opts?.onRefuse(reason);
        if (fromKeyboard) front.current?.focus({ preventScroll: true });
      };
      if (kind === 'blank') {
        // D155(1): Front's kept selection, whichever field had focus last. applyEdit puts focus back on Front with
        // the words selected (a keyboard press arrives from the bar, a tap may come with Back focused).
        const f = front.current;
        if (!opts || !f) return;
        const fs = stateOf(f);
        const b = back.current;
        // D156(3): "Blanks go in Front" only when Back/Extra was the last field and holds a selection; a selection
        // left there after Bold or List, with the caret since put in Front, gets "Select the words to hide…".
        if (field === 'back' && fs.start === fs.end && blankAt(fs) === null && b && b.selectionStart !== b.selectionEnd) {
          refuse('back');
          return;
        }
        const res = makeBlank(fs, opts.reserved?.() ?? [], opts.extraAlways);
        if (!res.ok) {
          refuse(res.reason);
          return;
        }
        applyEdit(f, res.edit, (v) => setter.current('front', v));
        announce(res.edit.message);
        recompute();
        return;
      }
      if (kind === 'bold' && opts && field === 'front' && touchesBlank(s)) {
        refuse('boldBlank');
        return;
      }
      const next = kind === 'bold' ? toggleBold(s) : toggleList(s);
      applyEdit(el, next, (v) => setter.current(field, v));
      announce(next.message);
      recompute();
    },
    [announce, back, fieldOf, front, recompute],
  );

  const listKey = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>, field: Field) => {
      const el = e.currentTarget;
      const edit = listEnter(stateOf(el));
      if (!edit) return false;
      e.preventDefault();
      applyEdit(el, edit, (v) => setter.current(field, v));
      announce(edit.message);
      recompute();
      return true;
    },
    [announce, recompute],
  );

  return { last, on, live, press, listKey };
}

/** Pressed look while a finger or the mouse is down (the press keeps focus, so :active may not show). */
function pressHandlers() {
  const up = (e: PointerEvent<HTMLButtonElement>) => e.currentTarget.classList.remove('is-down');
  return {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.classList.add('is-down');
    },
    onPointerUp: up,
    onPointerLeave: up,
    onPointerCancel: up,
  };
}

/** A click from the keyboard or a screen reader has no pointer detail. */
const byKeyboard = (e: MouseEvent<HTMLButtonElement>) => e.detail === 0;

export function FormatBar({
  fmt,
  onPreview,
  previewRef,
  plain = false,
  blank = false,
}: {
  fmt: Formatting;
  onPreview?: () => void;
  previewRef?: Ref<HTMLButtonElement>;
  plain?: boolean;
  /** R-C3: show Make blank (Add card always; the edit sheet in deck mode on a Cloze card). */
  blank?: boolean;
}) {
  const handlers = pressHandlers();
  const on = (k: Kind) => !plain && fmt.on[k];
  const cls = (k: Kind) => ['fmt-key', k === 'blank' ? 'is-blank' : '', on(k) ? 'is-on' : ''].filter(Boolean).join(' ');
  return (
    <div className={blank ? 'format-bar has-blank' : 'format-bar'}>
      <button className={cls('bold')} type="button" aria-pressed={on('bold')} aria-disabled={plain || undefined} {...handlers} onClick={(e) => !plain && fmt.press('bold', byKeyboard(e))}>
        <BoldIcon />
        Bold
      </button>
      <button className={cls('list')} type="button" aria-pressed={on('list')} aria-disabled={plain || undefined} {...handlers} onClick={(e) => !plain && fmt.press('list', byKeyboard(e))}>
        <ListIcon />
        List
      </button>
      {blank && (
        <button className={cls('blank')} type="button" aria-pressed={on('blank')} aria-disabled={plain || undefined} {...handlers} onClick={(e) => !plain && fmt.press('blank', byKeyboard(e))}>
          <BlankIcon />
          <span className="fmt-word">Make blank</span>
        </button>
      )}
      {onPreview && (
        <button className="fmt-key is-preview" type="button" ref={previewRef} {...handlers} onClick={onPreview}>
          <PreviewIcon />
          Preview
        </button>
      )}
      <p className="sr-only" aria-live="polite">
        {fmt.live}
      </p>
    </div>
  );
}
