// Review (mockups/review-*.html). The question, Show answer, the four keys with the hint line,
// "12 left" and the bar; Waiting ("Next card in 0:48"); and Done. Focused: no other screen chrome.
// Every rating saves as it's tapped (spec §3), so ✕ is the pause and Today's button is the resume.
// `early` (D63, from the deck page's "Study 3 cards early" only) also queues the new cards Test mode's
// share holds back; the order, "N left", the countdown and Done work as in any session.
// Round 1 (plan §3, §7, §8a): the card's marks render on both sides, a short answer reads larger, and
// Done adds the streak strip, the XP ledger (each part's change since the session began, D73) and a
// level-up line, or the rank-up when the rank changed (D79, D80).
// Nigi (D105 item 4): on Done only, never on Review or the card. One line and one move above the
// heading, and a Daily goal row under the XP when a goal is set ("Daily goal done." when this session
// crosses it). Under a rank-up (D114), no Nigi and the goal is one compact ledger line. The goal only
// reads XP (D89); the ledger's numbers are unchanged.
// v3 A4 (D120): once the answer shows, Edit opens the edit sheet without Delete card. Save changes the
// text only: the snapshot, the answer showing, the card's key and the queue stay, and D16's guard starts
// again when the sheet closes. A card deleted elsewhere meanwhile is skipped with one line.
// R-A (D126, D133, D135; mockups/r-a-plan.md): the header is ✕ · N left · Undo · ⋯. Undo takes back the
// last saved rating (in memory only: the next rating, a successful undo, leaving or a reload ends it).
// ⋯ opens "This card": Edit (after Show answer), Flag for later, Skip for this session, Set card aside,
// Keyboard shortcuts (fine pointers). Space shows the answer and 1–4 rate it (src/lib/reviewKeys.ts).
// The session is kept in localStorage (src/lib/session.ts) so Today can offer Continue; its ratings are
// the in-scope reviews since it began, so Done's count, "N left" and the bar all come from saved reviews.
// R-C1 (D140, D141, D142): the card shows faceOf(note, slot) through the snapshot's notes; a reverse card
// says "Reverse card" in its band. One card per note per local day: computeDue's claims (notesToday) leave a
// card resting when its sibling came up today; a resting card never starts the 90 s wait, and Done's Next
// counts it from tomorrow. The edit sheet changes the note's text only (the structure is locked here, D120).
// R-C2 (D144, D145; mockups/r-c2-plan.md §4): a typed card (its note's answerMode 'type', fixed when the card
// appears) asks for "Your answer" above Check answer, in Show answer's element and spot. Check answer is
// show(): it writes nothing and restarts D16's guard; Enter checks (not a held key, not mid-composition); Space
// outside the field moves focus into it. The attempt lives in the card phase only (never in a review, the
// session record, localStorage or an export) and starts empty whenever a card arrives at its question. After
// Check the card shows both answers and a status computed at render from the current note; 1–4 rate as usual,
// one rating = one review. Focus on arrival: the field on fine pointers, Check answer on touch.
// R-C2 pass 2 (D146(3), (5)): in an untouched field (nothing typed, pasted or composed since the card arrived)
// Ctrl/⌘+Z undoes the last rating; once touched it's the field's own undo. Each arrival gets its own field element.
// R-D1 (D148, D149, D150; mockups/r-d1-plan.md §1, §3, §4): the card's stage and "Missed last time" sit in a row above
// the question, read from the stored copy. Missed comes from each card's full history, read once when the session
// begins (lastRatings, in parallel with the snapshot), kept in memory, changed by each save and undo (an undo puts
// back the previous latest rating it kept), and re-read for a card whose entry no longer matches its lastReviewAt.
// (i) opens the info sheet (ReviewMenu's 'info' view): it reads only, and focus goes back to (i) when it closes.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type Ref } from 'react';
import { Link, Navigate } from 'react-router';
import { Rating } from 'ts-fsrs';
import { useApp } from '../app/context';
import { NigiPose, Sparkle } from '../components/Nigi';
import { RankIcon } from '../components/RankIcon';
import { DayStrip, stripText } from '../components/Tiles';
import { CheckSmall, CloseIcon, MoreIcon } from '../components/Icons';
import { StageRow } from '../components/StageBadge';
import { deckStyle } from '../components/deckStyle';
import { NBSP, OUT_OF_SPACE, cards as cardsText, notSaved, plural } from '../lib/copy';
import type { Card, Deck } from '../lib/db';
import { isQuotaError } from '../lib/errors';
import { activeCards, computeDue, leftCount, pickNext, progressFraction, withoutSkipped } from '../lib/queue';
import { FINE_POINTER, focusAllowsKeys, isEditableTarget, reviewKeyAction } from '../lib/reviewKeys';
import {
  saveRating,
  setAside,
  setFlag,
  snapshotOf,
  undoRating,
  undoRecordOf,
  type CardSnapshot,
  type RatingResult,
  type UndoRecord,
} from '../lib/saves';
import { formatReturn, isNewCard, previewDue, type Grade, type Scheduler } from '../lib/scheduler';
import {
  GOAL_DONE_LINE,
  doneGoalText,
  doneLayout,
  goalCrossed,
  loadGoalDay,
  markDoneDay,
  nigiDone,
  readDoneDay,
  type GoalDay,
} from '../lib/onboarding';
import { heldBackDueTomorrow, nextDueLine, sessionDeckRows, undoneNote, type SessionDeckRow } from '../lib/doneSummary';
import { cardsPerDay, streakOf } from '../lib/progress';
import { isClozeSlot } from '../lib/cloze';
import { cardsOfNote, faceOfCard } from '../lib/notes';
import { compareTyped, expectedOf, isOneLine } from '../lib/answerCheck';
import { growToFit } from '../components/BothBox';
import { useKeyboardOffset } from '../lib/keyboardOffset';
import { ALL_DECKS, clearSession, preferredCard, readSession, sessionReviews, writeSession, type SessionCurrent } from '../lib/session';
import { loadSnapshot, loadXp, notesTodayOf, withNote, withSavedRating, withUndone, type Snapshot } from '../lib/snapshot';
import { testApplies } from '../lib/testMode';
import { localDayKey, startOfLocalDay } from '../lib/time';
import { orderDecks } from '../lib/today';
import { RANK_FLAVOUR, levelOf, rankIndex, type LevelInfo, type XpParts, type XpReview } from '../lib/xp';
import { entryStale, labelsOf, lastRatings, withRatingSaved, withRatingUndone, withRatingsReread, type LastRating, type LastRatings } from '../lib/stages';
import { CUE_ID, CardPile, QUESTION_ID, type TypedView } from './CardPile';
import { EditSheet, type EditResult } from './EditSheet';
import { ReviewMenu, type MenuAction, type MenuView } from './ReviewMenu';
import { StorageError } from './StorageError';
import { useTitle } from './useTitle';

const KEYS: readonly { grade: Grade; label: string; key: string }[] = [
  { grade: Rating.Again, label: 'Again', key: '1' },
  { grade: Rating.Hard, label: 'Hard', key: '2' },
  { grade: Rating.Good, label: 'Good', key: '3' },
  { grade: Rating.Easy, label: 'Easy', key: '4' },
];
const labelOf = (grade: Grade) => KEYS.find((k) => k.grade === grade)!.label;

/** D16: for 400 ms after the answer or the next card appears, taps on that spot do nothing. */
const GUARD_MS = 400;
/** Milliseconds since `at` (performance.now() time), outside render. */
const sinceMs = (at: number) => performance.now() - at;
const stamp = () => performance.now();
const HINT = 'Forgot it? Tap Again. Right but slow? Hard.';
/** v3 A4: the card being edited was deleted in another open copy of the app. */
const CARD_GONE = "That card isn't here anymore.";
// R-A lines (plan §6), above Show answer or in the hint's place after reveal, until the next tap.
const SKIPPED = 'Skipped. That card stays due for next time.';
const SET_ASIDE = 'Set aside. Bring it back from its deck page.';
const FLAGGED = "Flagged. It's listed on its deck page.";
const UNFLAGGED = 'Flag removed.';
const UNDO_CHANGED = 'Not undone. That card changed in another window, so your rating stays.';
const UNDO_GONE = "Not undone. That card isn't here anymore.";

type Phase =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'gone' }
  /**
   * `typed` (R-C2): the answer mode when the card appeared, fixed for its life on screen ('line': an <input>,
   * 'lines': a textarea, for an expected answer of several lines; false: Show answer). `attempt`: what's typed,
   * in memory only.
   */
  | { kind: 'card'; card: Card; snap: CardSnapshot; revealed: boolean; at: number; revealAt: Date | null; typed: TypedMode; attempt: string }
  | { kind: 'wait'; dueAt: Date }
  /** `at`: when Done appeared, for D16's guard on Undo last rating (it sits where the keys were). */
  | { kind: 'done'; at: number };

type TypedMode = false | 'line' | 'lines';

/** R-C2: a card's answer mode as it appears: its note's, and the field its expected answer needs. */
function typedModeOf(snap: Snapshot, card: Card): TypedMode {
  const note = snap.notesById.get(card.noteId);
  // R-C3 (§6): a Cloze card never shows the typed field (saves never give a Cloze note an answer mode anyway).
  if (note?.answerMode !== 'type' || isClozeSlot(card.slot)) return false;
  return isOneLine(expectedOf(note, card.slot).answer) ? 'line' : 'lines';
}

/**
 * The last saved rating, in memory only (D133), with its key's word for "Undo Good". R-D1 (D149): `prevLast` is the
 * card's latest rating before it (null: none), which an undo puts back into the label map.
 */
type UndoState = UndoRecord & { label: string; prevLast: LastRating | null };
/** One line in the action zone: ink for what happened, red for a save that failed. */
type Notice = { kind: 'note' | 'error'; text: string };
type MenuState = { view: MenuView; error: string | null; busy: boolean };
/**
 * Where focus goes once nothing is inert (plan §6): 'more' = ⋯; 'show' = the card's Show answer;
 * 'after-undo' = Show answer on a card (⋯ once the answer shows), Done for now while waiting, Back to
 * home on Done; 'undo' = the Undo button again, after an undo that failed to save (CR-19A H2); 'info' = the
 * label row's (i), after its info sheet closes (R-D1).
 */
type FocusTarget = 'show' | 'more' | 'after-undo' | 'undo' | 'info';

/** What a session keeps from when it began (D133): its scope, start, and Done's starting numbers. */
interface Meta {
  scope: string;
  early: boolean;
  startedAt: number;
  dayKey: string;
  startXp: XpParts | null;
  startGoal: GoalDay | null;
  hadToday: boolean;
  startUnstudied: ReadonlyMap<string, number>;
}

type SavedRating = Extract<RatingResult, { status: 'saved' }>;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const spoken = (s: number) => (s >= 60 ? `about ${Math.round(s / 60)} minute${Math.round(s / 60) === 1 ? '' : 's'}` : `${s} second${s === 1 ? '' : 's'}`);
const msOf = (d: Date | null) => (d ? d.getTime() : null);
const fine = () => typeof window !== 'undefined' && window.matchMedia(FINE_POINTER).matches;

export function Review({ deckId, early = false }: { deckId?: string; early?: boolean }) {
  const { db, scheduler } = useApp();
  const [phase, setPhaseState] = useState<Phase>({ kind: 'loading' });
  const [data, setData] = useState<Snapshot | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [meta, setMeta] = useState<Meta | null>(null);
  /** Skip for this session: filters the due list only, never computeDue's input (D133). */
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(() => new Set());
  const [rated, setRated] = useState<Grade | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState('');
  /** v3 A4: the edit sheet is open over the revealed card. */
  const [editing, setEditing] = useState(false);
  /** R-A: the ⋯ menu ("This card") or its Keyboard shortcuts, over the card. */
  const [menu, setMenu] = useState<MenuState | null>(null);
  /** One line in the action zone (cleared by the next tap). */
  const [notice, setNotice] = useState<Notice | null>(null);
  /** D126: the last saved rating, while it can still be undone. */
  const [undo, setUndo] = useState<UndoState | null>(null);
  /** A rating, an undo or a menu save is running: Undo is off. */
  const [saving, setSaving] = useState(false);
  const [finePointer] = useState(fine);
  /** R-D1: each card's latest rating (its full history), for Missed last time. Null until the session's first read. */
  const [ratingMap, setRatingMap] = useState<LastRatings | null>(null);

  // Callbacks read the latest values through refs; rendering reads state.
  const phaseRef = useRef<Phase>(phase);
  const dataRef = useRef<Snapshot | null>(null);
  const metaRef = useRef<Meta | null>(null);
  const skippedRef = useRef<ReadonlySet<string>>(new Set());
  const undoRef = useRef<UndoState | null>(null);
  /** The label map as the latest save or undo left it (state follows in the same render as the next card). */
  const ratingRef = useRef<LastRatings>(new Map());
  /** Cards already re-read for a given lastReviewAt, so a mismatch a re-read can't fix isn't read again and again. */
  const reread = useRef<Set<string>>(new Set());
  const busy = useRef(false);
  /**
   * Bumped at every rating tap. A once-a-minute or back-on-screen re-read notes it when it starts and
   * throws its result away if a rating came in meanwhile, so an older read never overwrites the counts
   * the rating's own re-read set (CR-1 M5). Undo and the menu's saves bump it too.
   */
  const ratings = useRef(0);
  /** True between a rating and the next card, so focus can move from the keys to Show answer. */
  const afterRating = useRef(false);
  const showRef = useRef<HTMLButtonElement>(null);
  /** R-C2: the typed card's field ("Your answer"). */
  const fieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  /**
   * D146(3): text has gone into the field since this card arrived (any input, paste or composition). Until then
   * Ctrl/⌘+Z in the field undoes the last rating; after, it's the field's own undo. Cleared when a card arrives.
   */
  const fieldTouched = useRef(false);
  const zoneRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  /** R-D1: the label row's (i). */
  const infoRef = useRef<HTMLButtonElement>(null);
  const waitRef = useRef<HTMLAnchorElement>(null);
  const homeRef = useRef<HTMLAnchorElement>(null);
  /** The Undo button on screen: the header's, or Done's "Undo last rating" (never both). */
  const undoBtnRef = useRef<HTMLButtonElement>(null);
  /** Set by an action whose focus moves once the menu or the sheet is closed and the review isn't inert. */
  const pendingFocus = useRef<FocusTarget | null>(null);

  useTitle(phase.kind === 'done' ? 'Done' : 'Review');
  // R-C2 (D145): while a typed card is at its question, the session follows the phone keyboard (--kb-offset).
  const typedQuestion = phase.kind === 'card' && phase.typed !== false && !phase.revealed;
  useKeyboardOffset(zoneRef, typedQuestion);
  // The several-line field grows with what's typed (2 to 5 lines; the CSS caps it).
  const attemptNow = phase.kind === 'card' ? phase.attempt : '';
  useLayoutEffect(() => {
    if (fieldRef.current instanceof HTMLTextAreaElement) growToFit(fieldRef.current);
  }, [attemptNow, typedQuestion]);

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  const setUndoState = useCallback((u: UndoState | null) => {
    undoRef.current = u;
    setUndo(u);
  }, []);
  const setRatings = useCallback((m: LastRatings) => {
    ratingRef.current = m;
    setRatingMap(m);
  }, []);

  const scopeKey = deckId ?? ALL_DECKS;
  // D133: set-aside cards never take part (activeCards); a skipped card is filtered later, from the output.
  const scope = useCallback((snap: Snapshot) => activeCards(deckId ? snap.cards.filter((c) => c.deckId === deckId) : snap.cards), [deckId]);
  // Only a deck's own session can study ahead (D63: never from Today).
  const includeHeldBack = early && deckId !== undefined;
  const dueOf = useCallback(
    (snap: Snapshot, t: Date) =>
      computeDue({ cards: scope(snap), tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, t), now: t }, { includeHeldBack }).due,
    [scope, includeHeldBack],
  );
  /** The cards rated this session: in-scope reviews since it began (D133), so an undo takes one away. */
  const sessionIdsOf = useCallback(
    (snap: Snapshot, startedAt: number) => new Set(sessionReviews(snap.recentReviews, scopeKey, startedAt).map((r) => r.cardId)),
    [scopeKey],
  );
  /** "N left" for the live region, from the latest snapshot. */
  const leftOf = useCallback(
    (snap: Snapshot, t: Date) => {
      const m = metaRef.current;
      return leftCount(dueOf(snap, t), scope(snap), m ? sessionIdsOf(snap, m.startedAt) : new Set(), t, skippedRef.current);
    },
    [dueOf, scope, sessionIdsOf],
  );

  /**
   * Reads the cards again. If that read fails after a save, the last snapshot carries on with the save
   * applied (`fallback`: withSavedRating, withUndone), so the counts and Test mode's share stay right.
   */
  const refresh = useCallback(
    async (fallback?: (old: Snapshot) => Snapshot): Promise<{ snap: Snapshot; t: Date }> => {
      const t = new Date();
      let snap: Snapshot;
      try {
        snap = await loadSnapshot(db, t);
      } catch (e) {
        const old = dataRef.current;
        if (!old) throw e;
        snap = fallback ? fallback(old) : old;
      }
      dataRef.current = snap;
      setData(snap);
      setNow(t);
      return { snap, t };
    },
    [db],
  );

  /** cardGone, for the background re-read (set after each render; cardGone is a plain function below). */
  const goneRef = useRef<() => void>(() => {});
  /**
   * The clock's re-read while a card is shown. A rating tapped while it was reading wins: its result is dropped.
   * CR-20A F1: if the card on screen is gone from the cards (deleted in another tab, or its blank removed there),
   * the line says so and the next card comes (no review is written).
   */
  const backgroundRefresh = useCallback(async () => {
    const started = ratings.current;
    const t = new Date();
    let snap: Snapshot;
    try {
      snap = await loadSnapshot(db, t);
    } catch {
      return; // the last snapshot stays; the next tick tries again
    }
    if (ratings.current !== started) return;
    dataRef.current = snap;
    setData(snap);
    setNow(t);
    const p = phaseRef.current;
    if (p.kind === 'card' && !busy.current && !snap.cards.some((c) => c.id === p.card.id)) goneRef.current();
  }, [db]);

  /** D133: the session record, written when a card appears, after each rating, skip and undo. */
  const persist = useCallback((current: SessionCurrent | null) => {
    const m = metaRef.current;
    if (!m) return;
    writeSession({
      v: 1,
      scope: m.scope,
      early: m.early,
      startedAt: m.startedAt,
      dayKey: m.dayKey,
      current,
      skipped: [...skippedRef.current],
      startXp: m.startXp,
      startGoal: m.startGoal,
      hadToday: m.hadToday,
      startUnstudied: [...m.startUnstudied],
    });
  }, []);

  /**
   * Picked again after every rating (D3): a due card, a countdown to one within 90 s, or Done. `prefer`
   * (resume, undo) is shown at its question if it's still that card, unchanged, due and not skipped
   * (D133); otherwise the normal pick.
   */
  const advance = useCallback(
    (snap: Snapshot, t: Date, prefer?: SessionCurrent | null) => {
      if (deckId && !snap.decks.some((d) => d.id === deckId)) {
        setPhase({ kind: 'gone' });
        return;
      }
      setError(null);
      const skip = skippedRef.current;
      const due = withoutSkipped(dueOf(snap, t), skip);
      const preferred = preferredCard(due, prefer);
      const startedAt = metaRef.current?.startedAt ?? t.getTime();
      const pick = preferred ? ({ kind: 'card', card: preferred } as const) : pickNext(due, scope(snap), sessionIdsOf(snap, startedAt), t, skip);
      if (pick.kind === 'card') {
        // R-C2: the answer mode is fixed here, and the attempt starts empty (a rating, Skip, Undo, resume).
        fieldTouched.current = false;
        setPhase({ kind: 'card', card: pick.card, snap: snapshotOf(pick.card), revealed: false, at: stamp(), revealAt: null, typed: typedModeOf(snap, pick.card), attempt: '' });
        persist(snapshotOf(pick.card));
      } else if (pick.kind === 'wait') {
        setPhase({ kind: 'wait', dueAt: pick.dueAt });
        persist(null);
      } else {
        setPhase({ kind: 'done', at: stamp() });
        clearSession();
      }
    },
    [deckId, dueOf, persist, scope, sessionIdsOf, setPhase],
  );

  const refreshAndAdvance = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const { snap, t } = await refresh();
      advance(snap, t);
    } finally {
      busy.current = false;
    }
  }, [advance, refresh]);

  /**
   * Start, or resume (D133): a valid record for this scope carries on with its start, its skipped cards
   * and Done's starting numbers, and its current card at its question if it's unchanged. Another scope's
   * record is replaced. Then the first card.
   */
  const begin = useCallback(
    async (alive: () => boolean) => {
      const started = new Date();
      const rec = readSession(started);
      const resume = rec && rec.scope === scopeKey ? rec : null;
      // The XP read is separate: if it fails, Done just leaves the XP out. So is the goal's: if it fails,
      // Done shows the goal row but never "Daily goal done."
      const xpRead = resume
        ? Promise.resolve(resume.startXp)
        : loadXp(db).then(
            (r) => r.xp,
            () => null,
          );
      const goalRead = resume ? Promise.resolve(resume.startGoal) : loadGoalDay(db, started).catch(() => null);
      // R-D1 (D149): every in-scope card's latest rating from its full history. If it fails, the map starts empty and
      // each card shown is read again on its own (entryStale), so a failed read never shows a false flag.
      const labelsRead = lastRatings(db, scheduler, deckId ? { deckId } : {}).catch(() => new Map<string, LastRating>());
      const [{ snap, t }, xp, goal, labels] = await Promise.all([refresh(), xpRead, goalRead, labelsRead]);
      if (!alive()) return;
      reread.current = new Set();
      setRatings(labels);
      let m: Meta;
      if (resume) {
        m = {
          scope: scopeKey,
          early: includeHeldBack,
          startedAt: resume.startedAt,
          dayKey: resume.dayKey,
          startXp: resume.startXp,
          startGoal: resume.startGoal,
          hadToday: resume.hadToday,
          startUnstudied: new Map(resume.startUnstudied),
        };
        skippedRef.current = new Set(resume.skipped);
      } else {
        const todayStart = startOfLocalDay(t).getTime();
        const unstudied = new Map<string, number>();
        for (const c of scope(snap)) {
          if (isNewCard(c) && testApplies(snap.tests.get(c.deckId), t)) unstudied.set(c.deckId, (unstudied.get(c.deckId) ?? 0) + 1);
        }
        m = {
          scope: scopeKey,
          early: includeHeldBack,
          startedAt: started.getTime(),
          dayKey: localDayKey(started),
          startXp: xp,
          startGoal: goal,
          // Plan §3: whether today already had a review before this session.
          hadToday: snap.recentReviews.some((r) => r.reviewTime.getTime() >= todayStart),
          startUnstudied: unstudied,
        };
        skippedRef.current = new Set();
      }
      metaRef.current = m;
      setMeta(m);
      setSkipped(skippedRef.current);
      advance(snap, t, resume?.current ?? null);
    },
    [advance, db, deckId, includeHeldBack, refresh, scheduler, scope, scopeKey, setRatings],
  );

  useEffect(() => {
    let alive = true;
    begin(() => alive).catch(() => {
      if (alive) setPhase({ kind: 'failed' });
    });
    return () => {
      alive = false;
    };
  }, [begin, setPhase]);

  // The clock. Waiting ticks every second, but the time shown always comes from the card's dueAt;
  // at zero the screen picks again. Otherwise the count is redone once a minute, and whenever the
  // app comes back on screen (a clock that jumped mid-wait shows the card).
  const waiting = phase.kind === 'wait';
  useEffect(() => {
    const id = window.setInterval(
      () => {
        const t = new Date();
        setNow(t);
        const p = phaseRef.current;
        if (p.kind === 'wait' && t.getTime() >= p.dueAt.getTime()) void refreshAndAdvance();
        else if (p.kind === 'card' && !waiting && !busy.current) void backgroundRefresh();
      },
      waiting ? 1000 : 60_000,
    );
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || busy.current) return;
      const p = phaseRef.current;
      if (p.kind === 'wait') void refreshAndAdvance();
      else if (p.kind === 'card') void backgroundRefresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [waiting, backgroundRefresh, refreshAndAdvance]);

  /** Show answer, and a typed card's Check answer (R-C2): nothing is written; D16's guard starts again. */
  function show() {
    const p = phaseRef.current;
    if (p.kind !== 'card' || p.revealed) return;
    if (sinceMs(p.at) < GUARD_MS) return;
    setNotice(null);
    setPhase({ ...p, revealed: true, at: stamp(), revealAt: new Date() });
  }

  /** R-C2: what's typed, kept in the card phase only (never stored). */
  function setAttempt(text: string) {
    const p = phaseRef.current;
    if (p.kind !== 'card' || p.revealed) return;
    setPhase({ ...p, attempt: text });
  }

  function markTouched() {
    fieldTouched.current = true;
  }

  /**
   * The field's input (typing, a paste, composed text, a deletion): kept, and the field counts as touched.
   * R-C3 §0 (CR-19M, QA-19L): within D16's 400 ms guard after the card arrives (the field takes focus then), input
   * lands nowhere: a digit pressed right after the rating digit doesn't type into the next card's field. The field is
   * controlled, so React puts its value back.
   */
  function onAttemptInput(text: string) {
    const p = phaseRef.current;
    if (p.kind === 'card' && !p.revealed && sinceMs(p.at) < GUARD_MS) return;
    markTouched();
    setAttempt(text);
  }

  /**
   * R-C2: Enter in the field checks; Shift+Enter makes a new line in the several-line field. A held key's
   * repeats and Enter while an input method is composing do nothing here.
   * D146(3): Ctrl/⌘+Z (no Shift or Alt; not a held key's repeat, not mid-composition; fine pointers, Undo on
   * offer) undoes the last rating only while nothing has been typed into the field since the card arrived.
   * Otherwise it's left to the browser: the field's own undo.
   */
  function onAttemptKey(e: ReactKeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const composing = e.nativeEvent.isComposing || e.keyCode === 229;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'z' || e.key === 'Z' || e.code === 'KeyZ')) {
      if (e.repeat || composing || fieldTouched.current || undoRef.current === null || !window.matchMedia(FINE_POINTER).matches) return;
      e.preventDefault();
      void undoLast('key');
      return;
    }
    if (e.key !== 'Enter' || composing) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.shiftKey && e.currentTarget instanceof HTMLTextAreaElement) return;
    e.preventDefault();
    if (!e.repeat) show();
  }

  /** R-C2: a held Enter on Check answer clicks it once (its first press); the repeats don't (D16's guard can't catch them). */
  function onCheckKey(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'Enter' && e.repeat) e.preventDefault();
  }

  /** R-C2: where a typed card's question puts focus: the field on fine pointers, Check answer on touch. */
  const questionTarget = (p: Phase): HTMLElement | null =>
    p.kind === 'card' && p.typed && window.matchMedia(FINE_POINTER).matches ? fieldRef.current : showRef.current;

  /** A card deleted in another open copy of the app: one line, and the next card (its Show answer takes focus). */
  function cardGone() {
    setMenu(null);
    setEditing(false);
    setNotice({ kind: 'note', text: CARD_GONE });
    setLive(CARD_GONE);
    afterRating.current = true;
    void refreshAndAdvance();
  }
  useLayoutEffect(() => {
    goneRef.current = cardGone;
  });

  function closeEdit(result: EditResult) {
    setEditing(false);
    if (result.kind === 'missing') {
      // Deleted in another tab: nothing was saved; say so and go on to the next card (CR-13 m4).
      cardGone();
      return;
    }
    const p = phaseRef.current;
    if (result.kind === 'saved' && dataRef.current) {
      // Only the note's text changes (D140): the card shows it through faceOf. The card and its snapshot stay,
      // so the rating still saves against the same card state.
      const snap = withNote(dataRef.current, result.note);
      dataRef.current = snap;
      setData(snap);
    }
    // `at` restarts D16's 400 ms guard, so a tap that lands on a key as the sheet closes does nothing.
    if (p.kind === 'card') setPhase({ ...p, at: stamp() });
    pendingFocus.current = 'more';
  }

  async function rate(grade: Grade, label: string) {
    const p = phaseRef.current;
    if (p.kind !== 'card' || !p.revealed || busy.current) return;
    if (sinceMs(p.at) < GUARD_MS) return;
    busy.current = true;
    setSaving(true);
    ratings.current += 1;
    setNotice(null);
    const tap = new Date();
    // The keys turn off at the tap and stay off until the next card appears.
    setRated(grade);
    setError(null);
    let result: RatingResult;
    const prevLast = ratingRef.current.get(p.card.id) ?? null;
    try {
      result = await saveRating(db, scheduler, p.snap, grade, tap);
    } catch (err) {
      // Nothing was logged; the keys come back on, and the line says what to tap (check 5). Undo stays as it was.
      busy.current = false;
      setSaving(false);
      setRated(null);
      const text = isQuotaError(err) ? OUT_OF_SPACE : notSaved(label);
      setError(text);
      setLive(text);
      return;
    }
    // D133: each saved rating replaces what Undo takes back; a stale one leaves it as it was.
    if (result.status === 'saved') setUndoState({ ...undoRecordOf(result), label, prevLast });
    // R-D1: the card's latest rating is this one; the map's state changes with the next card (one render).
    const labelsAfter = result.status === 'saved' ? withRatingSaved(ratingRef.current, result.review, result.card) : ratingRef.current;
    ratingRef.current = labelsAfter;
    try {
      const saved: SavedRating | null = result.status === 'saved' ? result : null;
      const { snap, t } = await refresh(saved ? (old) => withSavedRating(old, saved) : undefined);
      setRatings(labelsAfter);
      if (saved) {
        const left = leftOf(snap, t);
        setLive(grade === Rating.Again ? `Again. It comes back later in this session. ${left}${NBSP}left.` : `Rated ${label}. ${left}${NBSP}left.`);
      }
      afterRating.current = true;
      advance(snap, t);
    } finally {
      busy.current = false;
      setSaving(false);
      setRated(null);
    }
  }

  /**
   * Undo last rating (D126, D133). Shares the busy flag with the keys; on Done, D16's guard applies (the
   * button sits where the keys were). Worked: the re-read decides what shows (the restored card at its
   * question if it's due). Refused: one ink line and the rating stays. Failed: a red line, Undo stays.
   * `from`: a tap on an Undo button, or Ctrl/⌘+Z (whose focus stays where it was, so the keys still act).
   */
  async function undoLast(from: 'button' | 'key') {
    const u = undoRef.current;
    const p = phaseRef.current;
    if (!u || busy.current || menu || editing) return;
    if (p.kind === 'done' && sinceMs(p.at) < GUARD_MS) return;
    busy.current = true;
    setSaving(true);
    ratings.current += 1;
    setNotice(null);
    let status: 'undone' | 'changed' | 'missing';
    try {
      status = await undoRating(db, u);
    } catch (err) {
      busy.current = false;
      setSaving(false);
      const text = isQuotaError(err) ? OUT_OF_SPACE : notSaved('Undo');
      setNotice({ kind: 'error', text });
      setLive(text);
      // CR-19A H2: Undo stays, and a tap's focus goes back to it (it was off while the save ran, so focus
      // fell away). CR-19B F2: Ctrl/⌘+Z's focus never moved, so it stays put and the keys keep working.
      if (from === 'button') pendingFocus.current = 'undo';
      return;
    }
    setUndoState(null);
    // R-D1 (D149): the previous latest rating goes back, whether the re-read works or withUndone carries on.
    const labelsAfter = status === 'undone' ? withRatingUndone(ratingRef.current, { cardId: u.cardId, prevLast: u.prevLast }) : ratingRef.current;
    ratingRef.current = labelsAfter;
    try {
      if (status === 'undone') {
        const { snap, t } = await refresh((old) => withUndone(old, u));
        setRatings(labelsAfter);
        // The restored card's Show answer; Back to home if the undo lands on Done again (plan §6).
        pendingFocus.current = 'after-undo';
        advance(snap, t, { cardId: u.cardId, reps: u.before.reps, lastReviewAtMs: msOf(u.before.lastReviewAt) });
        // UI-CRIT-19B: on Done again the card can't be shown, so the line says where it is: still due
        // (skipped for this session), or set aside (another window set it aside meanwhile; R-B §0).
        const text = undoneNote(u.label, phaseRef.current.kind === 'done', snap.cards.find((c) => c.id === u.cardId));
        setNotice({ kind: 'note', text });
        setLive(`${text} ${leftOf(snap, t)}${NBSP}left.`);
      } else {
        const text = status === 'changed' ? UNDO_CHANGED : UNDO_GONE;
        setNotice({ kind: 'note', text });
        setLive(text);
        pendingFocus.current = 'after-undo';
        // The counts follow the other window's change; the card on screen stays.
        await refresh().catch(() => undefined);
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  function openMenu() {
    const p = phaseRef.current;
    if (p.kind !== 'card' || busy.current) return;
    setNotice(null);
    setMenu({ view: 'menu', error: null, busy: false });
  }

  /** R-D1: (i) opens the info sheet. It reveals, rates and saves nothing. */
  function openInfo() {
    const p = phaseRef.current;
    if (p.kind !== 'card' || busy.current) return;
    setNotice(null);
    setMenu({ view: 'info', error: null, busy: false });
  }

  /** Closing the menu: focus back on ⋯ (on (i) for the info sheet), and D16's guard starts again (plan §6). */
  function closeMenu() {
    if (busy.current) return;
    const fromInfo = menu?.view === 'info';
    setMenu(null);
    const p = phaseRef.current;
    if (p.kind === 'card') setPhase({ ...p, at: stamp() });
    pendingFocus.current = fromInfo ? 'info' : 'more';
  }

  /** A menu save: the rows are off while it runs; a failure keeps the sheet open with a red line. */
  async function menuSave(save: () => Promise<'saved' | 'missing'>, button: string): Promise<boolean> {
    busy.current = true;
    setSaving(true);
    ratings.current += 1;
    setMenu((m) => m && { ...m, busy: true, error: null });
    let status: 'saved' | 'missing';
    try {
      status = await save();
    } catch (err) {
      busy.current = false;
      setSaving(false);
      setMenu((m) => m && { ...m, busy: false, error: isQuotaError(err) ? OUT_OF_SPACE : notSaved(button) });
      return false;
    }
    busy.current = false;
    setSaving(false);
    if (status === 'missing') {
      cardGone();
      return false;
    }
    return true;
  }

  async function onMenu(action: MenuAction) {
    const p = phaseRef.current;
    const snap = dataRef.current;
    if (p.kind !== 'card' || !snap || busy.current) return;
    const id = p.card.id;
    if (action === 'shortcuts') {
      setMenu({ view: 'shortcuts', error: null, busy: false });
    } else if (action === 'edit') {
      if (!p.revealed) return;
      setMenu(null);
      setEditing(true);
    } else if (action === 'skip') {
      // Nothing is written: the card stays due, and still counts on Today and the deck page (D133).
      skippedRef.current = new Set(skippedRef.current).add(id);
      setSkipped(skippedRef.current);
      setMenu(null);
      const t = new Date();
      setNotice({ kind: 'note', text: SKIPPED });
      pendingFocus.current = 'show';
      advance(snap, t);
      setLive(`${SKIPPED} ${leftOf(snap, t)}${NBSP}left.`);
    } else if (action === 'flag') {
      const on = p.card.flaggedAt == null;
      const at = new Date();
      if (!(await menuSave(() => setFlag(db, id, on, at), on ? 'Flag for later' : 'Remove flag'))) return;
      const q = phaseRef.current;
      // The card stays, its answer showing or not; D16's guard starts again as the sheet closes.
      if (q.kind === 'card' && q.card.id === id) setPhase({ ...q, card: { ...q.card, flaggedAt: on ? at : null }, at: stamp() });
      const text = on ? FLAGGED : UNFLAGGED;
      setMenu(null);
      setNotice({ kind: 'note', text });
      pendingFocus.current = 'more';
      setLive(`${text} ${leftOf(snap, new Date())}${NBSP}left.`);
    } else if (action === 'aside') {
      const at = new Date();
      if (!(await menuSave(() => setAside(db, id, at), 'Set card aside'))) return;
      busy.current = true;
      try {
        const { snap: next, t } = await refresh((old) => ({ ...old, cards: old.cards.map((c) => (c.id === id ? { ...c, suspendedAt: at } : c)) }));
        setMenu(null);
        setNotice({ kind: 'note', text: SET_ASIDE });
        pendingFocus.current = 'show';
        advance(next, t);
        setLive(`${SET_ASIDE} ${leftOf(next, t)}${NBSP}left.`);
      } finally {
        busy.current = false;
      }
    }
  }

  // Focus: the answer when it appears (CardPile moves it there, so it's read out); Show answer when a
  // new card replaces the keys after a rating (the keys it was on are gone). The first card moves no focus.
  const phaseKey = phase.kind === 'card' ? `${phase.card.id}:${phase.snap.reps}:${phase.revealed}` : phase.kind;
  useLayoutEffect(() => {
    const p = phaseRef.current;
    if (p.kind !== 'card' || p.revealed) return;
    // R-C2: a typed card at its question, however it arrived (the first card too), takes focus at once.
    if (p.typed) {
      afterRating.current = false;
      (window.matchMedia(FINE_POINTER).matches ? fieldRef.current : showRef.current)?.focus({ preventScroll: true });
      return;
    }
    if (!afterRating.current) return;
    afterRating.current = false;
    if (!document.activeElement || document.activeElement === document.body) showRef.current?.focus({ preventScroll: true });
  }, [phaseKey]);

  // CR-13 m6, CR-3 B1: focus moves in the commit that lifts `inert` from the review, never in a frame
  // callback that could run while the wrapper was still inert (focus would fall to the page).
  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (!target || menu || editing) return;
    const p = phaseRef.current;
    let el: HTMLElement | null;
    if (target === 'more') el = moreRef.current;
    else if (target === 'info') el = infoRef.current ?? moreRef.current;
    else if (target === 'undo') el = undoBtnRef.current;
    else if (p.kind === 'card') el = p.revealed ? (target === 'after-undo' ? moreRef.current : null) : questionTarget(p);
    else if (p.kind === 'wait') el = waitRef.current;
    else if (p.kind === 'done') el = target === 'after-undo' ? homeRef.current : null; // otherwise Done takes focus itself
    else return; // still loading: try again after the next commit
    pendingFocus.current = null;
    el?.focus({ preventScroll: true });
  });

  // The keyboard (A08, D135): Space, 1–4 and Ctrl/⌘+Z, through the same show/rate/undo as a tap, so D16's
  // guard and the busy check apply. preventDefault() only when the app acts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const p = phaseRef.current;
      const action = reviewKeyAction(e, {
        phase: p.kind === 'card' ? (p.revealed ? 'answer' : 'question') : p.kind === 'wait' || p.kind === 'done' ? p.kind : 'other',
        overlayOpen: menu !== null || editing || document.querySelector('[role="dialog"]') !== null,
        editableTarget: isEditableTarget(e.target),
        focusOk: focusAllowsKeys(document.activeElement),
        finePointer: window.matchMedia(FINE_POINTER).matches,
        canUndo: undoRef.current !== null,
      });
      if (!action) return;
      e.preventDefault();
      // R-C2: Space on a typed card's question never checks: it moves focus into the field.
      if (action.kind === 'show' && p.kind === 'card' && p.typed) fieldRef.current?.focus({ preventScroll: true });
      else if (action.kind === 'show') show();
      else if (action.kind === 'rate') void rate(action.grade, labelOf(action.grade));
      else void undoLast('key');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // R-D1 (D149): the card on screen's entry must match its stored lastReviewAt and (R-D2 R17) reps (another window
  // rated or undid it, or the session's read failed); otherwise that one card's history is read again. Once per card,
  // lastReviewAt and reps (a rating dated at the same lastReviewAt, D23, and its undo each read again).
  const shownId = phase.kind === 'card' ? phase.card.id : null;
  const shownStored = shownId && data ? data.cards.find((c) => c.id === shownId) : undefined;
  const shownLastMs = shownStored ? msOf(shownStored.lastReviewAt) : null;
  const shownReps = shownStored ? shownStored.reps : null;
  const shownStale = shownStored !== undefined && ratingMap !== null && entryStale(shownStored, ratingMap.get(shownStored.id));
  useEffect(() => {
    if (!shownId || !shownStale) return;
    const key = `${shownId}:${shownLastMs ?? 'none'}:${shownReps ?? 'none'}`;
    if (reread.current.has(key)) return;
    reread.current.add(key);
    let alive = true;
    let landed = false;
    lastRatings(db, scheduler, { cardIds: [shownId] }).then(
      (fresh) => {
        landed = true;
        if (alive) setRatings(withRatingsReread(ratingRef.current, [shownId], fresh));
      },
      () => {
        landed = true; // no flag shown from a stale entry: labelsOf reads the stored copy; the next change tries again
      },
    );
    return () => {
      alive = false;
      // CR-19L O1: a read dropped before it landed (the card moved on, or StrictMode's second run) can be tried again.
      if (!landed) reread.current.delete(key);
    };
  }, [db, scheduler, setRatings, shownId, shownLastMs, shownReps, shownStale]);

  if (phase.kind === 'gone') return <Navigate to="/" replace />;
  if (phase.kind === 'failed') {
    return (
      <StorageError
        onRetry={async () => {
          try {
            if (metaRef.current) await refreshAndAdvance();
            else await begin(() => true);
            return true;
          } catch {
            return false;
          }
        }}
      />
    );
  }
  if (phase.kind === 'loading' || !data || !meta) return <div className="booting" aria-busy="true" />;
  const session = sessionIdsOf(data, meta.startedAt);
  if (phase.kind === 'done') {
    return (
      // CR-19A F1: each arrival on Done reads the streak, the XP and the goal again, so an undo that lands
      // here again (its card can't be shown: skipped, or set aside in another window) shows the numbers
      // without that rating. Done itself stays mounted, so its status line is still a live region that
      // announces "Your Good rating is undone. That card is still due." or "…set aside." (a remounted one would hold the
      // text from the start).
      <Done
        arrival={phase.at}
        count={session.size}
        milestone={milestoneOf(data, meta.startUnstudied, session, now)}
        startXp={meta.startXp}
        startGoal={meta.startGoal}
        hadToday={meta.hadToday}
        rows={sessionDeckRows(session, data.cards, data.decks)}
        next={session.size > 0 ? nextDueLine(scope(data), now, heldBackDueTomorrow(scope(data), data.tests, data.firstReviewAt, notesTodayOf(data, now), now)) : null}
        undoable={undo !== null}
        undoBusy={saving}
        onUndo={() => void undoLast('button')}
        notice={notice}
        homeRef={homeRef}
        undoRef={undoBtnRef}
      />
    );
  }

  const saved = sessionReviews(data.recentReviews, scopeKey, meta.startedAt).length;
  const due = dueOf(data, now);
  const left = leftCount(due, scope(data), session, now, skipped);
  const fraction = progressFraction(saved, left);
  const card = phase.kind === 'card' ? phase.card : null;
  const deck = card ? data.decks.find((d) => d.id === card.deckId) : undefined;
  const secondsLeft = phase.kind === 'wait' ? Math.max(0, Math.ceil((phase.dueAt.getTime() - now.getTime()) / 1000)) : 0;
  // The pile under the card: cards left including this one, ≥3 → 2 layers, 2 → 1, 1 → none.
  const layers = left >= 3 ? 2 : left === 2 ? 1 : 0;
  const times = phase.kind === 'card' ? returnTimes(scheduler, phase, now) : null;
  const noticeLine = notice && <p className={notice.kind === 'error' ? 'review-notice is-error' : 'review-notice'}>{notice.text}</p>;
  // R-C2: a checked typed card's two answers and status, from the note as it is now (an edit in review counts).
  const note = phase.kind === 'card' ? data.notesById.get(phase.card.noteId) : undefined;
  let typedView: TypedView | null = null;
  if (phase.kind === 'card' && phase.typed && phase.revealed && note) {
    const expected = expectedOf(note, phase.card.slot);
    typedView = { attempt: phase.attempt, result: compareTyped(phase.attempt, expected.answer, expected.accept) };
  }
  const fieldProps =
    phase.kind === 'card'
      ? {
          id: 'typed-answer',
          className: phase.typed === 'lines' ? 'input type-input is-lines' : 'input type-input',
          value: phase.attempt,
          autoCapitalize: 'off',
          autoCorrect: 'off',
          autoComplete: 'off',
          spellCheck: false,
          enterKeyHint: 'done' as const,
          'aria-describedby': phase.card.slot === 'rev' ? `${QUESTION_ID} ${CUE_ID}` : QUESTION_ID,
          onKeyDown: onAttemptKey,
          // D146(3): any text into the field (typing, a paste, an input method starting) hands Ctrl/⌘+Z to the field.
          onPaste: markTouched,
          onCompositionStart: markTouched,
        }
      : null;
  // D146(5): one field per card arrival, so the browser's own undo in a new card's field can't bring back the
  // previous card's typing (a reused element would keep its undo history).
  const fieldKey = phase.kind === 'card' ? `${phase.card.id}:${phase.snap.reps}` : '';
  // R-D1: the labels from the stored copy (the latest snapshot's card), Missed from the label map. A stale entry
  // shows no flag until its re-read lands.
  const labelCard = phase.kind === 'card' ? (shownStored ?? phase.card) : null;
  const labels = labelCard ? labelsOf(labelCard, shownStale ? undefined : ratingMap?.get(labelCard.id)) : null;

  return (
    <>
    {/* While the menu or the edit sheet is open, the review behind it can't be reached or tapped (A-5). */}
    <div className="session-wrap" inert={editing || menu !== null || undefined}>
      <div className="session is-review" style={deckStyle(deck?.colour)}>
        <header className="session-bar">
          <Link className="btn-icon" to="/" aria-label="End session. Your ratings are saved.">
            <CloseIcon />
          </Link>
          <span className="count">
            {left}
            {NBSP}left
          </span>
          {/* D135: Undo, then ⋯. While waiting, ⋯'s slot stays empty, so nothing moves. */}
          <span className="bar-end">
            {undo && (
              <button
                className="btn-text review-undo"
                type="button"
                ref={undoBtnRef}
                aria-label={`Undo ${undo.label} rating`}
                disabled={saving}
                onClick={() => void undoLast('button')}
              >
                Undo
                <span className="undo-grade">
                  {NBSP}
                  {undo.label}
                </span>
              </button>
            )}
            {phase.kind === 'card' ? (
              <button
                className="btn-icon review-more"
                type="button"
                ref={moreRef}
                aria-label="More actions"
                aria-haspopup="dialog"
                aria-expanded={menu !== null}
                onClick={openMenu}
              >
                <MoreIcon />
              </button>
            ) : (
              <span className="more-slot" aria-hidden="true" />
            )}
          </span>
        </header>
        <div
          className="progress"
          role="progressbar"
          aria-label="Session progress"
          aria-valuemin={0}
          aria-valuemax={saved + left}
          aria-valuenow={saved}
          aria-valuetext={`${saved} reviewed, ${left} left`}
        >
          <span style={{ width: `${(fraction * 100).toFixed(1)}%` }} />
        </div>

        {phase.kind === 'wait' ? (
          // Nothing is due, but a card from this session comes back within 90 seconds (spec §2).
          <main className="card wait">
            <h1 className="t-hero">
              Next card in{' '}
              <span className="clock" aria-hidden="true">
                {clock(secondsLeft)}
              </span>
              <span className="sr-only">{spoken(secondsLeft)}</span>
            </h1>
            <p className="t-secondary">Cards you're still learning come back after a short wait. Your ratings are saved.</p>
          </main>
        ) : (
          <CardPile
            face={faceOfCard(data.notesById, phase.card)}
            slot={phase.card.slot}
            deck={deck}
            revealed={phase.revealed}
            layers={layers}
            cardKey={`${phase.card.id}:${phase.snap.reps}`}
            typed={typedView}
            labels={labels && <StageRow stage={labels.stage} missed={labels.missed} open={menu?.view === 'info'} onInfo={openInfo} infoRef={infoRef} />}
          />
        )}

        <div className={typedQuestion ? 'action-zone is-typing' : 'action-zone'} ref={zoneRef}>
          {!(phase.kind === 'card' && phase.revealed) && noticeLine}
          {phase.kind === 'card' && phase.revealed && (error ? <p className="hint is-error">{error}</p> : noticeLine || <p className="hint">{HINT}</p>)}
          {typedQuestion && fieldProps && phase.kind === 'card' && (
            // R-C2 (D145): no name and no placeholder; nothing here is ever saved.
            <div className="field type-answer">
              <label htmlFor="typed-answer">Your answer</label>
              {phase.typed === 'lines' ? (
                <textarea {...fieldProps} key={fieldKey} ref={fieldRef} rows={2} onChange={(e) => onAttemptInput(e.target.value)} />
              ) : (
                <input {...fieldProps} key={fieldKey} ref={fieldRef} type="text" onChange={(e) => onAttemptInput(e.target.value)} />
              )}
            </div>
          )}
          <div className={typedQuestion ? 'slot is-type' : 'slot'}>
            {phase.kind === 'wait' ? (
              <Link className="btn btn-secondary btn-wide" to="/" ref={waitRef}>
                Done for now
              </Link>
            ) : !phase.revealed ? (
              <button
                className="btn btn-primary"
                type="button"
                ref={showRef}
                onClick={show}
                // Enter on Check answer is the button's own click; a held Enter's repeats click nothing (as in the field).
                onKeyDown={phase.typed ? onCheckKey : undefined}
                aria-keyshortcuts={phase.typed ? 'Enter' : 'Space'}
                data-review-key=""
              >
                {phase.typed ? 'Check answer' : 'Show answer'}
              </button>
            ) : (
              <div className="keys" role="group" aria-label="How well did you know it?">
                {KEYS.map(({ grade, label, key }) => (
                  <button
                    key={grade}
                    className={rated === grade ? 'key is-rated' : 'key'}
                    type="button"
                    disabled={rated !== null}
                    // "Good, back in 5 days". A hidden ", back in " span would be read with a space before the
                    // comma (an out-of-flow span counts as a block), so the name is set here from the same words.
                    aria-label={times?.[grade] ? `${label}, back in ${times[grade]}` : undefined}
                    aria-keyshortcuts={key}
                    data-review-key=""
                    onClick={() => void rate(grade, label)}
                  >
                    {/* D135: the key's digit, on laptops and desktops only (CSS). */}
                    <kbd className="k-cap" aria-hidden="true">
                      {key}
                    </kbd>
                    <span className="k-label">
                      <CheckSmall />
                      {label}
                    </span>
                    {/* D69: when it comes back, from the same calculation a tap saves; nothing if that fails. */}
                    {times?.[grade] && <span className="k-time">{times[grade]}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {live}
        </p>
      </div>
    </div>
    {editing && phase.kind === 'card' && data.notesById.has(phase.card.noteId) && (
      <EditSheet
        key={phase.card.id}
        row={{ note: data.notesById.get(phase.card.noteId)!, cards: cardsOfNote(data.cards, phase.card.noteId) }}
        mode="review"
        slot={phase.card.slot}
        onClose={closeEdit}
      />
    )}
    {menu && phase.kind === 'card' && (
      <ReviewMenu
        view={menu.view}
        revealed={phase.revealed}
        flagged={phase.card.flaggedAt != null}
        finePointer={finePointer}
        error={menu.error}
        busy={menu.busy}
        info={labels && labelCard ? { stage: labels.stage, missed: labels.missed, card: labelCard, now } : null}
        onAction={(a) => void onMenu(a)}
        onClose={closeMenu}
      />
    )}
    </>
  );
}

/**
 * D69: the return time under each key, once the answer shows. Measured at the later of the reveal and
 * the latest minute tick, from D23's review time. Nothing is saved; a failure shows no times.
 */
function returnTimes(scheduler: Scheduler, phase: Extract<Phase, { kind: 'card' }>, now: Date): Partial<Record<Grade, string>> | null {
  if (!phase.revealed || !phase.revealAt) return null;
  try {
    const at = new Date(Math.max(phase.revealAt.getTime(), now.getTime()));
    const { from, dueAt } = previewDue(scheduler, phase.card, at);
    const out: Partial<Record<Grade, string>> = {};
    for (const { grade } of KEYS) out[grade] = formatReturn(dueAt[grade].getTime() - from.getTime());
    return out;
  } catch {
    return null;
  }
}

interface Milestone {
  deck: Deck;
  total: number;
}

/**
 * D45: a deck with a test ahead that had cards not studied when the session began, and now has every
 * card studied, with some of them rated in this session. With two, the soonest test wins (D41's order).
 */
function milestoneOf(data: Snapshot, startUnstudied: ReadonlyMap<string, number> | null, session: ReadonlySet<string>, now: Date): Milestone | null {
  if (!startUnstudied) return null;
  for (const deck of orderDecks(data.decks, data.tests, now)) {
    if (!testApplies(data.tests.get(deck.id), now) || (startUnstudied.get(deck.id) ?? 0) === 0) continue;
    // D133: a card set aside doesn't count toward "all N studied".
    const deckCards = activeCards(data.cards.filter((c) => c.deckId === deck.id));
    if (deckCards.length === 0 || deckCards.some(isNewCard) || !deckCards.some((c) => session.has(c.id))) continue;
    return { deck, total: deckCards.length };
  }
  return null;
}

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Plan §3: the total counts 0 → N over 480 ms (ease-out), starting 600 ms after it appears. Reduced
 * motion: N at once. Leaving cancels the timer and the frame. Only the visible digits use it; the
 * spoken total is the final number from the start.
 */
function useCountUp(target: number, delay = 600, duration = 480): number {
  const reduce = reduceMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduce) return;
    let frame = 0;
    const timer = window.setTimeout(() => {
      const start = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, Math.max(0, (t - start) / duration));
        setShown(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [target, delay, duration, reduce]);
  return reduce ? target : shown;
}

/** When the total's count-up ends (600 ms wait + 480 ms): the rank-up starts then. */
const COUNT_UP_END = 1080;

/**
 * The rank-up (rank-badges-plan.md, D80): a centred block with the 120px badge, the rank's name at the
 * XP total's size, "Level N" and the rank's line. Motion (round1.css): the badge plops in over 320 ms,
 * three sparkles follow 60 ms apart and fade by 1.2 s, one blink at 1.4 s; nothing loops, and reduced
 * motion shows the final state at once. Screen readers hear one polite line; its words are set just after
 * the block appears, so the live region announces them.
 */
function RankUp({ info, delay }: { info: LevelInfo; delay: number }) {
  const said = `New rank: ${info.rank}. Level ${info.level}.`;
  const [live, setLive] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setLive(said), 100);
    return () => window.clearTimeout(t);
  }, [said]);
  return (
    <div className="rank-up" style={{ '--rk-delay': `${delay}ms` } as CSSProperties}>
      <div className="rank-up-art" aria-hidden="true">
        <RankIcon rank={info.rank} size={120} />
        <svg className="rank-up-sparks" viewBox="0 0 168 152" focusable="false">
          <path className="rk-spark" d="M22 34Q22 44 32 44Q22 44 22 54Q22 44 12 44Q22 44 22 34Z" />
          <path className="rk-spark" d="M148 22Q148 30 156 30Q148 30 148 38Q148 30 140 30Q148 30 148 22Z" />
          <path className="rk-spark" d="M150 100Q150 107 157 107Q150 107 150 114Q150 107 143 107Q150 107 150 100Z" />
        </svg>
      </div>
      <p className="rank-up-name" aria-hidden="true">
        {info.rank}
      </p>
      <p className="t-secondary rank-up-level" aria-hidden="true">
        Level {info.level}
      </p>
      <p className="sr-only" aria-live="polite">
        {live}
      </p>
      <p className="t-secondary rank-up-line">{RANK_FLAVOUR[info.rank]}</p>
    </div>
  );
}

/** The goal as Done shows it: today's goal XP, the goal, and whether this session crossed it. */
interface GoalLine {
  xp: number;
  goal: number;
  crossed: boolean;
}

const signed = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n).toLocaleString()}`;

/**
 * Plan §3(d, e): the ledger. Each row is that part's change since the session began, non-zero rows
 * only; the total is their sum, so it is D73's change. Then, if the rank changed, the rank-up (D79,
 * D80: the final rank only, no tap); otherwise the one level-up line, if the level went up.
 */
function XpLedger({ start, end, goal }: { start: XpParts; end: XpParts; goal: GoalLine | null }) {
  const rows = [
    { label: 'Cards reviewed', n: end.review - start.review },
    { label: 'Cards written', n: end.writing - start.writing },
    { label: 'Bonus: every waiting card reviewed', n: end.bonus - start.bonus },
  ].filter((r) => r.n !== 0);
  const total = rows.reduce((sum, r) => sum + r.n, 0);
  const final = `${signed(total)}${NBSP}XP`;
  const shown = useCountUp(total);
  const before = levelOf(start.total);
  const after = levelOf(end.total);
  const up = after.level > before.level;
  const rankUp = rankIndex(after.rank) > rankIndex(before.rank);

  if (rows.length === 0) return <p className="done-zero">No new XP: these cards already counted today.</p>;
  return (
    <div className="done-xp">
      <p className="xp-total">
        <span aria-hidden="true" style={{ minWidth: `${final.length}ch` }}>
          {signed(shown)}
          {NBSP}XP
        </span>
        <span className="sr-only">{final}</span>
      </p>
      <dl className="totals-list xp-rows">
        {rows.map((r, i) => (
          <div key={r.label} style={{ animationDelay: `${600 + i * 80}ms` }}>
            <dt>{r.label}</dt>
            <dd>{signed(r.n)}</dd>
          </div>
        ))}
      </dl>
      {goal && (
        // D114: under a rank-up the goal is one compact ledger line, no meter and no Nigi, so the badge,
        // its name and Back to home still fit a 390×844 phone.
        <p className="done-goal-line" style={{ animationDelay: `${600 + rows.length * 80}ms` }}>
          {goal.crossed ? (
            <span>{GOAL_DONE_LINE}</span>
          ) : (
            <>
              <span>Daily goal</span>
              <span className="done-goal-num">{doneGoalText(goal.xp, goal.goal)}</span>
            </>
          )}
        </p>
      )}
      {rankUp ? (
        <RankUp info={after} delay={COUNT_UP_END} />
      ) : (
        up && (
          <p className="level-up" style={{ animationDelay: `${600 + rows.length * 80}ms` }}>
            <RankIcon rank={after.rank} size={56} />
            <span>Up to level {after.level}.</span>
          </p>
        )
      )}
    </div>
  );
}

/**
 * Done (mockups/review-done.html; round 1 plan §3): "Done", one real number (D45), the streak with this
 * week's strip, then the XP this session earned. The XP and the streak come from one read after the
 * session, compared with the read when it began. "Back to home" works at any moment.
 * R-A (plan §6): the buttons are a sticky zone at the bottom: "Undo last rating" (outlined) while the last
 * rating can be undone, then Back to home at the very bottom, in its usual spot. A refused or failed
 * undo's line sits in the zone.
 * `arrival` (CR-19A F1): when this Done appeared. Each new arrival (an undo whose card can't be shown lands
 * here again) reads the XP, the streak and the goal again; until a read for this arrival is back, the
 * earlier one isn't shown, so no number from before the undo flashes.
 */
function Done({
  arrival,
  count,
  milestone,
  startXp,
  startGoal,
  hadToday,
  rows,
  next,
  undoable,
  undoBusy,
  onUndo,
  notice,
  homeRef,
  undoRef,
}: {
  arrival: number;
  count: number;
  milestone: Milestone | null;
  startXp: XpParts | null;
  startGoal: GoalDay | null;
  hadToday: boolean;
  rows: readonly SessionDeckRow[];
  next: string | null;
  undoable: boolean;
  undoBusy: boolean;
  onUndo: () => void;
  notice: Notice | null;
  homeRef: Ref<HTMLAnchorElement>;
  undoRef: Ref<HTMLButtonElement>;
}) {
  const { db } = useApp();
  const heading = useRef<HTMLHeadingElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  // Each read remembers the arrival it was made for; an older arrival's read counts as not back yet.
  const [xpRead, setXpRead] = useState<{ arrival: number; xp: XpParts; reviews: XpReview[]; now: Date } | null>(null);
  // CR m3: Nigi's line waits until the goal read has settled (either way: goal null if it failed), so the line never swaps.
  const [goalRead, setGoalRead] = useState<{ arrival: number; goal: GoalDay | null } | null>(null);
  const after = xpRead?.arrival === arrival ? xpRead : null;
  const goalSettled = goalRead?.arrival === arrival;
  const goalNow = goalSettled ? goalRead.goal : null;
  // The day's first Done gets Nigi's sparkle burst; read once, then this day is marked.
  const [firstDoneToday] = useState(() => readDoneDay() !== localDayKey(new Date()));
  // Done takes focus as it appears, unless Review already put it on one of Done's buttons: Back to home
  // after an undo that landed here again (plan §6), or Undo after one that failed.
  useEffect(() => {
    if (!mainRef.current?.contains(document.activeElement)) heading.current?.focus({ preventScroll: true });
  }, [arrival]);
  useEffect(() => {
    if (count > 0) markDoneDay(localDayKey(new Date()));
  }, [count]);
  useEffect(() => {
    let alive = true;
    loadXp(db).then(
      (r) => {
        if (alive) setXpRead({ ...r, arrival, now: new Date() });
      },
      () => {}, // no streak or XP lines then; Done and Back to home still work
    );
    loadGoalDay(db, new Date()).then(
      (g) => {
        if (alive) setGoalRead({ arrival, goal: g });
      },
      () => {
        if (alive) setGoalRead({ arrival, goal: null }); // no goal row then
      },
    );
    return () => {
      alive = false;
    };
  }, [db, arrival]);
  const perDay = after ? cardsPerDay(after.reviews) : null;
  const streak = after && perDay ? streakOf(perDay, after.now).current : 0;
  const goal = goalNow?.goal ?? null;
  const crossed = goalNow !== null && goalCrossed(startGoal, goalNow, count);
  const goalLine: GoalLine | null = goalNow && goal !== null ? { xp: goalNow.xp, goal, crossed } : null;
  // Nigi waits for the XP and goal reads, so it knows whether a rank-up is on screen and which line to
  // say; never with nothing reviewed, and not drawn at all under a rank-up (D114: the badge has the stage).
  const rankUp = count > 0 && after !== null && startXp !== null && rankIndex(levelOf(after.xp.total).rank) > rankIndex(levelOf(startXp.total).rank);
  const layout = doneLayout({ count, xpRead: after !== null, goalSettled, rankUp, hasGoal: goalLine !== null });
  const nigi = layout.nigi ? nigiDone({ count, crossed, rankUp, firstDoneToday }) : null;
  return (
    <div className="session-wrap">
      <div className="session">
        <main className="done" ref={mainRef}>
          {nigi && (
            <div className="nigi-moment is-done">
              <div className={`nigi-moment-art is-${nigi.move}`}>
                <NigiPose pose="cheer-plain" crop />
                {nigi.sparkles && (
                  <span className="nigi-moment-sparks" aria-hidden="true">
                    <Sparkle colour="y" className="ob-sp s1" />
                    <Sparkle colour="p" className="ob-sp s2" />
                    <Sparkle colour="y" className="ob-sp s3" />
                  </span>
                )}
              </div>
              <p className="ob-bubble is-flat">
                <span className="sr-only">Nigi says: </span>
                {nigi.line}
              </p>
            </div>
          )}
          <h1 className="t-hero" tabIndex={-1} ref={heading}>
            <span className="mark" style={{ '--hl': 'var(--hl-done)', '--hl-alpha': 1 } as CSSProperties}>
              Done
            </span>
          </h1>
          {milestone ? (
            // The milestone replaces the count: one line, no tap needed, the deck name in its own
            // highlighter, swiped after Done's (none under reduced motion). The name and its full stop
            // move to the next line as one piece.
            <p className="done-count">
              You've studied all {cardsText(milestone.total)} in{' '}
              <span className="keep">
                <span className="mark" style={{ ...deckStyle(milestone.deck.colour), animationDelay: '600ms' }}>
                  {milestone.deck.name}
                </span>
                .
              </span>
            </p>
          ) : (
            count > 0 && <p className="done-count">{cardsText(count)} reviewed.</p>
          )}
          {after && perDay && streak > 0 && (
            <div className="done-streak">
              <p className="done-streak-line">{plural(streak, 'day')} in a row.</p>
              <DayStrip perDay={perDay} now={after.now} fillToday={!hadToday} />
              <p className="sr-only">{stripText(perDay, after.now)}</p>
            </div>
          )}
          {after && startXp && count > 0 && <XpLedger start={startXp} end={after.xp} goal={layout.goal === 'line' ? goalLine : null} />}
          {goalLine && layout.goal === 'row' && (
            <div className="done-goal">
              <p className="done-goal-row">
                <span>Daily goal</span>
                <span className="done-goal-num">{doneGoalText(goalLine.xp, goalLine.goal)}</span>
              </p>
              <span className="done-goal-meter" aria-hidden="true">
                <span style={{ transform: `scaleX(${Math.min(1, goalLine.xp / goalLine.goal)})` }} />
              </span>
              {crossed && (
                <p className="done-goal-done">
                  <span className="mark" style={{ '--hl': 'var(--hl-done)', '--hl-alpha': 1, animationDelay: '600ms' } as CSSProperties}>
                    {GOAL_DONE_LINE}
                  </span>
                </p>
              )}
            </div>
          )}
          {/* Pass 2 R3: which decks this session covered, and when the next cards come back. No motion. */}
          {rows.length > 0 && (
            <section className="done-session" aria-labelledby="session-title">
              <h2 id="session-title">This session</h2>
              <dl className="totals-list session-rows">
                {rows.map(({ deck, count: n }) => (
                  <div key={deck.id} style={deckStyle(deck.colour)}>
                    <dt>
                      <span className="side-square" aria-hidden="true" />
                      <span className="session-deck">{deck.name}</span>
                    </dt>
                    <dd>{cardsText(n)}</dd>
                  </div>
                ))}
              </dl>
              {next && <p className="done-next">{next}</p>}
            </section>
          )}
          <div className={undoable ? 'actions done-zone has-undo' : 'actions done-zone'}>
            <p className={notice?.kind === 'error' ? 'status is-error' : notice ? 'status is-note' : 'status'} role="status" aria-live="polite">
              {notice?.text}
            </p>
            {undoable && (
              <button className="btn btn-secondary" type="button" ref={undoRef} disabled={undoBusy} onClick={onUndo}>
                Undo last rating
              </button>
            )}
            <Link className="btn btn-primary" to="/" ref={homeRef}>
              Back to home
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}
