// R-C3 (D152, D153, D154; mockups/r-c3-plan.md §1–§4, §11): blanks in a front. Pure: nothing here reads storage,
// the clock or the page. A blank is Anki's markup `{{c<n>::words}}`, kept in the note's front; its number travels
// with its words through every edit and is its card's address ('c' + n, the slot). blanksOf is the one parser:
// the Save label, Preview, saveCards, the edit sheet's save, Restore and the self-repair all read blanks through it.
// On screen the words are "blank", "Make blank", "Extra", "card" and "front": never "cloze", "note" or "slot".
import { pairsOn, type TextEdit, type TextState } from './formatting';
import { GAP } from './marks';

export { GAP };

/** D153: at most this many blanks in one front. */
export const MAX_BLANKS = 5;
/** Blank numbers run from 1 to 99 (no leading zero). */
export const MAX_BLANK_NUMBER = 99;

/** A Cloze card's slot: 'c' and its blank's number. */
export type ClozeSlot = `c${number}`;
const SLOT = /^c([1-9]\d?)$/;
export const isClozeSlot = (slot: string): slot is ClozeSlot => SLOT.test(slot);
export const slotOf = (n: number): ClozeSlot => `c${n}`;
/** The blank number a slot names, or null for 'fwd', 'rev' or anything else. */
export function numberOf(slot: string): number | null {
  const m = SLOT.exec(slot);
  return m ? Number(m[1]) : null;
}

/** A blank start: "{{c", digits, "::". Every count of blanks on screen counts these (no flicker mid-typing). */
const START = /\{\{c(\d+)::/g;
const WORD = /[\p{L}\p{N}]/u;

/** One blank as written in a front. */
export interface Blank {
  n: number;
  words: string;
  /** Its markup, "{{" to "}}": [start, end). */
  start: number;
  end: number;
  /** Its words, after "::" and before "}}". */
  wordsStart: number;
  wordsEnd: number;
}

/** What can be wrong with a front's blanks (§3), in the order each blank is checked. */
export type ClozeProblemKind = 'unclosed' | 'nested' | 'lines' | 'hint' | 'empty' | 'bold' | 'range' | 'repeat' | 'cap' | 'whole';

export interface ClozeProblem {
  kind: ClozeProblemKind;
  /** The offending markup, for the D60 pattern (Front takes focus with it selected): [start, end). */
  at: [number, number];
  /** 'repeat': the number used twice; 'cap': how many blanks the front has. */
  n?: number;
}

export interface ClozeParse {
  /** Every blank start in the front, finished or not: the Save label's N. */
  starts: number;
  /** The closed blanks in text order (some may have a problem when `problem` is set). */
  blanks: Blank[];
  /** The first problem, or null when the front parses fully. */
  problem: ClozeProblem | null;
}

/** How many blank starts a text holds. */
export function countStarts(text: string): number {
  return text.match(START)?.length ?? 0;
}

/** Every blank start's number (a start that isn't closed included), for the next free number. */
function startNumbers(text: string): number[] {
  return [...text.matchAll(START)].map((m) => Number(m[1]));
}

/** The line around [start, end) as [its start, its end]. */
function lineAround(text: string, start: number, end = start): [number, number] {
  const ls = text.lastIndexOf('\n', start - 1) + 1;
  const nl = text.indexOf('\n', end);
  return [ls, nl === -1 ? text.length : nl];
}

interface Scanned extends Blank {
  /** A check this blank fails on its own (not 'repeat', 'cap' or 'whole', which need every blank). */
  own: ClozeProblemKind | null;
}

/** Each blank start in text order, with its close and its own check. An unclosed start ends the scan. */
function scan(front: string): { blanks: Scanned[]; unclosed: [number, number] | null } {
  const blanks: Scanned[] = [];
  const re = new RegExp(START.source, 'g');
  let from = 0;
  for (;;) {
    re.lastIndex = from;
    const m = re.exec(front);
    if (!m) return { blanks, unclosed: null };
    const start = m.index;
    const wordsStart = start + m[0].length;
    const close = front.indexOf('}}', wordsStart);
    if (close === -1) return { blanks, unclosed: [start, lineAround(front, start)[1]] };
    const words = front.slice(wordsStart, close);
    const digits = m[1];
    const n = Number(digits);
    let own: ClozeProblemKind | null = null;
    if (words.includes('{{')) own = 'nested';
    else if (/[\r\n]/.test(words)) own = 'lines';
    else if (words.includes('::')) own = 'hint';
    else if (words.trim() === '') own = 'empty';
    else if (words.includes('**')) own = 'bold';
    else if ((digits.length > 1 && digits[0] === '0') || n < 1 || n > MAX_BLANK_NUMBER) own = 'range';
    blanks.push({ n, words, start, end: close + 2, wordsStart, wordsEnd: close, own });
    from = close + 2;
  }
}

/** Is the blank (one line, no "**" in it) inside a ** pair on its line? Blanks count as one character there. */
function insideBold(front: string, blanks: readonly Blank[], i: number): boolean {
  const b = blanks[i];
  const [ls, le] = lineAround(front, b.start, b.end);
  let line = '';
  let at = -1;
  let cursor = ls;
  for (const [j, other] of blanks.entries()) {
    if (other.start < ls || other.end > le) continue;
    line += front.slice(cursor, other.start);
    if (j === i) at = line.length;
    line += GAP;
    cursor = other.end;
  }
  line += front.slice(cursor, le);
  return pairsOn(line).some(([o, c]) => at >= o + 2 && at < c);
}

/** The front as a card shows it with `ask` as the gap (or no gap) and every other blank as its words. */
function shown(front: string, blanks: readonly Blank[], ask: number | null, gap = GAP): string {
  let out = '';
  let cursor = 0;
  for (const b of blanks) {
    out += front.slice(cursor, b.start) + (b.n === ask ? gap : b.words);
    cursor = b.end;
  }
  return out + front.slice(cursor);
}

/**
 * The one parser (§3, §7). A blank starts at "{{c<digits>::"; a front holding one must parse fully. Refused, in
 * text order: an unclosed blank, words holding "{{" (nested), a line break, "::" (no hints, D140), empty words,
 * "**" in the words or the blank inside a ** pair on its line, a number outside 1–99 or with a leading zero; then
 * a number used twice, more than 5 blanks (D153), and a blank whose card would ask nothing (no letter or digit
 * outside it, other blanks counting as their words; Extra doesn't count). A bare "{{" is text.
 */
export function blanksOf(front: string): ClozeParse {
  const starts = countStarts(front);
  const { blanks, unclosed } = scan(front);
  const plain: Blank[] = blanks.map(({ n, words, start, end, wordsStart, wordsEnd }) => ({ n, words, start, end, wordsStart, wordsEnd }));
  const fail = (problem: ClozeProblem): ClozeParse => ({ starts, blanks: plain, problem });
  for (const [i, b] of blanks.entries()) {
    if (b.own) return fail({ kind: b.own, at: [b.start, b.end] });
    if (insideBold(front, plain, i)) return fail({ kind: 'bold', at: [b.start, b.end] });
  }
  if (unclosed) return fail({ kind: 'unclosed', at: unclosed });
  const seen = new Set<number>();
  for (const b of blanks) {
    if (seen.has(b.n)) return fail({ kind: 'repeat', at: [b.start, b.end], n: b.n });
    seen.add(b.n);
  }
  if (blanks.length > MAX_BLANKS) {
    const sixth = blanks[MAX_BLANKS];
    return fail({ kind: 'cap', at: [sixth.start, sixth.end], n: blanks.length });
  }
  for (const b of blanks) {
    if (!WORD.test(shown(front, plain, b.n, ''))) return fail({ kind: 'whole', at: [b.start, b.end] });
  }
  return { starts, blanks: plain, problem: null };
}

/** The blank numbers of a front that parses, in number order (its cards' order); [] otherwise. */
export function blankNumbers(front: string): number[] {
  const parse = blanksOf(front);
  return parse.problem ? [] : parse.blanks.map((b) => b.n).sort((a, b) => a - b);
}

/** The front with every closed blank's markup replaced by its words (the duplicate check's text, §6). */
export function unblank(text: string): string {
  return shown(text, scan(text).blanks, null);
}

/** What a Cloze card shows: the question with its own blank as GAP, the blank's words, and Extra if any. */
export function clozeFace(front: string, n: number, extra: string): { prompt: string; answer: string; extra?: string } {
  const blanks = scan(front).blanks;
  const asked = blanks.find((b) => b.n === n);
  return { prompt: shown(front, blanks, n), answer: asked?.words ?? '', ...(extra.trim() ? { extra } : {}) };
}

/** The text with every blank's markup as one GAP. */
function gapped(text: string, blanks: readonly Blank[]): string {
  let out = '';
  let cursor = 0;
  for (const b of blanks) {
    out += text.slice(cursor, b.start) + GAP;
    cursor = b.end;
  }
  return out + text.slice(cursor);
}

/** The deck page's Cards row (§11.7): every blank as GAP, and the blanks' words in sentence order, joined with ", ". */
export function clozeRow(front: string): { prompt: string; words: string } {
  const blanks = scan(front).blanks;
  return { prompt: gapped(front, blanks), words: blanks.map((b) => b.words.trim()).join(', ') };
}

/** "1 blank" / "3 blanks": the rows' first tag. */
export const blanksTag = (n: number): string => (n === 1 ? '1 blank' : `${n} blanks`);

// ---------- The lines (§11.4). Builder's wording only where the plan has none (reported). ----------

/**
 * Why Make blank did nothing, or Bold on a blank ('boldBlank'): an ink line in the status line, nothing changed.
 * 'bold' is Make blank on bold text.
 */
export type KeyRefusal = 'nothing' | 'back' | 'empty' | 'overlap' | 'lines' | 'whole' | 'bold' | 'boldBlank' | 'hint' | 'cap' | 'nested' | 'range';

export const KEY_LINE: Record<KeyRefusal, string> = {
  nothing: 'Select the words to hide, then tap Make blank.',
  back: 'Blanks go in Front. Select the words to hide there.',
  empty: 'Select a word, not just spaces.',
  overlap: 'Part of that is already a blank. Select words outside it.',
  lines: 'A blank has to fit on one line. Select words on one line.',
  whole: 'Leave some words outside the blank, so the card still asks something.',
  bold: "A blank can't be bold or inside bold. Remove the ** first.",
  // UI-CRIT-20A (D155(3)): Bold's key with its selection or caret touching a blank.
  boldBlank: "A blank can't be bold. Select words outside it.",
  hint: "A blank can't contain ::. Select words without it.",
  cap: `A front can have up to ${MAX_BLANKS} blanks. Put the rest on a new card.`,
  // UI-CRIT-20A (D155(3)): a selection holding "{{" or "}}", and a 100th number.
  nested: "A blank can't contain {{ or }}. Select words without them.",
  range: `Blank numbers stop at c${MAX_BLANK_NUMBER}. Put this blank on a new card.`,
};

/**
 * A save that refused: the parser's problems, plus the edit sheet's own (§3 Zero, §5 review mode, D154(3)). `at`, when
 * known, is the markup to select in the field as typed.
 */
export interface SaveRefusal {
  kind: ClozeProblemKind | 'zero' | 'locked' | 'gain';
  at?: [number, number];
  n?: number;
}

/** The red line after "Not saved: " for each refusal. */
function refusalText(r: SaveRefusal): string {
  switch (r.kind) {
    case 'empty':
      return 'a blank has no words in it.';
    case 'nested':
      return "a blank can't hold another blank.";
    case 'lines':
      return 'a blank runs across two lines. Keep each blank on one line.';
    case 'whole':
      return 'a blank covers the whole front. Leave some words outside it.';
    case 'bold':
      return "a blank can't be bold or inside bold.";
    case 'hint':
      return "a blank can't contain ::.";
    case 'unclosed':
      return "a blank isn't closed. End it with }}.";
    case 'range':
      return `blank numbers run from c1 to c${MAX_BLANK_NUMBER}.`;
    case 'repeat':
      return `two blanks are both c${r.n}. Give each its own number.`;
    case 'cap':
      return `a front can have up to ${MAX_BLANKS} blanks. This one has ${r.n}.`;
    case 'zero':
      return 'keep at least one blank in the front.';
    case 'locked':
      return "here you can only change a blank's words. Add or remove blanks from the deck page.";
    case 'gain':
      return "blanks can't be added to this card. Write it again on Add card.";
  }
}

/** "Not saved: a blank isn't closed. End it with }}." */
export const saveLine = (r: SaveRefusal): string => `Not saved: ${refusalText(r)}`;

/** Preview in place of its cards (§11.5): "Can't preview: a blank isn't closed. End it with }}." */
export const previewLine = (r: SaveRefusal): string => `Can't preview: ${refusalText(r)}`;

// ---------- Make blank (§1, §11.1) ----------

const isSpace = (ch: string | undefined) => ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';

/** The closed blank a caret or selection sits in, or exactly over (the key's pressed state), or null. */
export function blankAt(state: TextState): Blank | null {
  const { value, start, end } = state;
  for (const b of scan(value).blanks) {
    if (start === end ? start > b.start && start < b.end : start >= b.start && end <= b.end) return b;
  }
  return null;
}

/** Bold's key refuses (§11.4) when its selection, or its caret, touches a blank in Front. */
export function touchesBlank(state: TextState): boolean {
  const { value, start, end } = state;
  const { blanks, unclosed } = scan(value);
  const ranges: [number, number][] = blanks.map((b) => [b.start, b.end]);
  if (unclosed) ranges.push(unclosed);
  return ranges.some(([s, e]) => (start === end ? start > s && start < e : start < e && end > s));
}

/** The words a blank removal leaves selected, and the count after it, as the spoken line says it. */
function removedLine(count: number, extraAlways: boolean): string {
  // The edit sheet can't save a Cloze card with no blank (§3 Zero); its Back is always Extra.
  if (count === 0) return extraAlways ? 'Blank removed. Keep at least one blank to save.' : 'Blank removed. Extra is Back again, and needed.';
  return count === 1 ? 'Blank removed. 1 blank.' : `Blank removed. ${count} blanks.`;
}

function madeLine(count: number, extraAlways: boolean): string {
  if (count === 1 && !extraAlways) return 'Blank made. Back is now Extra, and optional.';
  return count === 1 ? 'Blank made. 1 blank.' : `Blank made. ${count} blanks.`;
}

export type MakeBlankResult = { ok: true; edit: TextEdit; made: boolean } | { ok: false; reason: KeyRefusal };

/**
 * Make blank on Front's text and selection. Inside (or exactly over) a blank: that blank goes and its words stay,
 * selected. Otherwise the selection, without outer spaces and a leading "- " (as Bold's segments), is wrapped as
 * a blank numbered 1 + the highest number in the field and in `reserved` (D155(2): nothing on Add card; the edit
 * sheet's sheetReserve), and its words stay selected inside the markup. Refused (text unchanged): nothing selected, a
 * 6th blank, only spaces, a line break, part of a blank, "{{" or "}}", bold, "::", or no words left outside it.
 * `extraAlways`: the edit sheet, where Back is always Extra (its spoken lines don't mention Back).
 */
export function makeBlank(state: TextState, reserved: Iterable<number> = [], extraAlways = false): MakeBlankResult {
  const { value } = state;
  const inside = blankAt(state) ?? blankAt(trimmed(state));
  if (inside) {
    const next = value.slice(0, inside.start) + inside.words + value.slice(inside.end);
    const start = inside.start;
    return { ok: true, made: false, edit: { value: next, start, end: start + inside.words.length, message: removedLine(countStarts(next), extraAlways) } };
  }
  if (countStarts(value) >= MAX_BLANKS) return { ok: false, reason: 'cap' };
  if (state.start === state.end) return { ok: false, reason: 'nothing' };
  const { start: s, end: e } = trimmed(state);
  if (s >= e) return { ok: false, reason: 'empty' };
  const words = value.slice(s, e);
  if (/[\r\n]/.test(words)) return { ok: false, reason: 'lines' };
  const { blanks, unclosed } = scan(value);
  const ranges: [number, number][] = blanks.map((b) => [b.start, b.end]);
  if (unclosed) ranges.push([unclosed[0], unclosed[1]]);
  if (ranges.some(([bs, be]) => s < be && e > bs)) return { ok: false, reason: 'overlap' };
  if (words.includes('{{') || words.includes('}}')) return { ok: false, reason: 'nested' };
  const [ls, le] = lineAround(value, s, e);
  // Pairs on the line with each blank as one character, so a blank's own words never pair with the text around it.
  const line = value.slice(ls, le);
  const onLine = scan(line).blanks;
  const lineText = gapped(line, onLine);
  /** Where x (an offset in value, outside every blank) falls in lineText. */
  const offset = (x: number) => x - ls - onLine.filter((b) => ls + b.end <= x).reduce((sum, b) => sum + b.end - b.start - 1, 0);
  const [ps, pe] = [offset(s), offset(e)];
  if (words.includes('**') || pairsOn(lineText).some(([o, c]) => ps < c + 2 && pe > o)) return { ok: false, reason: 'bold' };
  if (words.includes('::')) return { ok: false, reason: 'hint' };
  const n = 1 + Math.max(0, ...startNumbers(value), ...reserved);
  if (n > MAX_BLANK_NUMBER) return { ok: false, reason: 'range' };
  const open = `{{c${n}::`;
  const next = `${value.slice(0, s)}${open}${words}}}${value.slice(e)}`;
  if (!WORD.test(unblank(value.slice(0, s) + value.slice(e)))) return { ok: false, reason: 'whole' };
  const ws = s + open.length;
  return { ok: true, made: true, edit: { value: next, start: ws, end: ws + words.length, message: madeLine(countStarts(next), extraAlways) } };
}

/** The selection without outer white space, and after a leading "- " when it starts in one (as segmentOf). */
function trimmed({ value, start, end }: TextState): TextState {
  let s = start;
  let e = end;
  while (s < e && isSpace(value[s])) s += 1;
  while (e > s && isSpace(value[e - 1])) e -= 1;
  const ls = value.lastIndexOf('\n', s - 1) + 1;
  if (value.startsWith('- ', ls) && s < ls + 2) s = Math.min(e, ls + 2);
  while (s < e && isSpace(value[s])) s += 1;
  return { value, start: s, end: e };
}

/**
 * The edit sheet's numbers a new blank must go above (D152, §2): the note's stored slots and every number its front
 * has held since the sheet opened, so a number removed in this edit never comes back in it. `held` is the last
 * result (0 to start). Add card reserves nothing (D155(2)): an unsaved card has nothing stored to protect, so a new
 * blank there is 1 + the highest number in the field, and c1 again once Front is cleared.
 */
export function sheetReserve(held: number, front: string, slots: readonly string[] = []): number {
  return Math.max(held, ...startNumbers(front), ...slots.map((s) => numberOf(s) ?? 0));
}
