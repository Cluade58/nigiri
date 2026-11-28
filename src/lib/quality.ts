// The notes under Front (R-B §4, D137): the same question already saved, and a front that asks more
// than one question. Facts only: they never stop a save and are never red. Pure.
import { unblank } from './cloze';
import type { Deck, Note } from './db';
import { plainMarks } from './marks';

/**
 * "The same question" (D137): the front as plain text (marks removed), NFC, trimmed, runs of white space
 * as one space, lower case. Punctuation stays: "osmosis?" isn't "osmosis". R-C3 (§6): a blank's markup goes and its
 * words stay, so "{{c1::Mitochondria}} make ATP" is the same question as "Mitochondria make ATP".
 */
export function questionKey(front: string): string {
  return plainMarks(unblank(front)).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

const WORD = /[\p{L}\p{N}]/u;

/**
 * How many questions the front asks: each "?" with words between it and the "?" (or the start) before
 * it. "What is X? Why?" asks 2; "What?" 1; "??" none.
 */
export function questionCount(front: string): number {
  const parts = plainMarks(front).split('?');
  let n = 0;
  for (let i = 0; i < parts.length - 1; i++) if (WORD.test(parts[i])) n += 1;
  return n;
}

/** The multi-part tip shows from two questions on. */
export function isMultiPart(front: string): boolean {
  return questionCount(front) >= 2;
}

export const tipLine = (n: number) => `This asks ${n} questions. One question per card is easier to remember.`;

/** R-C1 (D140): the duplicate check runs over notes' fronts (a reverse card's question is its note's back). */
type Indexed = Pick<Note, 'id' | 'deckId' | 'front' | 'createdAt'>;

/** Every saved note by its question key, for the duplicate line (Add card, the edit sheet, Paste a list). */
export function indexFronts<C extends Indexed>(notes: readonly C[]): Map<string, C[]> {
  const out = new Map<string, C[]>();
  for (const c of notes) {
    const key = questionKey(c.front);
    if (!key) continue;
    const list = out.get(key);
    if (list) list.push(c);
    else out.set(key, [c]);
  }
  return out;
}

/**
 * The saved card with the same question, or null. The current deck's match when it has one, else the
 * most recently added match (ties by id). `ignoreId`: the card being edited.
 */
export function findDuplicate<C extends Indexed>(
  front: string,
  index: ReadonlyMap<string, readonly C[]>,
  opts: { deckId?: string | null; ignoreId?: string } = {},
): C | null {
  const key = questionKey(front);
  if (!key) return null;
  const matches = (index.get(key) ?? []).filter((c) => c.id !== opts.ignoreId);
  if (matches.length === 0) return null;
  const newest = (list: readonly C[]) =>
    list.reduce((a, b) => (b.createdAt.getTime() > a.createdAt.getTime() || (b.createdAt.getTime() === a.createdAt.getTime() && b.id > a.id) ? b : a));
  const here = opts.deckId ? matches.filter((c) => c.deckId === opts.deckId) : [];
  return newest(here.length > 0 ? here : matches);
}

/** "Biology already has this front." */
export const duplicateLine = (deck: Pick<Deck, 'name'>) => `${deck.name} already has this front.`;
