// The edit sheet (mockups/deck.html?edit). Save changes writes only the text: every schedule stays
// (spec §3). Delete card asks first, then removes the card and its reviews together (D5).
// A failed save keeps the sheet open with what you typed, and one line says what to tap (D17).
// v3 A4 (D120): the review uses it too, after Show answer, without Delete card. A card that was
// deleted elsewhere meanwhile ('missing') closes as missing, never as saved.
// R-B (plan §3, §4): Bold and List above Save changes (no Preview), Ctrl/⌘+Enter saves, Enter on a list
// line carries the list on, and the note under Front (the same question in another card, no link; or the
// multi-part tip), shown from the start since the front is already written.
// R-C1 (D140, D142; mockups/r-c1-plan.md §6): it edits one written card (a note) and every card it makes.
// Deck mode adds the Both directions box under Back's hint; it applies on Save changes, in the same save as
// the text, and a changed box counts as a change for the scrim and Escape. Turning it off asks first only when
// the reverse card has reviews. Delete reads "Delete both cards" on a two-card row; the mark pills act on
// both cards ("Bring both back", "Remove both flags"). Review mode has no box: one line says the text shows
// on both cards.
// R-C2 (D144, D145; mockups/r-c2-plan.md §3): deck mode adds Type the answer under Both directions, with its Also
// accept fields while ticked (Front's too with Both directions); a changed box or list is a change for the scrim
// and Escape. Unticking keeps the lists stored. Review mode has no box (the structure is locked, D120): a typed
// card shows its Also accept fields (text, like the front and back). More than 10 lines: nothing saves.
// R-C2 pass 2 (D146(2), (4)): the footer (status line, Bold and List, Save changes) sticks to the sheet's bottom at
// every width, with Delete card after it in the scrolling content; a list the unticked box hides with more than 10
// lines stops the save with a line under the box.
// R-C2 pass 3 (D146(6), CR-19J 2): Front's list hidden only by an unticked Both directions stops it the same way,
// under that box; focus moves to the box or field once the line is drawn, and the line scrolls clear of the footer.
// R-C3 (D152, D154; mockups/r-c3-plan.md §5, §11.4, §11.7): a Cloze card (a front with blanks) edits as "Front" and
// "Extra (optional)", with no boxes. Deck mode adds Make blank to the bar; kept blanks keep their schedules, a new
// blank is a New card, and a removed blank's card goes with its reviews, after a confirm when it has any (the count
// is checked again in the save). Review mode can only reword a blank (a line under the head says where to add or
// remove one). Delete reads "Delete 3 cards"; the pills "Bring 3 cards back" and "Remove 3 flags". A Basic card whose
// front gains blank markup is refused (D154(3)).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../app/context';
import { useHoldNav } from '../app/Nav';
import { WIDE } from '../app/hooks';
import { AcceptFields, BOTH_HELP_ADD_REVERSE, BOTH_HELP_HAS_REVERSE, BothBox, TypeBox, useHoldTop, useRevealAcceptError } from '../components/BothBox';
import { FormatBar, isComposing, isSaveChord, useFormatting, type BlankOptions, type Field } from '../components/FormatBar';
import { KEY_LINE, blanksOf, countStarts, saveLine, sheetReserve, slotOf, type SaveRefusal } from '../lib/cloze';
import { OUT_OF_SPACE, cards as cardsText, notSaved, plural } from '../lib/copy';
import type { Card, CardSlot, Note } from '../lib/db';
import { isQuotaError } from '../lib/errors';
import { EXTRA_HINT, FORMAT_HINT } from '../lib/marks';
import { faceOf, type NoteRow } from '../lib/notes';
import { findDuplicate, indexFronts, isMultiPart, questionCount } from '../lib/quality';
import { AcceptListError, ClozeError, EmptySideError, bringBack, cleanSide, deleteNote, saveNoteText, setFlag } from '../lib/saves';
import { acceptForSave, acceptText, type AcceptError, type AcceptSide } from '../lib/answerCheck';
import { ConfirmSheet } from './ConfirmSheet';
import { FrontNote, type Note as FrontNoteKind } from './FrontNote';

/** R-A (plan §6), R-C1 (D142): a row's tags, words only, never colour alone. */
export function Tags({ words, lead }: { words: readonly string[]; lead?: ReactNode }) {
  if (words.length === 0 && !lead) return null;
  return (
    <span className="tags">
      {/* R-D2 §C4: the Stats lists' stage pill comes first in a mixed list. */}
      {lead}
      {words.map((w) => (
        <span className="tag" key={w}>
          {w}
        </span>
      ))}
    </span>
  );
}

/** A card's two marks as yes or no. */
export interface Marked {
  setAside: boolean;
  flagged: boolean;
}
export const marksOf = (c: Pick<Card, 'suspendedAt' | 'flaggedAt'>): Marked => ({ setAside: c.suspendedAt != null, flagged: c.flaggedAt != null });

/**
 * The mark tags for a row's cards (D142): "Set aside" when every card is, "1 set aside" when one of two is;
 * "Flagged" / "1 flagged" the same way. `lead` goes first ("Both directions", "Reverse card").
 */
export function rowTags(cards: readonly Marked[], lead: readonly string[] = []): string[] {
  const aside = cards.filter((c) => c.setAside).length;
  const flagged = cards.filter((c) => c.flagged).length;
  const out = [...lead];
  if (aside > 0) out.push(aside === cards.length ? 'Set aside' : `${aside} set aside`);
  if (flagged > 0) out.push(flagged === cards.length ? 'Flagged' : `${flagged} flagged`);
  return out;
}

/** Text boxes grow to fit, so the whole answer shows while you fix it. */
function grow(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
}

/**
 * How the sheet closed: Cancel (or a scrim tap with no change); saved, with the note and its cards as stored
 * and the deck's card count (`cardsChanged` when Both directions added or removed the reverse card); deleted;
 * or the card was gone.
 */
export type EditResult =
  | { kind: 'cancel' }
  | { kind: 'saved'; note: Note; cards: Card[]; count: number; cardsChanged: boolean }
  | { kind: 'deleted' }
  | { kind: 'missing' };

type MarkState = Marked & { id: string; slot: CardSlot };

const REVERSE_LINE = {
  fwd: 'This card has a reverse card. Changes show on both.',
  rev: 'This is a reverse card: its question is the Back. Changes show on both cards.',
} as const;

/** R-C3 §11.7: a blank's words in a line or a title, cut at 32 characters with "…". */
export function quoted(words: string): string {
  const w = words.trim();
  return `“${w.length > 32 ? `${w.slice(0, 32).trimEnd()}…` : w}”`;
}

/** "“ATP”", "“ATP” and “glucose”", "“A”, “B” and “C”". */
function quotedList(words: readonly string[]): string {
  const q = words.map(quoted);
  return q.length <= 1 ? (q[0] ?? '') : `${q.slice(0, -1).join(', ')} and ${q[q.length - 1]}`;
}

/** R-C3 §11.4: the review-mode line on a Cloze card. */
function clozeReviewLine(n: number): string {
  return n >= 2 ? `This front makes ${n} cards, and changes show on all of them. To add or remove a blank, use the deck page.` : 'To add or remove a blank, use the deck page.';
}

export function EditSheet({
  row,
  onClose,
  mode = 'deck',
  slot = 'fwd',
}: {
  row: NoteRow;
  onClose: (result: EditResult) => void;
  mode?: 'deck' | 'review';
  /** Review mode: the card on screen (forward or reverse), for its line. */
  slot?: CardSlot;
}) {
  const { db, scheduler } = useApp();
  const { note } = row;
  /** R-C3: a Cloze card (its note's kind): Extra, no boxes, Make blank in deck mode. */
  const isCloze = note.kind === 'cloze';
  const [front, setFront] = useState(note.front);
  const [back, setBack] = useState(note.back);
  /** Whether the row had its reverse card when the sheet opened (kept for the sheet's life). */
  const [initialBoth] = useState(() => row.cards.some((c) => c.slot === 'rev'));
  /** R-C1: Both directions (deck mode only). */
  const [both, setBoth] = useState(initialBoth);
  /** R-C2 (D145): Type the answer (deck mode only), as the sheet opened and now; the Also accept fields' text. */
  const [initialType] = useState(() => note.answerMode === 'type');
  const [typed, setTyped] = useState(initialType);
  const [initialAccept] = useState<Record<AcceptSide, string>>(() => ({ back: acceptText(note.acceptBack), front: acceptText(note.acceptFront) }));
  const [accept, setAccept] = useState(initialAccept);
  const [acceptError, setAcceptError] = useState<AcceptError | null>(null);
  /** An Also accept field has focus: Bold and List are off (plain lines). */
  const [acceptFocus, setAcceptFocus] = useState(false);
  const acceptBackRef = useRef<HTMLTextAreaElement>(null);
  const acceptFrontRef = useRef<HTMLTextAreaElement>(null);
  const typeRef = useRef<HTMLInputElement>(null);
  const holdTop = useHoldTop();
  /** One line above Save changes: a failed save (red), or why a scrim tap or Escape didn't close (ink). */
  const [status, setStatusState] = useState<{ kind: 'error' | 'note'; text: string } | null>(null);
  const [invalid, setInvalid] = useState<'front' | 'back' | null>(null);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  /** Set in the same tick as the tap, so a second Save changes or Delete card before the next render does nothing (CR-1 M4). */
  const busyRef = useRef(false);
  /**
   * "Delete the reverse card?": open with the reverse card's review count. R-C3: "Delete the card that asks for …?" /
   * "Delete 2 cards?", with the removed blanks' words.
   */
  const [confirm, setConfirm] = useState<{ reviews: number; removed?: string[] } | null>(null);
  /**
   * From 48em the sheet is a centred dialog, which would grow both ways when a line appears. Before the
   * first line, its bottom edge is held where it is, so it grows upward and Save changes doesn't move.
   */
  const [heldBottom, setHeldBottom] = useState<number | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const frontRef = useRef<HTMLTextAreaElement>(null);
  const backRef = useRef<HTMLTextAreaElement>(null);
  const boxRef = useRef<HTMLInputElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  /** UI-CRIT-19G 2 (D146(2)): the footer (status line, Bold and List, Save changes), sticky at the sheet's bottom. */
  const footerRef = useRef<HTMLDivElement>(null);
  /** Where focus goes once the confirm has closed: the box (Cancel), Front (R-C3: Cancel on a removed blank) or Save changes (a failed save). */
  const afterConfirm = useRef<'box' | 'front' | 'save' | null>(null);
  // The tab bar and sidebar are inert while the sheet is open, like the screen behind it (CR-4 m2).
  useHoldNav();

  // R-B §3: Bold and List act on the field focused last; their edits set the same state typing does.
  const setField = useCallback((field: Field, value: string) => (field === 'front' ? setFront(value) : setBack(value)), []);
  /**
   * R-C3 §2: a new blank's number is 1 + the highest among the stored slots and every number this edit has used (a
   * number removed in this edit never comes back in it). Bold refuses on a blank in either mode.
   */
  const highWater = useRef(sheetReserve(0, note.front, row.cards.map((c) => c.slot)));
  useEffect(() => {
    highWater.current = sheetReserve(highWater.current, front);
  }, [front]);
  /** R-C3 §11.4: a key's ink line goes with the next bar press or Front edit (a save's red line, or "Not closed", stays). */
  const clearKeyLine = () => {
    if (status?.kind === 'note' && Object.values(KEY_LINE).includes(status.text)) setStatus(null);
  };
  const blankOpts: BlankOptions | undefined = isCloze
    ? {
        reserved: () => [highWater.current],
        onRefuse: (reason) => setStatus({ kind: 'note', text: KEY_LINE[reason] }),
        onPress: clearKeyLine,
        extraAlways: true,
      }
    : undefined;
  const fmt = useFormatting(frontRef, backRef, setField, blankOpts);
  useLayoutEffect(() => {
    grow(frontRef.current);
    grow(backRef.current);
  }, [front, back]);

  // R-B §4: the same question in any other written card (this one left out), or the tip.
  const others = useLiveQuery(async () => ({ notes: await db.notes.toArray(), decks: await db.decks.toArray() }), [db]);
  const fronts = useMemo(() => indexFronts(others?.notes ?? []), [others]);
  const [tipHidden, setTipHidden] = useState(false);
  const dup = findDuplicate(front, fronts, { deckId: note.deckId, ignoreId: note.id });
  const dupDeck = dup ? others?.decks.find((d) => d.id === dup.deckId) : undefined;
  // R-C3 §6: no two-questions tip while the front has a blank.
  const frontNote: FrontNoteKind =
    dup && dupDeck ? { kind: 'duplicate', deck: dupDeck } : !tipHidden && countStarts(front) === 0 && isMultiPart(front) ? { kind: 'tip', questions: questionCount(front) } : null;

  // R-A (plan §6), deck mode: the cards' marks, with Bring card back and Remove flag. Each saves at once;
  // the sheet stays open and the typed text is untouched. The block shows if a card opened with a mark.
  const [marks, setMarks] = useState<MarkState[]>(() =>
    row.cards.map((c) => ({ id: c.id, slot: c.slot, ...marksOf(c) })),
  );
  const [showMarks] = useState(() => mode === 'deck' && row.cards.some((c) => c.suspendedAt != null || c.flaggedAt != null));
  const [markStatus, setMarkStatus] = useState<{ kind: 'error' | 'note'; text: string } | null>(null);
  const flagPill = useRef<HTMLButtonElement>(null);
  /** After a pill saves, focus moves to the next pill, or the heading if none is left. */
  const [markFocus, setMarkFocus] = useState<'flag' | 'title' | null>(null);
  useEffect(() => {
    if (markFocus === null) return;
    (markFocus === 'flag' ? flagPill.current : titleRef.current)?.focus({ preventScroll: true });
  }, [markFocus, marks]);
  const asideIds = marks.filter((m) => m.setAside).map((m) => m.id);
  const flaggedIds = marks.filter((m) => m.flagged).map((m) => m.id);
  const pair = row.cards.length > 1;
  /** Which Also accept fields are on screen: deck mode follows the boxes; review mode shows a typed card's. */
  const acceptShown = mode === 'deck' ? { back: typed, front: typed && both } : { back: initialType, front: initialType && pair };

  async function unmark(which: 'aside' | 'flag') {
    if (busyRef.current) return;
    const ids = which === 'aside' ? asideIds : flaggedIds;
    if (ids.length === 0) return;
    busyRef.current = true;
    setMarkStatus(null);
    const two = ids.length > 1;
    const button = pillLabel(which, ids.length);
    try {
      const status = which === 'aside' ? await bringBack(db, ids, new Date()) : await setFlag(db, ids, false, new Date());
      busyRef.current = false;
      if (status === 'missing') {
        onClose({ kind: 'missing' });
        return;
      }
      const next = marks.map((m) => (ids.includes(m.id) ? (which === 'aside' ? { ...m, setAside: false } : { ...m, flagged: false }) : m));
      setMarks(next);
      setMarkStatus({
        kind: 'note',
        text: which === 'aside' ? (two ? "Brought back. They're in your reviews again." : "Brought back. It's in your reviews again.") : two ? 'Flags removed.' : 'Flag removed.',
      });
      setMarkFocus(which === 'aside' && next.some((m) => m.flagged) ? 'flag' : 'title');
    } catch (err) {
      busyRef.current = false;
      setMarkStatus({ kind: 'error', text: isQuotaError(err) ? OUT_OF_SPACE : notSaved(button) });
    }
  }

  useEffect(() => {
    grow(frontRef.current);
    grow(backRef.current);
    const el = backRef.current;
    if (el) {
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, []);

  // The confirm has closed: focus goes back where the plan says (the box after Cancel, Save changes after a
  // failure), in the commit that lifts `inert` from the sheet (CR-13 m6).
  useLayoutEffect(() => {
    const target = afterConfirm.current;
    if (confirm !== null || target === null) return;
    afterConfirm.current = null;
    (target === 'box' ? boxRef.current : target === 'front' ? frontRef.current : saveRef.current)?.focus({ preventScroll: true });
  }, [confirm]);

  // D146(2): focus scrolls 12px clear of the sticky footer (app.css's scroll-padding-bottom reads --save-h, the
  // footer's height, kept here as a status line or a wrapping format bar changes it).
  useLayoutEffect(() => {
    const el = sheet.current;
    const footer = footerRef.current;
    if (!el || !footer) return;
    const set = () => el.style.setProperty('--save-h', `${footer.offsetHeight}px`);
    set();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(set);
    ro.observe(footer);
    return () => ro.disconnect();
  }, []);

  /**
   * D146(2): whatever Tab reaches ends up 12px clear of the footer, with the least scroll. The browser scrolls before
   * focus moves, and its own choice for something under the footer (which sits inside the scroll-padding) is to
   * centre it; so the scroll from before the Tab is put back and the control is scrolled into view by the nearest
   * amount, which honours the sheet's scroll-padding-bottom, all in the same frame. A control in the footer is always
   * in view, so the sheet just stays where it was. A tapped field: a textarea's own focus scroll only reveals its
   * caret line, leaving the rest of the box under the footer, so once focus has settled it's scrolled the same way.
   */
  const revealFrame = useRef(0);
  /** The sheet's scroll when Tab or Shift+Tab was pressed. */
  const scrollAtTab = useRef<number | null>(null);
  useEffect(() => () => cancelAnimationFrame(revealFrame.current), []);
  function onSheetFocus(e: FocusEvent<HTMLDivElement>) {
    const el = e.target;
    const box = sheet.current;
    const keep = scrollAtTab.current;
    scrollAtTab.current = null;
    cancelAnimationFrame(revealFrame.current);
    if (!box || !(el instanceof HTMLElement)) return;
    if (keep !== null) {
      box.scrollTop = keep;
      // The heading row (Cancel, after Tab wraps round): the sheet's top, grip included.
      if (el.closest('.sheet-head')) box.scrollTop = 0;
      else if (!footerRef.current?.contains(el)) el.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (!(el instanceof HTMLTextAreaElement)) return;
    revealFrame.current = requestAnimationFrame(() => {
      if (document.activeElement === el) el.scrollIntoView({ block: 'nearest' });
    });
  }

  /**
   * A status line that appears, changes or goes changes the footer's height. Stuck to the sheet's bottom, the
   * footer grows upward and Save changes stays put; so it does in a sheet that fits (it grows upward, D61, or holds
   * its bottom edge from 48em). Only a footer in the flow (the sheet scrolled to its end) would move Save changes:
   * the sheet then scrolls by as much as the footer grew, which puts it back exactly (UI-CRIT-1 required 1).
   */
  const saveHold = useRef<{ top: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const h = saveHold.current;
    saveHold.current = null;
    const el = sheet.current;
    const footer = footerRef.current;
    const btn = saveRef.current;
    if (!h || !el || !footer || !btn) return;
    if (Math.abs(btn.getBoundingClientRect().top - h.top) < 0.5) return;
    el.scrollTop += footer.offsetHeight - h.height;
  });

  // CR-19J 2: after the footer has settled (above), focus and the stopped save's line.
  const revealAcceptError = useRevealAcceptError(acceptError, {
    both: { id: 'e-both', ref: boxRef },
    type: { id: 'e-type', ref: typeRef },
    fields: { idPrefix: 'e-accept', back: acceptBackRef, front: acceptFrontRef },
  });

  function setStatus(next: { kind: 'error' | 'note'; text: string } | null) {
    const el = sheet.current;
    if (next && heldBottom === null && el && window.matchMedia(WIDE).matches) {
      setHeldBottom(Math.max(0, window.innerHeight - el.getBoundingClientRect().bottom));
    }
    const btn = saveRef.current;
    const footer = footerRef.current;
    if ((next?.text ?? null) !== (status?.text ?? null) && btn && footer) saveHold.current = { top: btn.getBoundingClientRect().top, height: footer.offsetHeight };
    setStatusState(next);
  }
  const fail = (text: string) => setStatus({ kind: 'error', text });

  /** R-C3 §11.4: a refused save: the red line, Front invalid and focused, the offending blank's markup selected. */
  function refuseBlanks(r: SaveRefusal) {
    setInvalid('front');
    fail(saveLine(r));
    const el = frontRef.current;
    el?.focus();
    if (el && r.at) el.setSelectionRange(r.at[0], r.at[1]);
  }

  /**
   * R-C3: what a save of this front would refuse, checked before it's sent (the save checks it again): the parser's
   * problems and no blank left (deck mode), any change to the blanks' numbers (review mode), or blanks typed into a
   * Basic card beyond its stored front's.
   */
  function blankRefusal(): SaveRefusal | null {
    if (!isCloze) return countStarts(front) > countStarts(note.front) ? { kind: 'gain' } : null;
    // The field as typed, so a problem's position is the field's (outer spaces don't change what's refused).
    const parse = blanksOf(front);
    if (mode === 'review') {
      const stored = new Set(row.cards.map((c) => c.slot as string));
      const same = !parse.problem && parse.blanks.length === stored.size && parse.blanks.every((b) => stored.has(slotOf(b.n)));
      return same ? null : { kind: 'locked', at: parse.problem?.at };
    }
    if (parse.problem) return parse.problem;
    return parse.blanks.length === 0 ? { kind: 'zero' } : null;
  }

  /**
   * `confirmed`: Delete reverse card was tapped in the confirm, so the reverse card's reviews it named may go.
   * D143(3): Both directions goes into the save only when the box changed, so a text-only save never adds or
   * removes a reverse card another tab changed meanwhile. Turning it off passes the review count the confirm
   * showed (0 when it didn't ask); the save itself counts again and, finding more, writes nothing and asks
   * (again) with the new number. D142: it asks only when the reverse card has reviews to lose.
   */
  async function save(confirmed = false) {
    if (busyRef.current) return;
    setStatus(null);
    const refusal = blankRefusal();
    if (refusal) {
      refuseBlanks(refusal);
      return;
    }
    // R-C3: a Cloze card's Extra may be empty.
    const empty = !cleanSide(front) ? 'front' : !isCloze && !cleanSide(back) ? 'back' : null;
    if (empty) {
      setInvalid(empty);
      fail(`Not saved: the ${empty} is empty.`);
      (empty === 'front' ? frontRef : backRef).current?.focus();
      return;
    }
    // R-C2 (D145): an Also accept field on screen with more than 10 lines: nothing saves, focus goes there.
    // D146(4), (6): a list an unticked box hides, with more than 10: nothing saves either; the line goes under that
    // box, which takes focus, and the text stays as typed. Focus moves once the line is drawn (CR-19J 2).
    const plan = isCloze ? { error: null, lists: { back: undefined, front: undefined } } : acceptForSave(accept, acceptShown);
    if (plan.error) {
      setInvalid(null);
      revealAcceptError();
      setAcceptError(plan.error);
      return;
    }
    setAcceptError(null);
    busyRef.current = true;
    setBusy('save');
    const structure = mode === 'deck' && !isCloze && both !== initialBoth ? both : undefined;
    const reverseReviews = confirmed && confirm ? confirm.reviews : 0;
    // R-C3: the removed blanks' review count the confirm showed (0 when it didn't ask); the save counts again.
    const removedReviews = confirmed && confirm?.removed ? confirm.reviews : 0;
    // Like Both directions (D143(3)), the box and each list go into the save only when they changed, so a save
    // never puts back what another tab changed meanwhile.
    const type = mode === 'deck' && !isCloze && typed !== initialType ? typed : undefined;
    const listChange = (side: AcceptSide) => {
      const lines = plan.lists[side];
      const stored = (side === 'back' ? note.acceptBack : note.acceptFront) ?? [];
      return lines === undefined || (lines.length === stored.length && lines.every((x, i) => x === stored[i])) ? undefined : lines;
    };
    try {
      const res = await saveNoteText(
        db,
        scheduler,
        note.id,
        { front, back, both: structure, reverseReviews, type, acceptBack: listChange('back'), acceptFront: listChange('front'), removedReviews, reviewMode: mode === 'review' },
        new Date(),
      );
      if (res.status === 'confirm') {
        busyRef.current = false;
        setBusy(null);
        setConfirm({ reviews: res.reviews, ...(res.removed ? { removed: res.removed } : {}) });
        return;
      }
      // R-C3: a blank removed and another added keeps the count but changes the cards.
      const cardsChanged = res.status === 'saved' && (res.cards.length !== row.cards.length || res.cards.some((c) => !row.cards.some((r) => r.id === c.id)));
      if (res.status === 'missing') onClose({ kind: 'missing' });
      else onClose({ kind: 'saved', note: res.note, cards: res.cards, count: res.count, cardsChanged });
    } catch (err) {
      if (err instanceof EmptySideError) fail(`Not saved: the ${err.side} is empty.`);
      else if (err instanceof ClozeError) refuseBlanks({ ...err.refusal, at: blanksOf(front).problem?.at });
      else if (err instanceof AcceptListError) setAcceptError({ side: err.side, count: err.count });
      else fail(isQuotaError(err) ? OUT_OF_SPACE : notSaved('Save changes'));
      busyRef.current = false;
      setBusy(null);
      if (confirmed) {
        afterConfirm.current = 'save';
        setConfirm(null);
      }
    }
  }

  // R-C3 §11.7: a Cloze row with N ≥ 2 blanks deletes all N cards ("Delete 3 cards"); deleteNote is the same.
  const many = isCloze && row.cards.length > 1;
  const deleteLabel = many ? `Delete ${cardsText(row.cards.length)}` : pair ? 'Delete both cards' : 'Delete card';
  async function remove() {
    if (busyRef.current) return;
    setStatus(null);
    const ask = many
      ? `Delete these ${cardsText(row.cards.length)}? Their reviews go too. This can't be undone.`
      : pair
        ? "Delete both cards? Their reviews go too. This can't be undone."
        : "Delete this card? This can't be undone.";
    if (!window.confirm(ask)) return;
    busyRef.current = true;
    setBusy('delete');
    try {
      const status = await deleteNote(db, note.id);
      onClose(status === 'deleted' ? { kind: 'deleted' } : { kind: 'missing' });
    } catch {
      fail(`Not deleted. Tap ${deleteLabel} again.`);
      busyRef.current = false;
      setBusy(null);
    }
  }

  // D61(7): the scrim (and Escape, its keyboard twin) closes the sheet only when nothing has changed.
  // With changes the sheet stays open, and Cancel is the way out, so a stray tap can't lose an edit.
  // The line says so (UI-CRIT-1 required 1), and focus goes to the heading, not a field, so a phone
  // doesn't raise its keyboard. R-C1: a changed Both directions box is a change too.
  const changed =
    front !== note.front ||
    back !== note.back ||
    (mode === 'deck' && !isCloze && (both !== initialBoth || typed !== initialType)) ||
    accept.back !== initialAccept.back ||
    accept.front !== initialAccept.front;
  function dismiss() {
    if (busyRef.current) return;
    if (!changed) {
      onClose({ kind: 'cancel' });
      return;
    }
    setStatus({ kind: 'note', text: 'Not closed. Tap Save changes to keep your edits, or Cancel.' });
    titleRef.current?.focus({ preventScroll: true });
  }

  // Tab stays inside the sheet (everything behind it is inert). The heading, focused after a scrim tap
  // or Escape, sits before the first control, so Shift+Tab from it wraps to the last one (CR-2 m2).
  /** Ctrl/⌘+Enter saves (not while composing, not on a held key's repeat); Enter on a list line goes on with it. */
  function onFieldKey(e: KeyboardEvent<HTMLTextAreaElement>, field: Field) {
    if (e.key !== 'Enter' || isComposing(e)) return;
    if (isSaveChord(e)) {
      e.preventDefault();
      if (!e.repeat) void save();
      return;
    }
    if (e.shiftKey || e.altKey) return;
    fmt.listKey(e, field);
  }

  /** R-C2: Ctrl/⌘+Enter saves from an Also accept field; Enter makes a new line there. */
  function onAcceptKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || isComposing(e) || !isSaveChord(e)) return;
    e.preventDefault();
    if (!e.repeat) void save();
  }

  function setAcceptText(side: AcceptSide, text: string) {
    setAccept((cur) => ({ ...cur, [side]: text }));
    if (acceptError?.side === side) setAcceptError(null);
  }

  const acceptFields = (indented: boolean) => (
    <AcceptFields
      idPrefix="e-accept"
      back={accept.back}
      front={accept.front}
      showFront={acceptShown.front}
      onChange={setAcceptText}
      error={acceptError}
      backRef={acceptBackRef}
      frontRef={acceptFrontRef}
      onFocusChange={setAcceptFocus}
      onKeyDown={onAcceptKey}
      indented={indented}
    />
  );

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      dismiss();
      return;
    }
    if (e.key !== 'Tab' || !sheet.current) return;
    scrollAtTab.current = sheet.current.scrollTop;
    const items = [...sheet.current.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, input:not([disabled])')];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const onControl = items.some((el) => el === active);
    if (e.shiftKey && (active === first || !onControl)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !onControl)) {
      e.preventDefault();
      first.focus();
    }
  }

  const asideLine =
    asideIds.length === 0
      ? null
      : asideIds.length === marks.length
        ? marks.length > 1
          ? "They don't come up in reviews until you bring them back."
          : "It doesn't come up in reviews until you bring it back."
        : isCloze
          ? asideIds.length === 1
            ? `The card that asks for ${quoted(faceOf(note, marks.find((m) => m.setAside)!.slot).answer)} doesn't come up in reviews until you bring it back.`
            : `${asideIds.length} of these ${cardsText(marks.length)} don't come up in reviews until you bring them back.`
          : marks.find((m) => m.setAside)?.slot === 'rev'
            ? "The reverse card doesn't come up in reviews until you bring it back."
            : "The card that asks the front doesn't come up in reviews until you bring it back.";

  /** The pills (D142, R-C3 §11.7): one card, both of a reverse pair, or N of a Cloze card's. */
  function pillLabel(which: 'aside' | 'flag', n: number): string {
    if (which === 'aside') return n <= 1 ? 'Bring card back' : isCloze ? `Bring ${cardsText(n)} back` : 'Bring both back';
    return n <= 1 ? 'Remove flag' : isCloze ? `Remove ${n} flags` : 'Remove both flags';
  }

  return (
    <>
      <div className="scrim" onClick={dismiss} />
      <div
        className={heldBottom === null ? 'sheet' : 'sheet is-held'}
        style={heldBottom === null ? undefined : ({ '--held-bottom': `${heldBottom}px` } as CSSProperties)}
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        onKeyDown={onKeyDown}
        onFocus={onSheetFocus}
        inert={confirm !== null || undefined}
      >
        <span className="grip" aria-hidden="true" />
        <div className="sheet-head">
          <h2 className="t-title" id="sheet-title" ref={titleRef} tabIndex={-1}>
            Edit card
          </h2>
          <button className="btn-text" type="button" onClick={() => onClose({ kind: 'cancel' })}>
            Cancel
          </button>
        </div>
        {mode === 'review' && isCloze && <p className="pair-line">{clozeReviewLine(row.cards.length)}</p>}
        {mode === 'review' && !isCloze && pair && <p className="pair-line">{REVERSE_LINE[slot === 'rev' ? 'rev' : 'fwd']}</p>}
        {showMarks && (
          <div className="mark-block">
            <Tags words={rowTags(marks)} />
            {/* UI-CRIT-19A O5: the result line sits right under the tags it changed, not under the pills,
                where "Brought back." read as Remove flag's result. */}
            <p className={markStatus ? `status is-${markStatus.kind}` : 'status'} role="status" aria-live="polite">
              {markStatus?.text}
            </p>
            {asideLine && <p className="t-secondary mark-line">{asideLine}</p>}
            {(asideIds.length > 0 || flaggedIds.length > 0) && (
              <div className="mark-pills">
                {asideIds.length > 0 && (
                  <button className="btn btn-secondary btn-compact" type="button" onClick={() => void unmark('aside')} disabled={busy !== null}>
                    {pillLabel('aside', asideIds.length)}
                  </button>
                )}
                {flaggedIds.length > 0 && (
                  <button className="btn btn-secondary btn-compact" type="button" ref={flagPill} onClick={() => void unmark('flag')} disabled={busy !== null}>
                    {pillLabel('flag', flaggedIds.length)}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        <div className="compose">
          <div className="field">
            <label htmlFor="e-front">Front</label>
            <textarea
              ref={frontRef}
              className="input front"
              id="e-front"
              rows={1}
              value={front}
              aria-invalid={invalid === 'front' || undefined}
              aria-describedby="e-front-note"
              onKeyDown={(e) => onFieldKey(e, 'front')}
              onChange={(e) => {
                setFront(e.target.value);
                if (!e.target.value) setTipHidden(false);
                if (invalid === 'front') setInvalid(null);
                // CR-20A F2: a key's ink line clears on the next Front edit, as on Add card.
                clearKeyLine();
                grow(e.target);
              }}
            />
            <FrontNote
              id="e-front-note"
              note={frontNote}
              onHideTip={(fromKeyboard) => {
                setTipHidden(true);
                if (fromKeyboard) backRef.current?.focus();
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="e-back">
              {isCloze ? (
                <>
                  Extra <span className="opt">(optional)</span>
                </>
              ) : (
                'Back'
              )}
            </label>
            <textarea
              ref={backRef}
              className="input back"
              id="e-back"
              rows={3}
              value={back}
              aria-invalid={invalid === 'back' || undefined}
              aria-describedby="e-back-hint"
              onKeyDown={(e) => onFieldKey(e, 'back')}
              onChange={(e) => {
                setBack(e.target.value);
                if (invalid === 'back') setInvalid(null);
                grow(e.target);
              }}
            />
            {/* Round 1 plan §7: the sheet shows the marks as typed, with the same hint as Add card. */}
            <p className="helper format-hint" id="e-back-hint">
              {isCloze ? EXTRA_HINT : FORMAT_HINT}
            </p>
            {mode === 'deck' && !isCloze && (
              <BothBox
                id="e-both"
                checked={both}
                onChange={(v) => {
                  holdTop(boxRef.current);
                  setBoth(v);
                  // Ticking shows the Front list the box's line was about.
                  if (acceptError?.hidden === 'both') setAcceptError(null);
                }}
                disabled={busy !== null}
                inputRef={boxRef}
                help={initialBoth ? BOTH_HELP_HAS_REVERSE : BOTH_HELP_ADD_REVERSE}
                hiddenError={acceptError?.hidden === 'both' ? acceptError.count : null}
              />
            )}
            {isCloze ? null : mode === 'deck' ? (
              <TypeBox
                id="e-type"
                checked={typed}
                inputRef={typeRef}
                disabled={busy !== null}
                onChange={(v) => {
                  holdTop(typeRef.current);
                  setTyped(v);
                  if (!v) setAcceptFocus(false);
                  // Unticking hides a field's line; ticking shows the list the box's line was about.
                  setAcceptError(null);
                }}
                hiddenError={acceptError?.hidden === 'type' ? acceptError.count : null}
              >
                {acceptFields(true)}
              </TypeBox>
            ) : (
              initialType && acceptFields(false)
            )}
          </div>
        </div>
        {/* One line for both buttons, inside the dialog (aria-modal hides everything outside it). */}
        <div className="sheet-save" ref={footerRef}>
          <p className={status ? `status is-${status.kind}` : 'status'} role="status" aria-live="polite">
            {status?.text}
          </p>
          <FormatBar fmt={fmt} plain={acceptFocus} blank={mode === 'deck' && isCloze} />
          <button className="btn btn-primary" type="button" ref={saveRef} onClick={() => void save()} disabled={busy !== null} aria-keyshortcuts="Control+Enter Meta+Enter">
            Save changes
          </button>
        </div>
        {/* D120: no Delete card in the review (it would shift the queue, Done's count and the XP ledger). */}
        {mode === 'deck' && (
          <button className="btn-text" type="button" onClick={remove} disabled={busy !== null} style={{ justifySelf: 'center' }}>
            {deleteLabel}
          </button>
        )}
      </div>
      {confirm && !confirm.removed && (
        <ConfirmSheet
          // A new count (the reverse card was rated in another tab since it asked) is a new question: it opens
          // afresh, focus on Cancel, and is read out again.
          key={confirm.reviews}
          title="Delete the reverse card?"
          body={[
            `This deletes the reverse card and its ${plural(confirm.reviews, 'review')}. The card that asks the front stays, with its reviews.`,
            "Your XP, level, streak and days studied are counted from what's saved, so they can change. This can't be undone.",
          ]}
          action="Delete reverse card"
          busy={busy !== null}
          onConfirm={() => void save(true)}
          onCancel={() => {
            afterConfirm.current = 'box';
            setConfirm(null);
          }}
        />
      )}
      {confirm?.removed && (
        <ConfirmSheet
          // R-C3 §11.7: removed blanks whose cards have reviews. A new count is a new question (as above).
          key={`${confirm.reviews}:${confirm.removed.length}`}
          title={confirm.removed.length === 1 ? `Delete the card that asks for ${quoted(confirm.removed[0])}?` : `Delete ${cardsText(confirm.removed.length)}?`}
          body={[
            confirm.removed.length === 1
              ? `You removed this blank, so its card and its ${plural(confirm.reviews, 'review')} go. The other blanks keep their cards and reviews.`
              : `You removed the blanks ${quotedList(confirm.removed)}, so their ${cardsText(confirm.removed.length)} and ${plural(confirm.reviews, 'review')} go. The other blanks keep their cards and reviews.`,
            "Your XP, level, streak and days studied are counted from what's saved, so they can change. This can't be undone.",
          ]}
          action={confirm.removed.length === 1 ? 'Delete card' : `Delete ${cardsText(confirm.removed.length)}`}
          busy={busy !== null}
          onConfirm={() => void save(true)}
          onCancel={() => {
            // Nothing saved; focus back on Front.
            afterConfirm.current = 'front';
            setConfirm(null);
          }}
        />
      )}
    </>
  );
}
