// R-C2 (D144, D145; mockups/r-c2-plan.md §2): typed answers. An answer mode, not a card type: the card is still
// rated by the student, one rating = one review, and nothing here is ever stored. Pure: nothing here reads
// storage, the clock or the page.
// The status describes the text only. It never says right, correct, wrong or perfect, never names a rating,
// and "Matches." fits Hard, Good and Easy alike (Lipko 2009: side by side reduces over-crediting).
import { MAX_ACCEPT, type CardSlot, type Note } from './db';
import { boldPieces, isShortAnswer } from './marks';

/** What a typed card expects: its answer (faceOf's) and the other ways to write it that the student listed. */
export interface Expected {
  answer: string;
  accept: readonly string[];
}

/** fwd: the back, with Also accept for Back; rev (the reverse card): the front, with Also accept for Front. */
export function expectedOf(note: Pick<Note, 'front' | 'back' | 'acceptBack' | 'acceptFront'>, slot: CardSlot): Expected {
  return slot === 'rev' ? { answer: note.front, accept: note.acceptFront ?? [] } : { answer: note.back, accept: note.acceptBack ?? [] };
}

/** How close the attempt is: equal; equal ignoring capitals; equal ignoring capitals and accents; or not. */
export type MatchLevel = 'match' | 'case' | 'accents' | 'compare';

/** `via`: the Also accept entry (as stored) that gave the level, or null when it was the answer itself. */
export interface CompareResult {
  level: MatchLevel;
  via: string | null;
}

/** D145: the one status line under the two answers, each ending with a full stop. */
export const TYPED_STATUS: Readonly<Record<MatchLevel, string>> = {
  match: 'Matches.',
  case: 'Same words, different capitals.',
  accents: 'Check the accents.',
  compare: 'Compare your answer.',
};

/** Curly apostrophes and quotes, and the dash variants (U+2010–2015, U+2212), as typed on a laptop. */
const FOLDS: readonly [RegExp, string][] = [
  [/[‘’ʼ]/g, "'"],
  [/[“”]/g, '"'],
  [/[‐-―−]/g, '-'],
];

/**
 * Both sides, before comparing: CRLF → LF; ** pairs dropped line by line (boldPieces: an unclosed ** stays);
 * NFC; the folds above; every whitespace run (tab, NBSP, a new line) → one space; trimmed. Punctuation, signs,
 * units and digits stay as typed: no number parsing, no NFKC (H₂O stays H₂O), no fuzzy match.
 */
export function normaliseTyped(text: string): string {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) =>
      boldPieces(line)
        .map((p) => p.text)
        .join(''),
    );
  let t = lines.join('\n').normalize('NFC');
  for (const [from, to] of FOLDS) t = t.replace(from, to);
  return t.replace(/\s+/gu, ' ').trim();
}

const asIs = (s: string) => s;
const lower = (s: string) => s.toLowerCase();
/** Lower case, then NFD with every combining mark removed: sí → si. Ł has no mark to remove, so Łódź → łodz. */
const bare = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const LEVELS: readonly [Exclude<MatchLevel, 'compare'>, (s: string) => string][] = [
  ['match', asIs],
  ['case', lower],
  ['accents', bare],
];

/**
 * The status for a typed attempt, or null (no status: the two answers side by side only) when the expected
 * answer isn't short (isShortAnswer: more than 80 plain characters, several lines, or a list), when it's empty
 * once normalised, or when the attempt is. Each level is tried against the answer, then every accept entry, in
 * order, before the next level, so the answer wins a tie and a closer level always wins over a later one.
 */
export function compareTyped(attempt: string, expected: string, accept: readonly string[] = []): CompareResult | null {
  if (!isShortAnswer(expected)) return null;
  const want = normaliseTyped(expected);
  const got = normaliseTyped(attempt);
  if (!want || !got) return null;
  const targets: { text: string; via: string | null }[] = [{ text: want, via: null }];
  for (const entry of accept) {
    const text = normaliseTyped(entry);
    if (text) targets.push({ text, via: entry });
  }
  for (const [level, fold] of LEVELS) {
    const mine = fold(got);
    for (const t of targets) if (fold(t.text) === mine) return { level, via: t.via };
  }
  return { level: 'compare', via: null };
}

/** "Nothing typed": an empty attempt, or only spaces and line breaks. */
export const isBlankAttempt = (attempt: string): boolean => /^\s*$/u.test(attempt);

/** One line (the field is an <input>) or several (an auto-growing <textarea>). */
export const isOneLine = (text: string): boolean => !/[\r\n]/.test(text);

/** An Also accept field's text as saved: one entry per line, each trimmed, blank lines dropped. */
export function acceptLines(text: string): string[] {
  return text
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** A stored list back into its field: one entry per line. */
export const acceptText = (list: readonly string[] | undefined): string => (list ?? []).join('\n');

export type AcceptSide = 'back' | 'front';

/**
 * A list over MAX_ACCEPT lines that stops a save. `hidden`: the box whose unticking hides the list, where the line
 * goes and which takes focus: 'type', an unticked Type the answer (D146(4)); 'both', Front's list hidden only by an
 * unticked Both directions, Type the answer ticked (D146(6)). Otherwise it's the field on screen.
 */
export interface AcceptError {
  side: AcceptSide;
  count: number;
  hidden?: 'type' | 'both';
}

/**
 * R-C2 (D145): what a save sends from the two Also accept fields. A field on screen with more than MAX_ACCEPT
 * lines stops the save (`error`: the first such field, Back first). A field hidden by an unticked box is kept
 * (its lines are sent, so nothing typed is lost); D146(4): with more than MAX_ACCEPT lines it stops the save too
 * (`hidden`), so nothing over 10 is stored and nothing typed is cleared. Back shows whenever the box is ticked,
 * so `!shown.back` is the box unticked. D146(6): Front hidden only by Both directions (Type the answer ticked)
 * with more than MAX_ACCEPT lines stops the save the same way, with its line under Both directions.
 */
export function acceptForSave(
  text: Readonly<Record<AcceptSide, string>>,
  shown: Readonly<Record<AcceptSide, boolean>>,
): { lists: Record<AcceptSide, string[] | undefined>; error: AcceptError | null } {
  const lists: Record<AcceptSide, string[] | undefined> = { back: undefined, front: undefined };
  let error: AcceptError | null = null;
  const boxOff = !shown.back;
  for (const side of ['back', 'front'] as const) {
    const lines = acceptLines(text[side]);
    if (lines.length <= MAX_ACCEPT) lists[side] = lines;
    else if (shown[side]) error ??= { side, count: lines.length };
    else error ??= { side, count: lines.length, hidden: boxOff ? 'type' : 'both' };
  }
  return { lists, error };
}
