// Review's keyboard (A08, D135): Space shows the answer, 1–4 rate once it shows, Ctrl/⌘+Z undoes the last
// rating on fine pointers. A key acts only when nothing else should have it: no Ctrl/Meta/Alt (except
// Ctrl/⌘+Z), not a held key repeating, not mid-composition (an IME), no sheet, menu or dialog open, not
// typing in a field, and focus on the page, the card, Show answer or a rating key. Otherwise the key does
// its ordinary thing, and Review calls preventDefault() only when it acts.
import { Rating } from 'ts-fsrs';
import type { Grade } from './scheduler';

export type ReviewKeyAction = { kind: 'show' } | { kind: 'rate'; grade: Grade } | { kind: 'undo' } | null;

export interface KeyLike {
  key: string;
  code: string;
  repeat: boolean;
  isComposing: boolean;
  keyCode: number;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export interface KeyContext {
  /** question = a card before Show answer; answer = after it. */
  phase: 'question' | 'answer' | 'wait' | 'done' | 'other';
  /** A sheet, the menu or a dialog is open. */
  overlayOpen: boolean;
  /** The key went to an input, textarea, select or contenteditable. */
  editableTarget: boolean;
  /** Focus is on the page, the card, Show answer or a rating key (focusAllowsKeys). */
  focusOk: boolean;
  /** (hover: hover) and (pointer: fine): a laptop or a desktop. */
  finePointer: boolean;
  /** Undo is on offer right now. */
  canUndo: boolean;
}

/** A laptop or a desktop: Ctrl/⌘+Z, the key caps and the Keyboard shortcuts row (D135). */
export const FINE_POINTER = '(hover: hover) and (pointer: fine)';

const GRADE_BY_KEY: Record<string, Grade> = { '1': Rating.Again, '2': Rating.Hard, '3': Rating.Good, '4': Rating.Easy };
const GRADE_BY_CODE: Record<string, Grade> = {
  Digit1: Rating.Again,
  Digit2: Rating.Hard,
  Digit3: Rating.Good,
  Digit4: Rating.Easy,
  Numpad1: Rating.Again,
  Numpad2: Rating.Hard,
  Numpad3: Rating.Good,
  Numpad4: Rating.Easy,
};

/** What a key press does on Review, or null for "its ordinary thing". Pure. */
export function reviewKeyAction(e: KeyLike, ctx: KeyContext): ReviewKeyAction {
  if (e.repeat || e.isComposing || e.keyCode === 229) return null;
  if (ctx.overlayOpen || ctx.editableTarget || !ctx.focusOk) return null;
  if (e.ctrlKey || e.metaKey) {
    const z = e.key === 'z' || e.key === 'Z' || e.code === 'KeyZ';
    if (z && !e.altKey && !e.shiftKey && ctx.finePointer && ctx.canUndo) return { kind: 'undo' };
    return null;
  }
  if (e.altKey) return null;
  if (e.key === ' ' || e.code === 'Space') return ctx.phase === 'question' ? { kind: 'show' } : null;
  const grade = GRADE_BY_KEY[e.key] ?? GRADE_BY_CODE[e.code];
  if (grade !== undefined) return ctx.phase === 'answer' ? { kind: 'rate', grade } : null;
  return null;
}

const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
/** Controls with keys of their own (Space and Enter press a button), wherever they sit, the card included. */
const OWN_KEYS = 'a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"])';
const CONTROL = `${OWN_KEYS}, [tabindex]:not([tabindex="-1"])`;

/** The key went to somewhere you type. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.matches(EDITABLE) || (target instanceof HTMLElement && target.isContentEditable);
}

/**
 * Focus on the page (nothing, or something that isn't a control, like a heading that took focus), the
 * card (its scrolling body or the answer), or an element marked data-review-key (Show answer and the
 * rating keys). Any other control keeps its keys: Space on ⋯ opens the menu as usual, and so does Space
 * on the card's own (i) (R-D1, CR-19L F1): inside the card only what isn't a button, link or field counts.
 */
export function focusAllowsKeys(active: Element | null): boolean {
  if (!active || active === document.body || active === document.documentElement) return true;
  if (active.closest('[data-review-key]')) return true;
  if (active.closest('.rcard') && !active.matches(OWN_KEYS)) return true;
  return !active.matches(CONTROL);
}
