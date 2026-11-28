// One half-typed card, kept on this phone outside the database and tied to its deck (D24).
// It's never a card: never counted and never exported. Every read and write survives storage
// that's missing or blocked (a private window): then there's simply no draft.
// R-B (D137): the draft carries the id its card will get, made when the draft starts and renewed after
// each successful save, so tapping Save card again after a save that committed (the app died before
// the draft was cleared) syncs that card instead of making a second one. A draft from before R-B has no
// id: it gets a fresh one when it's read, kept from the next write.
// R-C1 (D142): it also keeps the Both directions box (`both`); a draft without it reads as off.
// R-C2 (D145): and the Type the answer box (`type`) and the two Also accept fields' lines as typed
// (`acceptBack`, `acceptFront`, blank lines and spaces kept); a draft without them reads as off and empty.
import { newId } from './ids';

export const DRAFT_KEY = 'nigiri:draft';

export interface Draft {
  id: string;
  deckId: string;
  front: string;
  back: string;
  /** Both directions (D142). Missing = off. */
  both?: boolean;
  /** Type the answer (D145). Missing = off. */
  type?: boolean;
  /** The Also accept fields' lines as typed (D145), so a draft can be saved as it is. Missing = empty. */
  acceptBack?: string[];
  acceptFront?: string[];
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const isLines = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string');

export function readDraft(): Draft | null {
  try {
    const raw = storage()?.getItem(DRAFT_KEY);
    if (!raw) return null;
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return null;
    const { id, deckId, front, back, both, type, acceptBack, acceptFront } = v as Record<string, unknown>;
    if (typeof deckId !== 'string' || typeof front !== 'string' || typeof back !== 'string') return null;
    return {
      id: typeof id === 'string' && id ? id : newId(),
      deckId,
      front,
      back,
      ...(both === true ? { both: true } : {}),
      ...(type === true ? { type: true } : {}),
      ...(isLines(acceptBack) ? { acceptBack } : {}),
      ...(isLines(acceptFront) ? { acceptFront } : {}),
    };
  } catch {
    return null;
  }
}

export function draftFor(deckId: string): Draft | null {
  const d = readDraft();
  return d && d.deckId === deckId ? d : null;
}

/** Saves what's typed. Two empty sides clear the draft for that deck (the boxes and Also accept alone aren't a draft). */
export function writeDraft(draft: Draft): void {
  try {
    if (!draft.front && !draft.back) {
      clearDraft(draft.deckId);
      return;
    }
    storage()?.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage full or blocked: the typing stays on screen; only the draft is lost.
  }
}

/** A successful save or Close clears the draft, but only that deck's: another deck's draft waits. */
export function clearDraft(deckId: string): void {
  try {
    if (readDraft()?.deckId === deckId) storage()?.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}
