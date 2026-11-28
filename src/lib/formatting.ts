// The format bar's edits (R-B §3, D138): Bold and List, Enter on a list line, and each key's on state.
// They only ever add or remove the marks marks.ts reads (** pairs on one line, "- " at a line's start),
// so the text stays exactly what was typed plus marks. Pure: text and selection in, text and selection out.
import { boldPieces } from './marks';

/** A field's text and its selection (start ≤ end; equal = a caret). */
export interface TextState {
  value: string;
  start: number;
  end: number;
}

/** An edit's result, and the polite line it announces ('' for none). */
export interface TextEdit extends TextState {
  message: string;
}

const LIST = '- ';

/** The line around `pos`: [its start, its end (the "\n" or the text's end)]. */
function lineAt(value: string, pos: number): [number, number] {
  const ls = value.lastIndexOf('\n', pos - 1) + 1;
  const nl = value.indexOf('\n', pos);
  return [ls, nl === -1 ? value.length : nl];
}

/** Every line the selection touches. A selection that ends right at a line's start leaves that line out. */
function linesTouched(value: string, start: number, end: number): [number, number][] {
  const last = end > start && end > 0 && value[end - 1] === '\n' ? end - 1 : end;
  const out: [number, number][] = [];
  let [ls, le] = lineAt(value, start);
  for (;;) {
    out.push([ls, le]);
    if (le >= last || le >= value.length) break;
    [ls, le] = lineAt(value, le + 1);
  }
  return out;
}

/** The ** pairs on a line exactly as marks.ts draws them: [open, close], offsets within the line. "****" is no pair. */
export function pairsOn(line: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  for (;;) {
    const open = line.indexOf('**', i);
    if (open === -1) break;
    const close = line.indexOf('**', open + 2);
    if (close === -1) break;
    if (close === open + 2) {
      i = open + 4;
      continue;
    }
    out.push([open, close]);
    i = close + 2;
  }
  return out;
}

const isSpace = (ch: string | undefined) => ch === ' ' || ch === '\t';

/** The part of one line Bold acts on: the selected part, after a leading "- " and without outer spaces. */
function segmentOf(value: string, [ls, le]: [number, number], start: number, end: number): [number, number] | null {
  let s = Math.max(start, ls);
  let e = Math.min(end, le);
  if (value.startsWith(LIST, ls) && s < ls + LIST.length) s = ls + LIST.length;
  while (s < e && isSpace(value[s])) s += 1;
  while (e > s && isSpace(value[e - 1])) e -= 1;
  return s < e ? [s, e] : null;
}

/** The pair a segment sits in (inside its marks, or exactly over them), as absolute [open, close]. */
function pairAround(value: string, [ls, le]: [number, number], [s, e]: [number, number]): [number, number] | null {
  for (const [o, c] of pairsOn(value.slice(ls, le))) {
    const open = ls + o;
    const close = ls + c;
    if ((s >= open + 2 && e <= close) || (s === open && e === close + 2)) return [open, close];
  }
  return null;
}

interface Seg {
  line: [number, number];
  range: [number, number];
  pair: [number, number] | null;
}

function segmentsOf(state: TextState): Seg[] {
  const out: Seg[] = [];
  for (const line of linesTouched(state.value, state.start, state.end)) {
    const range = segmentOf(state.value, line, state.start, state.end);
    if (range) out.push({ line, range, pair: pairAround(state.value, line, range) });
  }
  return out;
}

/** Is Bold on: the caret or every selected part inside a ** pair on its line (an empty "****" counts). */
export function boldActive(state: TextState): boolean {
  const { value, start, end } = state;
  if (start === end) {
    if (start >= 2 && value.slice(start - 2, start + 2) === '****') return true;
    const [ls, le] = lineAt(value, start);
    const rel = start - ls;
    return pairsOn(value.slice(ls, le)).some(([o, c]) => rel >= o + 2 && rel <= c);
  }
  const segs = segmentsOf(state);
  return segs.length > 0 && segs.every((s) => s.pair !== null);
}

/** Is List on: every line the selection touches starts with "- ". */
export function listActive(state: TextState): boolean {
  return linesTouched(state.value, state.start, state.end).every(([ls]) => state.value.startsWith(LIST, ls));
}

/**
 * Bold. With a selection: each selected line's part (after "- ", without outer spaces) is wrapped in **,
 * or, when every part is already bold, made plain again (a part inside a longer bold run splits it). With
 * a caret: "****" with the caret in the middle; an empty pair around the caret is removed; and with the
 * caret just before a closing ** the caret moves past it (D138), so a phone can end bold without dragging
 * ("Bold ended.").
 */
export function toggleBold(state: TextState): TextEdit {
  const { value, start, end } = state;
  if (start === end) {
    const p = start;
    if (p >= 2 && value.slice(p - 2, p + 2) === '****') {
      return { value: value.slice(0, p - 2) + value.slice(p + 2), start: p - 2, end: p - 2, message: 'Bold removed.' };
    }
    const [ls, le] = lineAt(value, p);
    // UI-CRIT-19C 3: the caret's move is announced too, so a screen reader hears that bold has ended.
    if (pairsOn(value.slice(ls, le)).some(([, c]) => ls + c === p)) return { value, start: p + 2, end: p + 2, message: 'Bold ended.' };
    return { value: `${value.slice(0, p)}****${value.slice(p)}`, start: p + 2, end: p + 2, message: 'Bold added.' };
  }
  const segs = segmentsOf(state);
  if (segs.length === 0) return { ...state, message: '' };
  const removing = segs.every((s) => s.pair !== null);
  let out = '';
  let cursor = 0;
  const inner: [number, number][] = [];
  for (const { range: [s, e], pair } of segs) {
    if (removing && pair) {
      // The pair's text becomes: its bold part before the selection, the selection plain, its bold part after.
      const [o, c] = pair;
      const from = Math.max(s, o + 2);
      const to = Math.min(e, c);
      const left = value.slice(o + 2, from);
      const right = value.slice(to, c);
      out += value.slice(cursor, o) + (left ? `**${left}**` : '');
      const ns = out.length;
      out += value.slice(from, to);
      inner.push([ns, out.length]);
      out += right ? `**${right}**` : '';
      cursor = c + 2;
    } else if (pair) {
      // Already bold while another part isn't: left as it is.
      out += value.slice(cursor, s);
      const ns = out.length;
      out += value.slice(s, e);
      inner.push([ns, out.length]);
      cursor = e;
    } else {
      // Nothing nests: complete pairs inside the part lose their marks before it's wrapped.
      out += `${value.slice(cursor, s)}**`;
      const ns = out.length;
      out += boldPieces(value.slice(s, e))
        .map((piece) => piece.text)
        .join('');
      inner.push([ns, out.length]);
      out += '**';
      cursor = e;
    }
  }
  out += value.slice(cursor);
  return { value: out, start: inner[0][0], end: inner[inner.length - 1][1], message: removing ? 'Bold removed.' : 'Bold added.' };
}

/** List: "- " on every line the selection touches, or off every one when they all have it. */
export function toggleList(state: TextState): TextEdit {
  const { value, start, end } = state;
  const lines = linesTouched(value, start, end);
  const removing = lines.every(([ls]) => value.startsWith(LIST, ls));
  let out = '';
  let cursor = 0;
  const ops: { at: number; add: boolean }[] = [];
  for (const [ls] of lines) {
    out += value.slice(cursor, ls);
    cursor = ls;
    if (removing) {
      cursor = ls + LIST.length;
      ops.push({ at: ls, add: false });
    } else if (!value.startsWith(LIST, ls)) {
      out += LIST;
      ops.push({ at: ls, add: true });
    }
  }
  out += value.slice(cursor);
  const map = (x: number) => {
    let d = 0;
    for (const { at, add } of ops) {
      if (add && x >= at) d += LIST.length;
      else if (!add && x >= at + LIST.length) d -= LIST.length;
      else if (!add && x > at) d -= x - at;
    }
    return x + d;
  };
  return { value: out, start: map(start), end: map(end), message: removing ? 'List ended.' : 'List started.' };
}

/**
 * Enter on a list line (with a caret after its "- "): "- text" goes on with a new "- " line; an empty
 * "- " loses its dash, which ends the list. null: not a list line, so Enter does what it always does.
 */
export function listEnter(state: TextState): TextEdit | null {
  const { value, start, end } = state;
  if (start !== end) return null;
  const [ls, le] = lineAt(value, start);
  if (!value.startsWith(LIST, ls) || start < ls + LIST.length) return null;
  if (value.slice(ls, le).trim() === '-') return { value: value.slice(0, ls) + value.slice(le), start: ls, end: ls, message: 'List ended.' };
  const insert = `\n${LIST}`;
  return { value: value.slice(0, start) + insert + value.slice(end), start: start + insert.length, end: start + insert.length, message: '' };
}
