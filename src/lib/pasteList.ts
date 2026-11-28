// Paste a list (R-B §5, D137, D138): a pasted list of terms and definitions, one card per line, checked
// into rows the student approves one by one. Pure: no storage, no clock; ids come from `makeId`.
// Rules: CRLF becomes LF; blank lines are skipped; at most `limit` (100) lines become rows and the rest
// are handed back unchecked. One leading bullet (- – — • * and a space) is dropped. A tab wins over
// dashes: one tab splits; more than one is "Several tabs" (split at the first or the last). Otherwise the
// separator is - – or — with white space on both sides, or at the line's very end with white space before
// it ("mitosis -", D139(4)): one splits; none is "No dash" (the whole line in Front); two or more is
// "Several dashes" (split at the first or the last). An empty side after a split
// is "Empty front" or "Empty back". Colons never split. Nothing is ever split or ticked on its own.
import { newId } from './ids';
import { questionKey } from './quality';

export const MAX_LINES = 100;

export type Problem = 'no-dash' | 'several-dashes' | 'several-tabs' | 'empty-front' | 'empty-back';

export const PROBLEM_TAG: Record<Problem, string> = {
  'no-dash': 'No dash',
  'several-dashes': 'Several dashes',
  'several-tabs': 'Several tabs',
  'empty-front': 'Empty front',
  'empty-back': 'Empty back',
};

export interface Split {
  front: string;
  back: string;
}

export interface PasteRow {
  /** Made when the list is checked; it becomes the card's id, so a retry can't add the row twice. */
  id: string;
  front: string;
  back: string;
  /** What the check found, or null. */
  problem: Problem | null;
  /** Several dashes or tabs: the two ways to split it. */
  splits: { first: Split; last: Split } | null;
  /** The split the student chose, or null. */
  split: 'first' | 'last' | null;
  /** Ticked to add. Never ticked on its own. */
  ticked: boolean;
  /** Typed in since the check: its split buttons go. */
  typed: boolean;
}

export interface ParseResult {
  rows: PasteRow[];
  /** The non-blank lines past the limit, as pasted, for the Paste more box. */
  rest: string;
  restCount: number;
}

const BULLET = /^ *[-–—•*] +/;
const DASHES = new Set(['-', '–', '—']);
const isWhite = (ch: string | undefined) => ch !== undefined && /\s/.test(ch);

/**
 * Each - – — with white space on both sides, or as the line's last character with white space before it
 * ("mitosis -" splits with an empty back, so it's "Empty back", not "No dash"). The line's outer spaces are
 * already gone, so "mitosis - " reads the same.
 */
function dashesIn(line: string): number[] {
  const out: number[] = [];
  for (let i = 1; i < line.length; i++) {
    if (DASHES.has(line[i]) && isWhite(line[i - 1]) && (i === line.length - 1 || isWhite(line[i + 1]))) out.push(i);
  }
  return out;
}

function tabsIn(line: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < line.length; i++) if (line[i] === '\t') out.push(i);
  return out;
}

const splitAt = (line: string, at: number): Split => ({ front: line.slice(0, at).trim(), back: line.slice(at + 1).trim() });

/** One line (not blank) as a row. */
export function parseLine(raw: string, id: string): PasteRow {
  const line = raw.replace(BULLET, '').replace(/^ +| +$/g, '');
  const base = { id, splits: null, split: null, ticked: false, typed: false };
  const tabs = tabsIn(line);
  const seps = tabs.length > 0 ? tabs : dashesIn(line);
  if (seps.length === 0) return { ...base, front: line.trim(), back: '', problem: 'no-dash' };
  if (seps.length > 1) {
    const splits = { first: splitAt(line, seps[0]), last: splitAt(line, seps[seps.length - 1]) };
    return { ...base, front: line.trim(), back: '', problem: tabs.length > 0 ? 'several-tabs' : 'several-dashes', splits };
  }
  const { front, back } = splitAt(line, seps[0]);
  return { ...base, front, back, problem: !front ? 'empty-front' : !back ? 'empty-back' : null };
}

/** The pasted text as rows: at most `limit` non-blank lines; the rest come back unchecked. */
export function parseList(text: string, opts: { limit?: number; makeId?: () => string } = {}): ParseResult {
  const limit = Math.max(0, opts.limit ?? MAX_LINES);
  const makeId = opts.makeId ?? newId;
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => l.trim() !== '');
  const rows = lines.slice(0, limit).map((l) => parseLine(l, makeId()));
  const rest = lines.slice(limit);
  return { rows, rest: rest.join('\n'), restCount: rest.length };
}

/** A row needs a fix while either side is empty (it can't be ticked until then). */
export const needsFix = (row: Pick<PasteRow, 'front' | 'back'>): boolean => !row.front.trim() || !row.back.trim();

/** The split buttons stay until the row is ticked or typed in. */
export const showsSplits = (row: PasteRow): boolean => row.splits !== null && !row.ticked && !row.typed;

/** The check's tag shows while the row still needs a fix, or while its split buttons show. */
export const problemShows = (row: PasteRow): boolean => row.problem !== null && (needsFix(row) || showsSplits(row));

export function chooseSplit(row: PasteRow, which: 'first' | 'last'): PasteRow {
  if (!row.splits) return row;
  const { front, back } = row.splits[which];
  return { ...row, front, back, split: which };
}

/** The rows that repeat an earlier row's question ("Twice in this list" goes on the later copies only). */
export function twiceInList(rows: readonly Pick<PasteRow, 'id' | 'front'>[]): Set<string> {
  const seen = new Set<string>();
  const out = new Set<string>();
  for (const r of rows) {
    const key = questionKey(r.front);
    if (!key) continue;
    if (seen.has(key)) out.add(r.id);
    else seen.add(key);
  }
  return out;
}

export interface Tally {
  lines: number;
  ready: number;
  fix: number;
  duplicates: number;
}

/** Each row counts once: needs a fix first, then a duplicate (already saved, or twice here), else ready. */
export function tallyRows(rows: readonly PasteRow[], isDuplicate: (row: PasteRow) => boolean): Tally {
  const t: Tally = { lines: rows.length, ready: 0, fix: 0, duplicates: 0 };
  for (const r of rows) {
    if (needsFix(r)) t.fix += 1;
    else if (isDuplicate(r)) t.duplicates += 1;
    else t.ready += 1;
  }
  return t;
}

const n = (k: number, one: string, many: string) => `${k}\u00A0${k === 1 ? one : many}`;

/** "40 lines: 34 ready, 4 need a fix, 2 duplicates." Zero parts are left out. */
export function summaryLine(t: Tally): string {
  const parts: string[] = [];
  if (t.ready) parts.push(`${t.ready} ready`);
  if (t.fix) parts.push(`${t.fix} ${t.fix === 1 ? 'needs' : 'need'} a fix`);
  if (t.duplicates) parts.push(n(t.duplicates, 'duplicate', 'duplicates'));
  return `${n(t.lines, 'line', 'lines')}: ${parts.join(', ')}.`;
}

/** "40 lines weren't checked. Up to 100 at a time." */
export function uncheckedLine(count: number): string {
  return `${n(count, 'line', 'lines')} ${count === 1 ? "wasn't" : "weren't"} checked. Up to ${MAX_LINES} at a time.`;
}

/**
 * Start over's deck (CR-19E 1, CR-19F F1): the deck this visit asked for (?deck=), but only on /paste, while
 * the waiting list's deck is still the one shown (no chip picked by hand yet, which turns `waitingOff` on), and
 * only if that deck is still there. Null keeps the chip that's picked.
 */
export function startOverPick(input: { fromToday: boolean; waitingOff: boolean; asked: string; hasAsked: boolean }): string | null {
  return input.fromToday && !input.waitingOff && input.hasAsked ? input.asked : null;
}
