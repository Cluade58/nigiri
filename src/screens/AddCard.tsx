// Add card (spec §1, the card flow; mockups/add-card.html). In a deck it adds to that deck; from
// Today it asks which deck first. Save card, or the keyboard's done key, saves; the form clears and
// stays open with the cursor on Front (D18). A half-typed card waits as a draft (D24).
// Round 1 plan §6: cards saved since this screen opened are listed under the form ("Added this time"),
// newest first; tap one to edit or delete it in the edit sheet. Nothing about the list is stored.
// Plan §7: a hint under Back says how to make bold text and lists.
// D81: when the cards written on this visit take you to a new rank, the Added header says so, with the
// 56px badge. Worked out from XP when the screen opened and XP now; nothing is stored.
// Nigi (D105 item 4): after the very first card ever saved on this device, a small cheer and "Your first
// card. The hard part's done." beside "Added this time", under the form: never in it, and focus and
// the card flow (spec §1) are unchanged. Once per device.
// R-B (D137, D138; mockups/r-b-plan.md §1, §3, §4): the sticky zone holds the status line, the format bar
// (Bold, List, Preview) and Save card; Ctrl/⌘+Enter saves from either field; Enter on a list line carries
// the list on. Every save goes through saveCards with the draft's id, so a retry can't make a second
// card. One note under Front: the same question already saved (Show it), or the multi-part tip. "Paste a
// list" in the header's right slot opens Paste a list; the half-typed card stays as its draft.
// R-C1 (D140, D142; mockups/r-c1-plan.md §6): the Both directions box under Back's hint also makes the reverse
// card ("Save 2 cards"; "Saved 2 cards. Biology has 14 cards."). It keeps its state for the next card on this
// visit, and the draft keeps it; a new visit with no draft starts unticked. Added this time lists one row per
// written card, tagged "Both directions", +15 XP each (writing XP counts notes). Preview shows the forward card.
// R-C2 (D144, D145; mockups/r-c2-plan.md §3): Type the answer, 12px under Both directions' helper, with its Also
// accept fields while ticked ("Also accept for Front" too with Both directions). The box keeps its state for the
// visit like Both directions; the draft keeps it and the fields' text. More than 10 lines in a field on screen:
// nothing saves, that field says so and takes focus. Bold and List turn off while an Also accept field has focus.
// The rows are tagged "Type the answer" after "Both directions".
// R-C2 pass 2 (D146(4)): a list the unticked box hides with more than 10 lines stops the save too; the line goes
// under the box ("Also accept has 12 lines. Up to 10. Tick Type the answer to change it."), which takes focus.
// R-C2 pass 3 (D146(6), CR-19J 2): Front's list hidden only by an unticked Both directions stops it the same way,
// under that box; focus moves to the box or field once the line is drawn, and the line scrolls clear of the zone.
// R-C3 (D152, D154; mockups/r-c3-plan.md §1, §11): Make blank, the bar's fourth key, makes a blank of Front's
// selection. No switch: a front with a blank is Cloze. While Front has a blank start, Back is "Extra (optional)",
// Both directions and Type the answer give their place to one line (their state is kept; on desktop the place keeps
// their height), the tip is hidden, and the button counts the blanks ("Save 3 cards"). A refused key leaves an ink
// line in the zone's status line; a refused save a red one, with Front invalid and the bad blank selected. The row
// in Added this time shows each blank as […] and is tagged "3 blanks". Basic is exactly as before.
// R-H (D192; mockups/r-h-plan.md §5.1): once the saved deck has cards due, "Review 3 cards" sits beside the saved line
// (the duplicate line's pattern), outside its live region, so nothing new is announced. N is the deck page's count at
// the later of the minute tick and the last save (dueAfterSave); it follows the live data (a delete in the edit
// sheet updates or hides it) and is never 0. It leads to that deck's review and keeps the draft, as Paste a list does.
// Focus scrolls 12px clear of the sticky zone's measured height (--zone-h), not a fixed 190px.
// R-H pass 2 (D196): the row comes after Save card in the DOM, placed by CSS order (phones: the top of the zone), so Tab
// follows the screen on desktop. The count is read and counted at one moment (the later of the tick and the save);
// until that read has the new save, the row keeps what it showed at the tap, so it doesn't blink. A field that gains
// focus while the zone is sticky scrolls clear of it, however focus got there.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type FormEvent, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { Link, Navigate, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../app/context';
import { useNow } from '../app/hooks';
import { AcceptFields, BOTH_LABEL, BothBox, TYPE_LABEL, TypeBox, growToFit, useHoldTop, useRevealAcceptError } from '../components/BothBox';
import { FormatBar, isComposing, isSaveChord, useFormatting, type BlankOptions, type Field } from '../components/FormatBar';
import { CheckChip, Chevron } from '../components/Icons';
import { deckStyle } from '../components/deckStyle';
import { NBSP, OUT_OF_SPACE, cards, notSaved } from '../lib/copy';
import type { Card, Deck, Note } from '../lib/db';
import { clearDraft, draftFor, writeDraft } from '../lib/draft';
import { isQuotaError } from '../lib/errors';
import { newId } from '../lib/ids';
import { useKeyboardOffset } from '../lib/keyboardOffset';
import { findDuplicate, indexFronts, isMultiPart, questionCount } from '../lib/quality';
import { AcceptListError, ClozeError, EmptySideError, MissingDeckError, addCard, cleanSide, isRetry } from '../lib/saves';
import { acceptForSave, type AcceptError, type AcceptSide } from '../lib/answerCheck';
import { KEY_LINE, blanksOf, blanksTag, clozeRow, saveLine, type SaveRefusal } from '../lib/cloze';
import { EXTRA_HINT, FORMAT_HINT, GapText, plainMarks } from '../lib/marks';
import { cardsOfNote, faceOf, type NoteRow } from '../lib/notes';
import { orderDecks } from '../lib/today';
import { dueAfterSave } from '../lib/deckRows';
import { loadSnapshot, loadXp } from '../lib/snapshot';
import { XP_PER_CARD, levelOf, rankIndex } from '../lib/xp';
import { RankIcon } from '../components/RankIcon';
import { NigiPose } from '../components/Nigi';
import { FIRST_CARD_LINE, markFirstCardShown, readFirstCardShown } from '../lib/onboarding';
import { EditSheet, Tags, type EditResult } from './EditSheet';
import { FrontNote, type Note as FrontNoteKind } from './FrontNote';
import { PreviewSheet } from './PreviewSheet';
import { useTitle } from './useTitle';

type Status =
  | { kind: 'none' }
  | { kind: 'saved'; deckId: string; deckName: string; count: number; n: number; made: number }
  | { kind: 'error'; text: string }
  /** R-C3 §11.4: why Make blank (or Bold on a blank) did nothing, in ink. Cleared by the next Front edit or bar press. */
  | { kind: 'note'; text: string };

/** R-C3 §11.3: Back's words while Front has a blank (its helper is marks.tsx's EXTRA_HINT). */
const EXTRA_PLACEHOLDER = "An example, or where it's from";
const CLOZE_BOX_LINE = "Blanks don't use Both directions or Type the answer.";

/** D156(2): Front grows with its text through CSS field-sizing where the browser offers it, else by hand (growToFit). */
const FIELD_SIZING = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('field-sizing', 'content');

type Side = 'front' | 'back';

/** R-H §5.1: "Review N cards" beside the saved line: the deck it's about and N (never 0). */
interface Route {
  deckId: string;
  n: number;
}

/**
 * One written card saved on this screen (a note and its cards). `edits` bumps when the edit sheet changed its
 * text (it gets the highlighter).
 */
interface Added {
  note: Note;
  cards: Card[];
  deck: Deck;
  edits: number;
}

export function AddCard({ deckId: fixedDeckId }: { deckId?: string }) {
  useTitle('Add card');
  const { db, scheduler } = useApp();
  const now = useNow();
  // R-B: every card too, for the same-question note.
  const lists = useLiveQuery(
    async () => ({ decks: await db.decks.toArray(), tests: await db.tests.toArray(), notes: await db.notes.toArray(), cards: await db.cards.toArray() }),
    [db],
  );
  const fromToday = fixedDeckId === undefined;
  const [params] = useSearchParams();

  // From Today nothing starts picked (D70(1)), unless Paste a list's Close brought a chip back (?deck=).
  const [picked, setPicked] = useState<string>(() => (fixedDeckId ? '' : (params.get('deck') ?? '')));
  // A deck that isn't there (deleted, or a stale address) counts as none picked.
  const deckId = fixedDeckId ?? (lists && !lists.decks.some((d) => d.id === picked) ? '' : picked);
  const [initial] = useState(() => {
    const d = fixedDeckId ?? picked;
    return d ? draftFor(d) : null;
  });
  const [front, setFront] = useState(() => initial?.front ?? '');
  const [back, setBack] = useState(() => initial?.back ?? '');
  /** R-B (D137): the id this card will get, made when the draft starts and renewed after each save. */
  const [draftId, setDraftId] = useState(() => initial?.id ?? newId());
  /** R-C1 (D142): Both directions. Kept for the next card on this visit; a new visit starts from the draft, or off. */
  const [both, setBoth] = useState(() => initial?.both ?? false);
  /** R-C2 (D145): Type the answer, kept for the visit like Both directions; its fields' text, per card. */
  const [typed, setTyped] = useState(() => initial?.type ?? false);
  const [accept, setAccept] = useState<Record<AcceptSide, string>>(() => ({ back: initial?.acceptBack?.join('\n') ?? '', front: initial?.acceptFront?.join('\n') ?? '' }));
  /**
   * A field on screen with more than 10 lines when Save card was tapped (cleared by typing in it), or (D146(4)) a
   * list hidden by the unticked box with more than 10 (cleared by the box), or (D146(6)) Front's, hidden only by an
   * unticked Both directions (cleared by either box).
   */
  const [acceptError, setAcceptError] = useState<AcceptError | null>(null);
  /** An Also accept field has focus: Bold and List are off (plain lines). */
  const [acceptFocus, setAcceptFocus] = useState(false);
  const acceptBackRef = useRef<HTMLTextAreaElement>(null);
  const acceptFrontRef = useRef<HTMLTextAreaElement>(null);
  const bothRef = useRef<HTMLInputElement>(null);
  const typeRef = useRef<HTMLInputElement>(null);
  const holdTop = useHoldTop();
  const [status, setStatus] = useState<Status>({ kind: 'none' });
  /**
   * R-H §5.1 (D192): the last successful save on this visit: when it was stamped (the tap) and the cards it made.
   * `seen` turns on once the live read below has those cards, so "Review N cards" never counts one save behind.
   * `held` (D196(7)): the route shown at the tap, kept until then.
   */
  const [lastSave, setLastSave] = useState<{ at: Date; ids: readonly string[]; seen: boolean; held: Route | null } | null>(null);
  const [invalid, setInvalid] = useState<Side | null>(null);
  const [deckError, setDeckError] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Set in the same tick as the tap, so a second submit before the next render does nothing (CR-1 M4). */
  const savingRef = useRef(false);
  const saves = useRef(0);
  const frontRef = useRef<HTMLTextAreaElement>(null);
  const backRef = useRef<HTMLTextAreaElement>(null);
  const firstChipRef = useRef<HTMLInputElement>(null);
  const [added, setAdded] = useState<Added[]>([]);
  const [editing, setEditing] = useState<NoteRow | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  /** Where focus goes once the edit sheet has closed and the form is no longer inert (CR-6 m2). */
  const pendingFocus = useRef<'opener' | 'front' | null>(null);
  /** Bumped when pendingFocus is set, so the effect below runs after that render. */
  const [focusTick, setFocusTick] = useState(0);
  const zoneRef = useRef<HTMLDivElement>(null);
  useKeyboardOffset(zoneRef);

  // R-H §5.1: focus scrolls 12px clear of the sticky zone (app.css's scroll-padding-bottom reads --zone-h, its height,
  // kept here as the status row, its link or a wrapping format bar change it, as EditSheet keeps --save-h). When the
  // zone grows while a field in the form has focus (a save's line and link appear after the tap), that field is
  // scrolled clear again, only while the zone is sticky (phones, and a phone held sideways).
  useLayoutEffect(() => {
    const zone = zoneRef.current;
    if (!zone) return;
    const root = document.documentElement;
    let last = -1;
    const measure = () => {
      const h = zone.offsetHeight;
      if (h === last) return;
      const grew = last >= 0 && h > last;
      last = h;
      root.style.setProperty('--zone-h', `${h}px`);
      if (!grew || getComputedStyle(zone).position !== 'sticky') return;
      const a = document.activeElement;
      if (a instanceof HTMLTextAreaElement && a.closest('.compose')) a.scrollIntoView({ block: 'nearest' });
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(zone);
    return () => {
      ro?.disconnect();
      root.style.removeProperty('--zone-h');
    };
  }, []);

  /**
   * D196(8) (QA-H1 M3): while the zone is sticky, a Front, Back or Also accept field that gains focus (a tap, Tab, the
   * keyboard's next key, the format bar) scrolls clear of it. The browser's own focus scroll leaves a field alone while
   * any of it is on screen, even under the zone; this one keeps to the measured scroll padding (--zone-h + 12px).
   */
  function onComposeFocus(e: FocusEvent<HTMLFormElement>) {
    const field = e.target;
    const zone = zoneRef.current;
    if (!(field instanceof HTMLTextAreaElement) || !zone || getComputedStyle(zone).position !== 'sticky') return;
    // D197 (CR-H2 M1): only a field that reaches into the zone's band (its top less 12px), or one cut off at the top
    // of the screen (a tap on the part that shows), scrolls. A field wholly above the screen is left alone: there a
    // focus call with preventScroll (Front after an edit-sheet delete, while the student is down in Added this time)
    // keeps the page where it is, and Tab's own focus scroll brings the field on screen.
    const r = field.getBoundingClientRect();
    const intoZone = r.bottom > zone.getBoundingClientRect().top - 12;
    const cutAtTop = r.top < 0 && r.bottom > 0;
    if (intoZone || cutAtTop) field.scrollIntoView?.({ block: 'nearest' });
  }

  // R-B §3: the format bar acts on the last-focused field; its edits set the same state typing does.
  const setField = useCallback((field: Field, value: string) => (field === 'front' ? setFront(value) : setBack(value)), []);
  // R-C3 (D155(2)): a new blank is 1 + the highest number in Front as it is now (an unsaved card has nothing stored
  // to protect), so nothing is reserved and a cleared Front starts at c1 again.
  const blankOpts: BlankOptions = {
    onRefuse: (reason) => setStatus({ kind: 'note', text: KEY_LINE[reason] }),
    onPress: () => setStatus((s) => (s.kind === 'note' ? { kind: 'none' } : s)),
  };
  const fmt = useFormatting(frontRef, backRef, setField, blankOpts);
  // D156(2): Front grows from its two-line height (84px) to about 6 lines, then scrolls (app.css's .fits-text). Without
  // field-sizing it's measured after every change of its text (typing, the bar, a restored draft, the clear after a
  // save) and whenever its width changes.
  useLayoutEffect(() => {
    if (!FIELD_SIZING) growToFit(frontRef.current);
  }, [front]);
  useLayoutEffect(() => {
    const el = frontRef.current;
    if (FIELD_SIZING || !el || typeof ResizeObserver === 'undefined') return;
    let width = el.offsetWidth;
    const ro = new ResizeObserver(() => {
      if (el.offsetWidth === width) return;
      width = el.offsetWidth;
      growToFit(el);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [preview, setPreview] = useState(false);
  /** Where the caret goes back when Preview closes. */
  const previewSel = useRef<{ field: Field; start: number; end: number } | null>(null);

  // R-B §4: the note under Front shows once Front has been left (a restored draft's front counts), then
  // follows the typing. Hide tip lasts for this card: a save or an emptied Front brings it back.
  const [frontLeft, setFrontLeft] = useState(() => !!initial?.front);
  const [tipHidden, setTipHidden] = useState(false);

  // D81: XP when this screen opened (read once), and XP now (live, so an edit-sheet delete counts too).
  const [startXp, setStartXp] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    loadXp(db).then(
      (r) => {
        if (alive) setStartXp(r.xp.total);
      },
      () => {}, // no rank-up line then; saving still works
    );
    return () => {
      alive = false;
    };
  }, [db]);
  // The very first card: no cards at all when the screen opened, and the line never shown before.
  const [noCardsAtOpen, setNoCardsAtOpen] = useState(false);
  const [firstCard, setFirstCard] = useState(false);
  useEffect(() => {
    if (readFirstCardShown()) return;
    let alive = true;
    db.cards.count().then(
      (n) => {
        if (alive) setNoCardsAtOpen(n === 0);
      },
      () => {}, // no line then
    );
    return () => {
      alive = false;
    };
  }, [db]);
  const xpNow = useLiveQuery(() => loadXp(db).then((r) => r.xp.total), [db]);
  // R-H §5.1: after the first save, everything the deck page counts from, live (a failed read: no link, never a crash).
  // D196(15), LS-H2 F3: read at the moment it counts, the later of the minute tick and the last save, and counted at
  // that same moment (the read carries it).
  const counting = lastSave !== null;
  const tick = now.getTime();
  const countAt = lastSave ? Math.max(tick, lastSave.at.getTime()) : tick;
  const countRead = useLiveQuery(
    () => (counting ? loadSnapshot(db, new Date(countAt)).then((snap) => ({ snap, at: countAt }), () => null) : null),
    [db, counting, countAt],
  );
  // The first read with this save in it: made at or after its tap, holding the cards it made.
  if (
    lastSave &&
    !lastSave.seen &&
    countRead &&
    countRead.at >= lastSave.at.getTime() &&
    lastSave.ids.every((id) => countRead.snap.cards.some((c) => c.id === id))
  ) {
    setLastSave({ ...lastSave, seen: true });
  }
  const savedDeck = status.kind === 'saved' ? status.deckId : null;
  const saveAt = lastSave?.seen ? lastSave.at : null;
  const liveCount = useMemo(
    () => (savedDeck && saveAt && countRead ? dueAfterSave(countRead.snap, savedDeck, new Date(countRead.at), saveAt) : 0),
    [savedDeck, saveAt, countRead],
  );
  // D196(7) (CR-H1 M2, QA-H1 M2): until the read has the new save, the row keeps the route it showed at the tap (when
  // it's about the same deck) and its 48px height, so nothing blinks between saves; once the read lands, the live count,
  // which is never behind and never 0. A read that failed (null while counting) shows no link, as before.
  const readFailed = counting && countRead === null;
  const pending = lastSave !== null && !lastSave.seen;
  const held = pending && !readFailed ? lastSave.held : null;
  const route: Route | null =
    savedDeck === null || readFailed ? null : pending ? (held?.deckId === savedDeck ? held : null) : liveCount > 0 ? { deckId: savedDeck, n: liveCount } : null;
  const keepRow = savedDeck !== null && held !== null;
  const newRank =
    startXp !== null && xpNow !== undefined && rankIndex(levelOf(xpNow).rank) > rankIndex(levelOf(startXp).rank) ? levelOf(xpNow).rank : null;

  const decks = useMemo(() => (lists ? orderDecks(lists.decks, new Map(lists.tests.map((t) => [t.deckId, t])), now) : []), [lists, now]);
  const deck = decks.find((d) => d.id === deckId);
  /** R-C3 §7: the one parser. Every blank start counts (no flicker while a blank is half typed). */
  const blankParse = useMemo(() => blanksOf(front), [front]);
  const blankCount = blankParse.starts;
  const isCloze = blankCount > 0;
  /** D142: "Save 2 cards" while Both directions is ticked. R-C3 §11.2: "Save 3 cards" for 3 blanks, "Save card" for one. */
  const saveLabel = isCloze ? (blankCount === 1 ? 'Save card' : `Save ${cards(blankCount)}`) : both ? `Save ${cards(2)}` : 'Save card';
  /** R-C3 §11.3: on desktop the boxes' place keeps their last height while Front has a blank. */
  const boxSlotRef = useRef<HTMLDivElement>(null);
  const [boxHeight, setBoxHeight] = useState(0);
  useLayoutEffect(() => {
    const el = boxSlotRef.current;
    if (!el || isCloze || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setBoxHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [isCloze]);
  const fronts = useMemo(() => indexFronts(lists?.notes ?? []), [lists]);
  const deckById = useMemo(() => new Map((lists?.decks ?? []).map((d) => [d.id, d])), [lists]);
  const noteById = useMemo(() => new Map((lists?.notes ?? []).map((n) => [n.id, n])), [lists]);
  // The draft's own id is left out only when its stored card is this very draft (same deck, front, back
  // and Both directions): a save that committed, which Save card would only retry. A restored draft with an
  // edited side saves as a new card (D139), so its stored card is "another" card with this front (LS-19D 2).
  const shownAccept = { back: typed, front: typed && both };
  const toSend = acceptForSave(accept, shownAccept).lists;
  const ownId = isRetry(noteById.get(draftId), { deckId, front, back, cloze: isCloze, both, type: typed, acceptBack: toSend.back, acceptFront: toSend.front }) ? draftId : undefined;
  const dupCard = frontLeft ? findDuplicate(front, fronts, { deckId: deckId || null, ignoreId: ownId }) : null;
  const dupDeck = dupCard ? deckById.get(dupCard.deckId) : undefined;
  // R-C3 §6: the two-questions tip is hidden while Front has a blank.
  const frontNote: FrontNoteKind =
    dupCard && dupDeck ? { kind: 'duplicate', deck: dupDeck } : frontLeft && !tipHidden && !isCloze && isMultiPart(front) ? { kind: 'tip', questions: questionCount(front) } : null;
  // "If Back has focus when a note appears, keep Back in view."
  const hadNote = useRef(false);
  const noteKind = frontNote?.kind ?? null;
  useLayoutEffect(() => {
    if (noteKind !== null && !hadNote.current && document.activeElement === backRef.current) backRef.current?.scrollIntoView?.({ block: 'nearest' });
    hadNote.current = noteKind !== null;
  }, [noteKind]);
  const revealAcceptError = useRevealAcceptError(acceptError, {
    both: { id: 'both', ref: bothRef },
    type: { id: 'type-answer', ref: typeRef },
    fields: { idPrefix: 'accept', back: acceptBackRef, front: acceptFrontRef },
  });

  /** The draft rule (mockups/add-card.html?draft): the first empty side, or the end of Back. */
  function placeCursor(f: string, b: string) {
    if (!f) frontRef.current?.focus({ preventScroll: true });
    else if (!b) backRef.current?.focus({ preventScroll: true });
    else {
      const el = backRef.current;
      el?.focus({ preventScroll: true });
      el?.setSelectionRange(el.value.length, el.value.length);
    }
  }

  // First focus: the deck picker from Today, otherwise Front (or where the draft left off).
  const focused = useRef(false);
  useLayoutEffect(() => {
    if (focused.current || !lists) return;
    focused.current = true;
    // From Today, focus starts on the first deck chip (no keyboard pops up), with nothing picked.
    if (fromToday && !deckId) firstChipRef.current?.focus({ preventScroll: true });
    else placeCursor(front, back);
  });

  // Keep what's typed as the draft for this deck, even if the phone closes the app.
  useEffect(() => {
    if (deckId)
      writeDraft({
        id: draftId,
        deckId,
        front,
        back,
        ...(both ? { both } : {}),
        ...(typed ? { type: true } : {}),
        ...(accept.back ? { acceptBack: accept.back.split('\n') } : {}),
        ...(accept.front ? { acceptFront: accept.front.split('\n') } : {}),
      });
  }, [deckId, draftId, front, back, both, typed, accept]);

  // CR-6 m2: focus moves only after React has drawn the form without `inert`, so it can't be lost.
  useEffect(() => {
    const target = pendingFocus.current;
    if (editing !== null || target === null) return;
    pendingFocus.current = null;
    if (target === 'opener' && opener.current?.isConnected) opener.current.focus();
    else frontRef.current?.focus({ preventScroll: true });
  }, [editing, focusTick]);

  if (lists && fixedDeckId && !lists.decks.some((d) => d.id === fixedDeckId)) return <Navigate to="/" replace />;

  function pickDeck(id: string) {
    setPicked(id);
    setDeckError(false);
    const draft = !front && !back ? draftFor(id) : null;
    if (draft) {
      setFront(draft.front);
      setBack(draft.back);
      setDraftId(draft.id);
      setFrontLeft(!!draft.front);
      setBoth(draft.both ?? false);
      setTyped(draft.type ?? false);
      setAccept({ back: draft.acceptBack?.join('\n') ?? '', front: draft.acceptFront?.join('\n') ?? '' });
      setAcceptError(null);
    }
  }

  /**
   * A tap on a chip (or Enter on one) moves the cursor to Front, or to where that deck's draft left off
   * (spec §7, the draft rule), and scrolls it into view. Arrow keys only pick: focus stays on the chips.
   * It runs after React has drawn the picked deck's draft.
   */
  function toFront() {
    requestAnimationFrame(() => {
      placeCursor(frontRef.current?.value ?? '', backRef.current?.value ?? '');
      (document.activeElement as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  /**
   * R-C3 §11.4: a refused save. Nothing saved; the red line in the zone's status line; Front invalid and focused with
   * the offending blank's markup selected (D60's pattern).
   */
  function refuseBlanks(r: SaveRefusal) {
    setInvalid('front');
    setStatus({ kind: 'error', text: saveLine(r) });
    const el = frontRef.current;
    el?.focus();
    const at = r.at ?? blanksOf(el?.value ?? '').problem?.at;
    if (el && at) el.setSelectionRange(at[0], at[1]);
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (savingRef.current) return;
    if (!deckId) {
      setDeckError(true);
      firstChipRef.current?.focus();
      return;
    }
    // R-C3 §3: a front with a blank start must parse fully (the one parser, as the save itself checks).
    if (isCloze && blankParse.problem) {
      refuseBlanks(blankParse.problem);
      return;
    }
    // D60: a card needs both sides. Nothing saves; the line says which side, and the cursor goes there. R-C3: Extra
    // (a Cloze card's back) may be empty.
    const empty: Side | null = !cleanSide(front) ? 'front' : !isCloze && !cleanSide(back) ? 'back' : null;
    if (empty) {
      setInvalid(empty);
      setStatus({ kind: 'error', text: `Not saved: the ${empty} is empty.` });
      (empty === 'front' ? frontRef : backRef).current?.focus();
      return;
    }
    // R-C2 (D145): an Also accept field on screen with more than 10 lines: nothing saves, it says so, focus goes there.
    // D146(4), (6): a list an unticked box hides, with more than 10: nothing saves (nothing typed is cleared); the
    // line goes under that box, which takes focus. Focus moves once the line is drawn (CR-19J 2). R-C3: a Cloze card
    // saves no lists, so none can stop it.
    const plan = isCloze ? { error: null, lists: { back: [], front: [] } } : acceptForSave(accept, shownAccept);
    if (plan.error) {
      setInvalid(null);
      setStatus({ kind: 'none' });
      revealAcceptError();
      setAcceptError(plan.error);
      return;
    }
    // D18: focus moves to Front in the same tap, before the save finishes, so the keyboard stays up.
    frontRef.current?.focus();
    setInvalid(null);
    setAcceptError(null);
    savingRef.current = true;
    setSaving(true);
    // What this save sends. Anything typed while it saves is the start of the next card (QA-1 F2).
    const sent = { id: draftId, front, back, cloze: isCloze, both, type: typed, acceptBack: plan.lists.back, acceptFront: plan.lists.front };
    const sentText = accept;
    const label = saveLabel;
    try {
      // Stamped at the tap: the cards are due from this moment (R-H §5.1 counts from it).
      const savedAt = new Date();
      const res = await addCard(db, scheduler, { deckId, ...sent }, savedAt);
      // Clear a side only if it still holds what was sent; anything changed during the save stays, in
      // full (CR-2 m1). The draft follows what's left (two empty sides clear it), under a new id.
      setFront((cur) => (cur === sent.front ? '' : cur));
      setBack((cur) => (cur === sent.back ? '' : cur));
      // The Also accept fields belong to that card too; the box stays as it is (D145).
      setAccept((cur) => ({ back: cur.back === sentText.back ? '' : cur.back, front: cur.front === sentText.front ? '' : cur.front }));
      setDraftId(newId());
      setFrontLeft(false);
      setTipHidden(false);
      saves.current += 1;
      setStatus({ kind: 'saved', deckId: res.deck.id, deckName: res.deck.name, count: res.count, n: saves.current, made: res.cards.length });
      // `route`: what the row showed when Save card was tapped (this tap's render).
      setLastSave({ at: savedAt, ids: res.cards.map((c) => c.id), seen: false, held: route });
      // 'already' (a retry of a save that had committed, with the same text): the same card, unchanged.
      // A stored id with other text was saved as a new card under a new id (D139), so it's listed as new.
      setAdded((list) =>
        list.some((a) => a.note.id === res.note.id)
          ? list.map((a) => (a.note.id === res.note.id ? { ...a, note: res.note, cards: res.cards } : a))
          : [{ note: res.note, cards: res.cards, deck: res.deck, edits: 0 }, ...list],
      );
      if (noCardsAtOpen && saves.current === 1 && !readFirstCardShown()) {
        markFirstCardShown();
        setFirstCard(true);
      }
      // Plan §6: the list grows under the form; Front stays in view for the next card.
      frontRef.current?.scrollIntoView?.({ block: 'nearest' });
    } catch (err) {
      if (err instanceof EmptySideError) {
        setInvalid(err.side);
        setStatus({ kind: 'error', text: `Not saved: the ${err.side} is empty.` });
      } else if (err instanceof ClozeError) {
        // The check above runs first; this is the save's own refusal (positions from the field as it is now).
        refuseBlanks({ ...err.refusal, at: undefined });
      } else if (err instanceof AcceptListError) {
        // The check above runs first, so only a list that changed during the tap gets here.
        setAcceptError({ side: err.side, count: err.count });
      } else if (err instanceof MissingDeckError) {
        setStatus({ kind: 'error', text: notSaved(label) });
      } else {
        // What you typed stays, and the button comes back on (spec §3, check 5).
        setStatus({ kind: 'error', text: isQuotaError(err) ? OUT_OF_SPACE : notSaved(label) });
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  // The keyboard's next key moves to Back; its done key saves. Shift+Enter still makes a new line.
  // R-B: Ctrl/⌘+Enter saves from either field; Enter on a list line carries the list on (or ends it on
  // an empty "- ", without saving or moving). While an input method is composing, Enter is its own; a
  // held key's repeats do nothing.
  function onFieldKey(e: KeyboardEvent<HTMLTextAreaElement>, field: Field) {
    if (e.key !== 'Enter' || isComposing(e)) return;
    if (isSaveChord(e)) {
      e.preventDefault();
      if (!e.repeat) void submit();
      return;
    }
    if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    if (fmt.listKey(e, field)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (field === 'front') backRef.current?.focus();
    else void submit();
  }

  /** R-C2: Ctrl/⌘+Enter saves from an Also accept field; Enter makes a new line there (one entry per line). */
  function onAcceptKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || isComposing(e) || !isSaveChord(e)) return;
    e.preventDefault();
    if (!e.repeat) void submit();
  }

  function setAcceptText(side: AcceptSide, text: string) {
    setAccept((cur) => ({ ...cur, [side]: text }));
    if (acceptError?.side === side) setAcceptError(null);
  }

  function openPreview() {
    const field = fmt.last.current;
    const el = field === 'back' ? backRef.current : frontRef.current;
    previewSel.current = el ? { field, start: el.selectionStart, end: el.selectionEnd } : null;
    setPreview(true);
  }
  /** Close, the scrim and Escape: the form stops being inert first, then the caret goes back, in this tap. */
  function closePreview() {
    const sel = previewSel.current;
    flushSync(() => setPreview(false));
    const el = sel?.field === 'back' ? backRef.current : frontRef.current;
    el?.focus({ preventScroll: true });
    if (sel) el?.setSelectionRange(sel.start, sel.end);
  }

  function hideTip(fromKeyboard: boolean) {
    setTipHidden(true);
    if (fromKeyboard) backRef.current?.focus();
  }

  const closeTo = fromToday ? '/' : `/deck/${fixedDeckId}`;

  /** The edit sheet closed: re-read the card, drop it if it was deleted, mark it if its text changed. */
  async function closeSheet(how: EditResult) {
    // v3 A4: a card already gone (deleted in another tab) is dropped like a deleted one.
    const deleted = how.kind === 'deleted' || how.kind === 'missing';
    const closing = editing;
    const id = closing?.note.id;
    setEditing(null);
    // 'gone': deleted (here or elsewhere); null: the read failed, so the row stays as it was.
    let fresh: NoteRow | 'gone' | null = 'gone';
    if (id && !deleted) {
      try {
        const [note, cards] = await db.transaction('r', db.notes, db.cards, () => Promise.all([db.notes.get(id), db.cards.where('noteId').equals(id).toArray()]));
        fresh = note ? { note, cards: cardsOfNote(cards, id) } : 'gone';
      } catch {
        fresh = null;
      }
    }
    const result = fresh;
    if (id) {
      setAdded((list) =>
        list.flatMap((a) => {
          if (a.note.id !== id || result === null) return [a];
          if (result === 'gone') return [];
          const changed = result.note.front !== a.note.front || result.note.back !== a.note.back;
          return [{ ...a, note: result.note, cards: result.cards, edits: changed ? a.edits + 1 : a.edits }];
        }),
      );
    }
    pendingFocus.current = result !== 'gone' ? 'opener' : 'front';
    setFocusTick((n) => n + 1);
    // QA-6 / CR-6 m1: a deleted card leaves the "Saved. Biology has N cards." line one too high (and Both
    // directions turned on or off in the sheet changes it too). Re-count that deck; `n` stays, so the
    // highlighter doesn't replay.
    if (closing && (result === 'gone' || (how.kind === 'saved' && how.cardsChanged))) {
      const deckOf = closing.note.deckId;
      try {
        const count = await db.cards.where('deckId').equals(deckOf).count();
        setStatus((s) => (s.kind === 'saved' && s.deckId === deckOf ? { ...s, count } : s));
      } catch {
        // The line stays as it was; the next save corrects it.
      }
    }
  }

  return (
    <>
      <div className="screen page-flow is-form" style={deckStyle(deck?.colour)} inert={editing !== null || preview}>
        <header className="form-bar">
          <Link className="btn-text" to={closeTo} onClick={() => deckId && clearDraft(deckId)}>
            Close
          </Link>
          <h1>Add card</h1>
          {/* R-B §5: the half-typed card stays as its draft; a chip picked here is carried over. */}
          <Link className="btn-text paste-link" to={fixedDeckId ? `/deck/${fixedDeckId}/paste` : deckId ? `/paste?deck=${deckId}` : '/paste'}>
            Paste a list
          </Link>
        </header>

        <form className="compose grow" id="add-card-form" noValidate onSubmit={submit} onFocus={onComposeFocus}>
          {fromToday ? (
            <fieldset className={deckError ? 'field chips-field is-invalid' : 'field chips-field'} aria-describedby={deckError ? 'deck-error' : undefined}>
              <legend>Deck</legend>
              {/* One radio group: one tab stop, arrow keys move between decks. Nothing starts picked (D70(1)). */}
              <div className="chips">
                {decks.map((d, i) => (
                  <label
                    key={d.id}
                    className="chip"
                    style={deckStyle(d.colour)}
                    onClick={(e) => {
                      // A real tap or click (detail > 0), not the click an arrow key fires on the radio.
                      if (e.detail > 0) toFront();
                    }}
                  >
                    <input
                      ref={i === 0 ? firstChipRef : undefined}
                      type="radio"
                      name="deck"
                      value={d.id}
                      checked={picked === d.id}
                      // The fieldset's description isn't read when focus lands on a radio, so each radio carries it.
                      aria-describedby={deckError ? 'deck-error' : undefined}
                      onChange={() => pickDeck(d.id)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        if (picked !== d.id) pickDeck(d.id);
                        toFront();
                      }}
                    />
                    <span className="chip-mark" aria-hidden="true">
                      <span className="swatch" />
                      <CheckChip />
                    </span>
                    <span className="chip-name">{d.name}</span>
                  </label>
                ))}
              </div>
              {deckError && (
                <p className="field-error" id="deck-error">
                  Choose a deck first
                </p>
              )}
            </fieldset>
          ) : (
            <p className="for-deck">
              <span className="swatch is-small" aria-hidden="true" />
              {deck?.name ?? ''}
            </p>
          )}

          <div className="field">
            <label htmlFor="front">Front</label>
            <textarea
              ref={frontRef}
              className="input front fits-text"
              id="front"
              rows={2}
              enterKeyHint="next"
              placeholder="A question or a term"
              value={front}
              aria-invalid={invalid === 'front' || undefined}
              aria-describedby="front-note"
              onKeyDown={(e) => onFieldKey(e, 'front')}
              onBlur={() => setFrontLeft(true)}
              onChange={(e) => {
                setFront(e.target.value);
                if (!e.target.value) setTipHidden(false);
                if (invalid === 'front') setInvalid(null);
                // R-C3 §11.4: a key's line clears on the next Front edit.
                setStatus((s) => (s.kind === 'note' ? { kind: 'none' } : s));
              }}
            />
            <FrontNote
              id="front-note"
              note={frontNote}
              onShowIt={(button) => {
                if (!dupCard) return;
                opener.current = button;
                setEditing({ note: dupCard, cards: cardsOfNote(lists?.cards ?? [], dupCard.id) });
              }}
              onHideTip={hideTip}
            />
          </div>

          <div className="field">
            <label htmlFor="back">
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
              id="back"
              rows={3}
              enterKeyHint="done"
              placeholder={isCloze ? EXTRA_PLACEHOLDER : 'The answer, in your own words'}
              value={back}
              aria-invalid={invalid === 'back' || undefined}
              aria-describedby="back-hint"
              onKeyDown={(e) => onFieldKey(e, 'back')}
              onChange={(e) => {
                setBack(e.target.value);
                if (invalid === 'back') setInvalid(null);
              }}
            />
            <p className="helper format-hint" id="back-hint">
              {isCloze ? EXTRA_HINT : FORMAT_HINT}
            </p>
            {/* D142: in the form, after Back (Front, Back, Both directions, then the format bar and Save). R-C2: then
                Type the answer and its Also accept fields. Ticking either box leaves its top where it was. R-C3: while
                Front has a blank, one line in their place (their state is kept). */}
            <div
              className={isCloze ? 'box-slot is-cloze' : 'box-slot'}
              ref={boxSlotRef}
              style={isCloze && boxHeight > 0 ? ({ '--box-h': `${boxHeight}px` } as CSSProperties) : undefined}
            >
              {isCloze ? (
                <p className="cloze-line">{CLOZE_BOX_LINE}</p>
              ) : (
                <>
                  <BothBox
                    id="both"
                    checked={both}
                    inputRef={bothRef}
                    onChange={(v) => {
                      holdTop(bothRef.current);
                      setBoth(v);
                      // Ticking shows the Front list the box's line was about.
                      if (acceptError?.hidden === 'both') setAcceptError(null);
                    }}
                    noDeck={!deck}
                    hiddenError={acceptError?.hidden === 'both' ? acceptError.count : null}
                  />
                  <TypeBox
                    id="type-answer"
                    checked={typed}
                    inputRef={typeRef}
                    onChange={(v) => {
                      holdTop(typeRef.current);
                      setTyped(v);
                      if (!v) setAcceptFocus(false);
                      // Unticking hides a field's line; ticking shows the list the box's line was about.
                      setAcceptError(null);
                    }}
                    noDeck={!deck}
                    hiddenError={acceptError?.hidden === 'type' ? acceptError.count : null}
                  >
                    <AcceptFields
                      idPrefix="accept"
                      back={accept.back}
                      front={accept.front}
                      showFront={both}
                      onChange={setAcceptText}
                      error={acceptError}
                      backRef={acceptBackRef}
                      frontRef={acceptFrontRef}
                      onFocusChange={setAcceptFocus}
                      onKeyDown={onAcceptKey}
                    />
                  </TypeBox>
                </>
              )}
            </div>
          </div>
        </form>

        <div className="action-zone add-zone" ref={zoneRef}>
          <p className="sr-only" aria-live="polite">
            {newRank && added.length > 0 ? `New rank: ${newRank}.` : firstCard ? `Nigi says: ${FIRST_CARD_LINE}` : ''}
          </p>
          <FormatBar fmt={fmt} onPreview={openPreview} plain={acceptFocus} blank />
          <button className="btn btn-primary" type="submit" form="add-card-form" disabled={saving} aria-keyshortcuts="Control+Enter Meta+Enter">
            {saveLabel}
          </button>
          {/* R-H §5.1: the status line, and beside it (outside its live region) the route to this deck's review. After
              Save card in the DOM, so Tab reaches it after Save card (D196(1)); app.css's `order` puts it at the top of
              the zone on phones and across the top on a phone held sideways. */}
          <div className={route || keepRow ? 'status-row has-link' : 'status-row'}>
            <p className={status.kind === 'error' ? 'status is-error' : status.kind === 'note' ? 'status is-note' : 'status'} role="status">
              {status.kind === 'saved' && (
                <>
                  {status.made > 1 ? `Saved ${cards(status.made)}.` : 'Saved.'} <span className="deck-name">{status.deckName}</span> has{' '}
                  <span className="mark" key={status.n}>
                    {cards(status.count)}
                  </span>
                  .
                </>
              )}
              {(status.kind === 'error' || status.kind === 'note') && status.text}
            </p>
            {status.kind === 'saved' && route && (
              <Link className="btn-text review-link" to={`/deck/${route.deckId}/review`} aria-label={`Review ${cards(route.n)} in ${status.deckName}`}>
                Review {cards(route.n)}
              </Link>
            )}
          </div>
        </div>

        {added.length > 0 && (
          <section className="added" aria-labelledby="added-title">
            <div className="added-head">
              <h2 id="added-title">Added this time</h2>
              <span className="added-xp">+{(XP_PER_CARD * added.length).toLocaleString()}{NBSP}XP</span>
            </div>
            {firstCard && (
              <div className="nigi-moment is-first-card" aria-hidden="true">
                <div className="nigi-moment-art is-cheer">
                  <NigiPose pose="cheer-plain" crop />
                </div>
                <p className="ob-bubble is-flat">{FIRST_CARD_LINE}</p>
              </div>
            )}
            {newRank && (
              <p className="added-rank" key={newRank}>
                <RankIcon rank={newRank} size={56} />
                <span>New rank: {newRank}.</span>
              </p>
            )}
            <ul className="card-list added-list">
              {added.map(({ note, cards: made, deck: d, edits }) => {
                // R-C3 §11.7: a Cloze row shows each blank as […] and its blanks' words, tagged "3 blanks" first.
                const row = note.kind === 'cloze' ? clozeRow(note.front) : null;
                const face = row ? { prompt: row.prompt, answer: row.words } : faceOf(note, 'fwd');
                const lead = row ? [blanksTag(made.length)] : [...(made.length > 1 ? [BOTH_LABEL] : []), ...(note.answerMode === 'type' ? [TYPE_LABEL] : [])];
                return (
                <li key={note.id}>
                  <button
                    type="button"
                    style={deckStyle(d.colour)}
                    onClick={(e) => {
                      opener.current = e.currentTarget;
                      setEditing({ note, cards: made });
                    }}
                  >
                    <span className="side-square" aria-hidden="true" />
                    <span className="fb">
                      <span className="f">
                        {edits > 0 ? (
                          <span className="mark" key={edits}>
                            <GapText text={plainMarks(face.prompt)} />
                          </span>
                        ) : (
                          <GapText text={plainMarks(face.prompt)} />
                        )}
                      </span>{' '}
                      <span className="b">{plainMarks(face.answer)}</span> <Tags words={lead} />
                    </span>
                    <Chevron />
                  </button>
                </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
      {editing && <EditSheet key={editing.note.id} row={editing} onClose={(how) => void closeSheet(how)} />}
      {preview && <PreviewSheet front={front} back={back} deck={deck} onClose={closePreview} />}
    </>
  );
}
