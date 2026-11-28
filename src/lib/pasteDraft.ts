// Paste a list's draft (R-B §5): the deck and either the pasted text (step 1) or the checked rows with
// their ids, edits, splits and ticks (step 2), kept on this phone in localStorage like the D24 draft. It's
// never a card: never counted, never exported, and Restore leaves it alone. It survives a reload; Start
// over, Clear and close, and adding the last row clear it. Anything unreadable reads as no draft, and
// every read and write survives storage that's missing or blocked (a private window).
// D139(3): one paste draft at a time. Every paste route opens the waiting list with its own deck, so
// nothing overwrites it on a keystroke; only Start over, Clear and close, or adding its last row end it.
// R-C1 (D142): the rows step keeps the list's Both directions box (`both`); missing = off.
import { MAX_LINES, PROBLEM_TAG, type PasteRow, type Problem, type Split } from './pasteList';

export const PASTE_KEY = 'nigiri:paste';

export type PasteDraft =
  | { v: 1; deckId: string | null; step: 'text'; text: string }
  | {
      v: 1;
      deckId: string | null;
      step: 'rows';
      rows: PasteRow[];
      /** The Paste more box's text while it's open, else null. */
      more: string | null;
      /**
       * How many of the box's lines were left over from a check past 100 ("40 lines weren't checked"), so
       * that note comes back after a reload and text typed into Paste more never shows it. Missing = 0.
       */
      rest?: number;
      /** Both directions for the whole list (D142). Missing = off. */
      both?: boolean;
    };

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

function splitOf(v: unknown): Split | null {
  return isObj(v) && isStr(v.front) && isStr(v.back) ? { front: v.front, back: v.back } : null;
}

function rowOf(v: unknown): PasteRow | null {
  if (!isObj(v)) return null;
  const { id, front, back, problem, splits, split, ticked, typed } = v;
  if (!isStr(id) || !id || !isStr(front) || !isStr(back) || !isBool(ticked) || !isBool(typed)) return null;
  if (problem !== null && !(isStr(problem) && problem in PROBLEM_TAG)) return null;
  if (split !== null && split !== 'first' && split !== 'last') return null;
  let both: PasteRow['splits'] = null;
  if (splits !== null) {
    if (!isObj(splits)) return null;
    const first = splitOf(splits.first);
    const last = splitOf(splits.last);
    if (!first || !last) return null;
    both = { first, last };
  }
  return { id, front, back, problem: problem as Problem | null, splits: both, split, ticked, typed };
}

/** Checks a stored draft. Anything off (a hand edit, an older shape) reads as none. */
export function parsePasteDraft(raw: string | null): PasteDraft | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!isObj(v) || v.v !== 1) return null;
    const deckId = v.deckId === null ? null : isStr(v.deckId) && v.deckId ? v.deckId : undefined;
    if (deckId === undefined) return null;
    if (v.step === 'text') return isStr(v.text) ? { v: 1, deckId, step: 'text', text: v.text } : null;
    if (v.step !== 'rows' || !Array.isArray(v.rows) || v.rows.length === 0 || v.rows.length > MAX_LINES) return null;
    const rows = v.rows.map(rowOf);
    if (rows.some((r) => r === null)) return null;
    if (new Set(rows.map((r) => r!.id)).size !== rows.length) return null;
    const more = v.more === null || v.more === undefined ? null : isStr(v.more) ? v.more : undefined;
    if (more === undefined) return null;
    if (v.rest !== undefined && !(Number.isInteger(v.rest) && (v.rest as number) >= 0)) return null;
    const rest = more !== null && typeof v.rest === 'number' ? v.rest : 0;
    if (v.both !== undefined && typeof v.both !== 'boolean') return null;
    return { v: 1, deckId, step: 'rows', rows: rows as PasteRow[], more, ...(rest > 0 ? { rest } : {}), ...(v.both === true ? { both: true } : {}) };
  } catch {
    return null;
  }
}

/** How long the paste screen waits after the last change before writing the draft (a 100-row list is big). */
export const PASTE_WRITE_WAIT_MS = 300;

/** A write waiting out PASTE_WRITE_WAIT_MS: the draft, or null to clear it. */
let queued: { draft: PasteDraft | null } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function put(draft: PasteDraft): void {
  try {
    storage()?.setItem(PASTE_KEY, JSON.stringify(draft));
  } catch {
    // Storage full or blocked: the rows stay on screen; only the draft is lost.
  }
}

function remove(): void {
  try {
    storage()?.removeItem(PASTE_KEY);
  } catch {
    // Nothing to clear.
  }
}

function cancel(): void {
  clearTimeout(timer);
  queued = null;
}

/** The paste screen's draft after a change, written once nothing has changed for 300 ms (null clears it). */
export function queuePasteDraft(draft: PasteDraft | null): void {
  queued = { draft };
  clearTimeout(timer);
  timer = setTimeout(flushPasteDraft, PASTE_WRITE_WAIT_MS);
}

/** Writes a queued draft now: the page is being hidden or left, or someone is about to read it. */
export function flushPasteDraft(): void {
  const q = queued;
  cancel();
  if (!q) return;
  if (q.draft) put(q.draft);
  else remove();
}

/** The draft on this phone. A queued write goes first, so a read never sees an older list. */
export function readPasteDraft(): PasteDraft | null {
  flushPasteDraft();
  try {
    return parsePasteDraft(storage()?.getItem(PASTE_KEY) ?? null);
  } catch {
    return null;
  }
}

/**
 * D139(3): a paste route for `deckId` that would find a list waiting for another deck (or for none). That
 * route opens /paste instead, where the waiting list shows with its own deck.
 */
export function pasteWaitsElsewhere(deckId: string): boolean {
  const d = readPasteDraft();
  return d !== null && d.deckId !== deckId;
}

/** Writes the draft now; a queued write is dropped. */
export function writePasteDraft(draft: PasteDraft): void {
  cancel();
  put(draft);
}

/** Start over, Clear and close, or the last row added: the draft goes now, with any queued write. */
export function clearPasteDraft(): void {
  cancel();
  remove();
}
