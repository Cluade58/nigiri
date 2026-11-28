// Paste a list (R-B §5, D137, D138; mockups/r-b-plan.md §5). Step 1: paste a list of terms and
// definitions into one box and check it. Step 2: one row per line, each with its Front and Back to fix,
// an Add box that starts unticked (every card is approved one by one: no "add all"), tags for what the
// check found, and the split buttons for a line with several dashes or tabs. Add N cards saves the ticked
// rows through saveCards in list order, with ids made when the list was checked, so a double tap or a
// retry can't add a row twice. Pasted cards are marked origin 'paste' (no writing XP, D137); nothing on
// this screen mentions XP. The rows survive a reload ('nigiri:paste'). Routes: /deck/:deckId/paste, and
// /paste with the deck chips (a chip picked on Add card comes along as ?deck=).
// D139: one paste draft at a time (every paste route opens the waiting list, with its own deck, and says
// so); the rows are inert while a save runs; restored rows that are already cards are dropped.
// R-C1 (D142): one Both directions box for the whole list, in step 2's sticky zone above the button; "Add 6
// cards" counts cards (3 rows ticked with the box on). The paste draft keeps the box. Each row is one note
// (origin 'paste'), with the row's id.
// CR-19F F1: Start over picks the deck this visit asked for only while the waiting list's deck is still the
// one shown; a chip picked here by hand stays picked.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../app/context';
import { useNow } from '../app/hooks';
import { BothBox } from '../components/BothBox';
import { BoxCheck, CheckChip, CheckSmall } from '../components/Icons';
import { deckStyle } from '../components/deckStyle';
import { OUT_OF_SPACE, cards, notSaved, plural } from '../lib/copy';
import { isQuotaError } from '../lib/errors';
import { useKeyboardOffset } from '../lib/keyboardOffset';
import { clearPasteDraft, flushPasteDraft, queuePasteDraft, readPasteDraft } from '../lib/pasteDraft';
import {
  MAX_LINES,
  PROBLEM_TAG,
  chooseSplit,
  needsFix,
  parseList,
  problemShows,
  showsSplits,
  summaryLine,
  tallyRows,
  twiceInList,
  uncheckedLine,
  type PasteRow,
} from '../lib/pasteList';
import { startOverPick } from '../lib/pasteList';
import { findDuplicate, indexFronts } from '../lib/quality';
import { isRetry, saveCards } from '../lib/saves';
import { orderDecks } from '../lib/today';
import { ConfirmSheet } from './ConfirmSheet';
import { useTitle } from './useTitle';

const HELPER = 'One card per line, up to 100. Put a tab, or a dash with a space on each side, between the front and the back.';
const PLACEHOLDER = 'mitosis - cell division into two identical cells\nosmosis - water moving through a membrane';
const EMPTY = 'Not checked: the list is empty.';

type Status = { kind: 'none' } | { kind: 'added'; n: number; deckName: string; tick: number } | { kind: 'error'; text: string };
type FocusTarget = 'summary' | 'heading' | 'box' | 'more' | 'chip' | 'opener' | { row: string };

const fieldSizing = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('field-sizing', 'content');

/** Where field-sizing isn't offered, a row's text boxes grow to fit by hand. */
function grow(el: HTMLTextAreaElement | null) {
  if (!el || fieldSizing) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
}

interface RowProps {
  row: PasteRow;
  n: number;
  /** The deck that already has this question, or null. */
  dupName: string | null;
  twice: boolean;
  onEdit: (id: string, side: 'front' | 'back', value: string) => void;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onSplit: (id: string, which: 'first' | 'last') => void;
}

/** One row. Memoised: typing in one row redraws only that row. */
const PasteRowItem = memo(function PasteRowItem({ row, n, dupName, twice, onEdit, onToggle, onRemove, onSplit }: RowProps) {
  const frontRef = useRef<HTMLTextAreaElement>(null);
  const backRef = useRef<HTMLTextAreaElement>(null);
  const splitRef = useRef<HTMLButtonElement>(null);
  const fix = needsFix(row);
  const splits = showsSplits(row);
  const tags = [
    problemShows(row) && row.problem ? PROBLEM_TAG[row.problem] : null,
    dupName ? `Already in ${dupName}` : null,
    twice ? 'Twice in this list' : null,
  ].filter((t): t is string => t !== null);
  const tagsId = `${row.id}-tags`;
  const what = row.problem === 'several-tabs' ? 'tab' : 'dash';
  const no = <span className="sr-only">, row {n}</span>;

  useLayoutEffect(() => {
    grow(frontRef.current);
    grow(backRef.current);
  }, [row.front, row.back]);

  function onBoxClick(e: MouseEvent<HTMLInputElement>) {
    if (!fix) return;
    // "Fix to add": nothing ticks; the cursor goes where the fix is.
    e.preventDefault();
    if (splits) splitRef.current?.focus();
    else (!row.front.trim() ? frontRef : backRef).current?.focus();
  }

  return (
    <li className="paste-row">
      <div className="row-top">
        <label className={fix ? 'add-box is-fix' : 'add-box'}>
          <input
            type="checkbox"
            id={`${row.id}-add`}
            checked={row.ticked}
            aria-disabled={fix || undefined}
            aria-describedby={tags.length > 0 ? tagsId : undefined}
            onClick={onBoxClick}
            onChange={() => onToggle(row.id)}
          />
          <span className="box" aria-hidden="true">
            <BoxCheck />
          </span>
          <span className="add-word">
            {fix ? 'Fix to add' : 'Add'}
            {no}
          </span>
        </label>
        <button className="btn-text row-remove" type="button" onClick={() => onRemove(row.id)}>
          Remove{no}
        </button>
      </div>
      <div className="row-fields">
        <label htmlFor={`${row.id}-f`}>Front{no}</label>
        <textarea
          ref={frontRef}
          id={`${row.id}-f`}
          className="input row-front"
          rows={1}
          value={row.front}
          onChange={(e) => onEdit(row.id, 'front', e.target.value)}
        />
        <label htmlFor={`${row.id}-b`}>Back{no}</label>
        <textarea
          ref={backRef}
          id={`${row.id}-b`}
          className="input row-back"
          rows={1}
          value={row.back}
          onChange={(e) => onEdit(row.id, 'back', e.target.value)}
        />
      </div>
      {tags.length > 0 && (
        <p className="tags row-tags" id={tagsId}>
          {tags.map((t) => (
            <span className="tag" key={t}>
              {t}
            </span>
          ))}
        </p>
      )}
      {splits && (
        <div className="split-btns">
          {(['first', 'last'] as const).map((w, i) => (
            <button
              key={w}
              ref={i === 0 ? splitRef : undefined}
              className="btn btn-secondary btn-compact split-btn"
              type="button"
              aria-pressed={row.split === w}
              onClick={() => onSplit(row.id, w)}
            >
              {row.split === w && <CheckSmall />}
              Split at {w} {what}
              {no}
            </button>
          ))}
        </div>
      )}
    </li>
  );
});

const rowsWord = (n: number) => plural(n, 'row');

/** D139(3): what the screen says when it opens on a list that was waiting. */
function waitingLine(own: string | undefined, asked: string | undefined): string {
  return `Your list${own ? ` for ${own}` : ''} is still here.${asked ? ` Finish it before you paste one for ${asked}.` : ''}`;
}

export function PasteList({ deckId: fixedDeckId }: { deckId?: string }) {
  useTitle('Paste a list');
  const { db, scheduler } = useApp();
  const now = useNow();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const lists = useLiveQuery(async () => ({ decks: await db.decks.toArray(), tests: await db.tests.toArray(), notes: await db.notes.toArray() }), [db]);
  const fromToday = fixedDeckId === undefined;
  /** The deck this visit asked for: the route's, or the chip picked on Add card (?deck=). */
  const asked = fixedDeckId ?? params.get('deck') ?? '';
  /** Sent here from a deck's paste route because a list was waiting (D139(3)): Close goes back to that deck. */
  const backDeck = fromToday && params.get('back') === 'deck' ? asked : '';

  // D139(3): one paste draft at a time. The waiting list opens on every paste route with its own deck (a
  // deck's route with a list for another deck, or for none, comes here through /paste: App.tsx's PasteRoute).
  const [initial] = useState(() => {
    const d = readPasteDraft();
    if (!d) return null;
    return fixedDeckId === undefined || d.deckId === fixedDeckId ? d : null;
  });
  const [picked, setPicked] = useState(() => (fixedDeckId ? '' : (initial?.deckId ?? asked)));
  const hasDeck = (id: string) => !!id && !!lists?.decks.some((d) => d.id === id);
  // A list whose deck is gone (deleted) takes the deck asked for, if there is one.
  const deckId = fixedDeckId ?? (!lists ? picked : hasDeck(picked) ? picked : hasDeck(asked) ? asked : '');
  const [step, setStep] = useState<'text' | 'rows'>(() => initial?.step ?? 'text');
  const [text, setText] = useState(() => (initial?.step === 'text' ? initial.text : ''));
  const [rows, setRows] = useState<PasteRow[]>(() => (initial?.step === 'rows' ? initial.rows : []));
  /** R-C1 (D142): Both directions for every ticked row; kept with the rows' draft. */
  const [both, setBoth] = useState(() => (initial?.step === 'rows' ? (initial.both ?? false) : false));
  /** The Paste more box's text while it's open, else null. */
  const [more, setMore] = useState<string | null>(() => (initial?.step === 'rows' ? initial.more : null));
  /** Lines left over from a check past 100: real overflow only, kept with the draft (never what was typed). */
  const [restNote, setRestNote] = useState(() => (initial?.step === 'rows' && initial.more !== null ? (initial.rest ?? 0) : 0));
  const [status, setStatus] = useState<Status>({ kind: 'none' });
  const [boxError, setBoxError] = useState(false);
  const [deckError, setDeckError] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Set in the same tick as the tap, so a double tap on Add N cards saves once (CR-1 M4). */
  const savingRef = useRef(false);
  const ticks = useRef(0);
  const [confirm, setConfirm] = useState<'start-over' | 'close' | null>(null);
  /** The draft is written only once something changes here, so opening the screen never clears another deck's draft. */
  const touched = useRef(false);
  const rowsRef = useRef(rows);
  const moreText = useRef(more);
  useLayoutEffect(() => {
    rowsRef.current = rows;
    moreText.current = more;
  }, [rows, more]);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const moreRef = useRef<HTMLTextAreaElement>(null);
  const summaryRef = useRef<HTMLHeadingElement>(null);
  const firstChipRef = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  useKeyboardOffset(zoneRef);

  const decks = useMemo(() => (lists ? orderDecks(lists.decks, new Map(lists.tests.map((t) => [t.deckId, t])), now) : []), [lists, now]);
  const deck = decks.find((d) => d.id === deckId);
  const deckById = useMemo(() => new Map((lists?.decks ?? []).map((d) => [d.id, d])), [lists]);
  const noteById = useMemo(() => new Map((lists?.notes ?? []).map((n) => [n.id, n])), [lists]);
  const fronts = useMemo(() => indexFronts(lists?.notes ?? []), [lists]);
  const twice = useMemo(() => twiceInList(rows), [rows]);
  const dupNames = useMemo(() => {
    const out = new Map<string, string | null>();
    for (const r of rows) {
      // A row's own id is left out only when its stored card is exactly this row (a save that committed);
      // with other text the row would be saved as a new card (D139), so that card is "another" card.
      const own = isRetry(noteById.get(r.id), { deckId, front: r.front, back: r.back, both }) ? r.id : undefined;
      const c = findDuplicate(r.front, fronts, { deckId: deckId || null, ignoreId: own });
      out.set(r.id, c ? (deckById.get(c.deckId)?.name ?? null) : null);
    }
    return out;
  }, [rows, fronts, deckById, deckId, noteById, both]);
  const tally = tallyRows(rows, (r) => dupNames.get(r.id) != null || twice.has(r.id));
  const ticked = rows.filter((r) => r.ticked && !needsFix(r)).length;
  /** D142: the cards the ticked rows make (two each with Both directions). */
  const tickedCards = ticked * (both ? 2 : 1);

  // The draft: the text on step 1, the rows on step 2; nothing left clears it. Written 300 ms after the last
  // change, and at once when the page is hidden or this screen is left (or before anything reads it).
  useEffect(() => {
    if (!touched.current) return;
    const d = deckId || null;
    if (step === 'text') queuePasteDraft(text.trim() ? { v: 1, deckId: d, step: 'text', text } : null);
    else if (rows.length > 0) {
      queuePasteDraft({ v: 1, deckId: d, step: 'rows', rows, more, ...(more !== null && restNote > 0 ? { rest: restNote } : {}), ...(both ? { both } : {}) });
    } else queuePasteDraft(null);
  }, [deckId, step, text, rows, more, restNote, both]);
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flushPasteDraft();
    };
    window.addEventListener('pagehide', flushPasteDraft);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flushPasteDraft);
      document.removeEventListener('visibilitychange', onHidden);
      flushPasteDraft();
    };
  }, []);

  // Focus that waits for the next render (and for a confirm to close, so `inert` can't swallow it).
  const pendingFocus = useRef<FocusTarget | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const focusNext = (t: FocusTarget) => {
    pendingFocus.current = t;
    setFocusTick((n) => n + 1);
  };

  // D139(2): rows of a restored list whose ids are already cards were saved before the app closed, so they
  // go; none left is step 1 (with any lines that were waiting in Paste more). The rows show once that's read.
  const [restoring, setRestoring] = useState(() => initial?.step === 'rows');
  useEffect(() => {
    if (!restoring) return;
    let alive = true;
    const restored = rowsRef.current;
    db.notes
      .bulkGet(restored.map((r) => r.id))
      .then(
        (found) => {
          if (!alive) return;
          const stored = new Set(found.flatMap((c) => (c ? [c.id] : [])));
          if (stored.size === 0) return;
          touched.current = true;
          setRows((list) => list.filter((r) => !stored.has(r.id)));
          if (restored.every((r) => stored.has(r.id))) {
            setStep('text');
            setText(moreText.current ?? '');
            setMore(null);
            setRestNote(0);
          }
        },
        () => {}, // unread: the rows stay as they were
      )
      .finally(() => {
        if (alive) setRestoring(false);
      });
    return () => {
      alive = false;
    };
  }, [db, restoring]);

  // D139(3): a list that was waiting says so, once the decks are read (so the polite line is read out), until
  // a chip is picked here or the list is finished.
  const [waitingOff, setWaitingOff] = useState(false);
  const listLeft = step === 'rows' ? rows.length > 0 : text.trim() !== '';
  const waiting =
    initial && lists && !restoring && !waitingOff && listLeft
      ? waitingLine(deckById.get(deckId)?.name, asked && asked !== deckId ? deckById.get(asked)?.name : undefined)
      : '';

  // Focus on arrival, once the decks are read and restored rows checked: the summary on rows, else the box,
  // or the first chip when no deck is picked.
  const arrived = useRef(false);
  useLayoutEffect(() => {
    if (arrived.current || !lists || restoring) return;
    arrived.current = true;
    if (step === 'rows') summaryRef.current?.focus({ preventScroll: true });
    else if (fromToday && !deckId) firstChipRef.current?.focus({ preventScroll: true });
    else boxRef.current?.focus({ preventScroll: true });
  });

  useEffect(() => {
    const t = pendingFocus.current;
    if (t === null || confirm !== null) return;
    pendingFocus.current = null;
    if (t === 'summary') {
      window.scrollTo({ top: 0 });
      summaryRef.current?.focus({ preventScroll: true });
    } else if (t === 'heading') {
      window.scrollTo({ top: 0 });
      headingRef.current?.focus({ preventScroll: true });
    } else if (t === 'box') boxRef.current?.focus();
    else if (t === 'more') moreRef.current?.focus();
    else if (t === 'chip') firstChipRef.current?.focus();
    else if (t === 'opener') opener.current?.focus();
    else document.getElementById(`${t.row}-add`)?.focus();
  }, [focusTick, confirm]);

  const onEdit = useCallback((id: string, side: 'front' | 'back', value: string) => {
    touched.current = true;
    setRows((list) =>
      list.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, [side]: value, typed: true };
        // A row that needs a fix again can't stay ticked.
        return needsFix(next) ? { ...next, ticked: false } : next;
      }),
    );
  }, []);
  const onToggle = useCallback((id: string) => {
    touched.current = true;
    setRows((list) => list.map((r) => (r.id === id && !needsFix(r) ? { ...r, ticked: !r.ticked } : r)));
  }, []);
  const onSplit = useCallback((id: string, which: 'first' | 'last') => {
    touched.current = true;
    setRows((list) => list.map((r) => (r.id === id ? chooseSplit(r, which) : r)));
  }, []);
  const onRemove = useCallback((id: string) => {
    touched.current = true;
    const list = rowsRef.current;
    const i = list.findIndex((r) => r.id === id);
    const left = list.filter((r) => r.id !== id);
    setRows((cur) => cur.filter((r) => r.id !== id));
    if (left.length === 0) {
      setStep('text');
      setMore(null);
      setRestNote(0);
      setWaitingOff(true);
      pendingFocus.current = 'box';
    } else {
      // Focus moves to the row that took its place, or the one before when it was the last.
      pendingFocus.current = { row: left[Math.min(i, left.length - 1)].id };
    }
    setFocusTick((n) => n + 1);
  }, []);

  if (lists && fixedDeckId && !lists.decks.some((d) => d.id === fixedDeckId)) return <Navigate to="/" replace />;

  const addUrl = fixedDeckId ? `/deck/${fixedDeckId}/add` : hasDeck(backDeck) ? `/deck/${backDeck}/add` : deckId ? `/add?deck=${deckId}` : '/add';

  function pickDeck(id: string) {
    touched.current = true;
    setPicked(id);
    setDeckError(false);
    // The list now belongs to the deck picked here, so the line about the waiting list is done.
    setWaitingOff(true);
  }

  function check() {
    if (!text.trim()) {
      setBoxError(true);
      setStatus({ kind: 'error', text: EMPTY });
      boxRef.current?.focus();
      return;
    }
    const res = parseList(text);
    touched.current = true;
    setRows(res.rows);
    setStep('rows');
    setText('');
    setMore(res.restCount > 0 ? res.rest : null);
    setRestNote(res.restCount);
    setBoxError(false);
    setStatus({ kind: 'none' });
    focusNext('summary');
  }

  function openMore() {
    touched.current = true;
    setMore('');
    setRestNote(0);
    focusNext('more');
  }

  function checkMore() {
    const t = more ?? '';
    if (!t.trim()) {
      setBoxError(true);
      setStatus({ kind: 'error', text: EMPTY });
      moreRef.current?.focus();
      return;
    }
    // Up to 100 rows on the screen at a time; the rest stay in the box. Rows already here aren't read again.
    const res = parseList(t, { limit: MAX_LINES - rows.length });
    touched.current = true;
    setRows((list) => [...list, ...res.rows]);
    setMore(res.restCount > 0 ? res.rest : null);
    setRestNote(res.restCount);
    setBoxError(false);
    setStatus({ kind: 'none' });
    focusNext(res.rows.length > 0 ? { row: res.rows[0].id } : 'more');
  }

  async function add() {
    if (savingRef.current) return;
    if (!deck) {
      setDeckError(true);
      firstChipRef.current?.focus();
      return;
    }
    const picks = rows.filter((r) => r.ticked && !needsFix(r));
    if (picks.length === 0) return;
    const label = `Add ${cards(picks.length * (both ? 2 : 1))}`;
    savingRef.current = true;
    // D139(2): the rows, Paste more and Start over are inert until this settles, so nothing typed is lost.
    setSaving(true);
    setStatus({ kind: 'none' });
    try {
      const res = await saveCards(
        db,
        scheduler,
        picks.map((r) => ({ id: r.id, deckId: deck.id, front: r.front, back: r.back, both })),
        new Date(),
        { origin: 'paste' },
      );
      const saved = new Set(res.results.map((x) => x.draftId));
      const left = rowsRef.current.filter((r) => !saved.has(r.id));
      touched.current = true;
      ticks.current += 1;
      setRows((list) => list.filter((r) => !saved.has(r.id)));
      setStatus({ kind: 'added', n: res.results.reduce((sum, x) => sum + x.cards.length, 0), deckName: deck.name, tick: ticks.current });
      if (left.length === 0) {
        // All added: back to step 1 with the same line; any lines still waiting go into the box.
        setStep('text');
        setText(moreText.current ?? '');
        setMore(null);
        setRestNote(0);
        setWaitingOff(true);
        focusNext('heading');
      } else focusNext('summary');
    } catch (err) {
      // Rows and ticks stay; the line says what to tap. Ids made at the check mean a retry can't duplicate.
      setStatus({ kind: 'error', text: isQuotaError(err) ? OUT_OF_SPACE : notSaved(label) });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function close(e: MouseEvent<HTMLButtonElement>) {
    if (step === 'rows' && rows.length > 0) {
      opener.current = e.currentTarget;
      setConfirm('close');
      return;
    }
    flushPasteDraft();
    navigate(addUrl, { replace: true });
  }

  function confirmed() {
    if (confirm === 'close') {
      clearPasteDraft();
      navigate(addUrl, { replace: true });
      return;
    }
    touched.current = true;
    setRows([]);
    setStep('text');
    setText('');
    setMore(null);
    setRestNote(0);
    setStatus({ kind: 'none' });
    // CR-19E 1: the waiting list is gone, so the deck this visit asked for (?deck=, from a deck's paste route
    // or Add card's chip) is picked, when it's still there. CR-19F F1: only while the waiting list's deck is
    // still the one shown: a chip picked here by hand (which ends the waiting line) stays picked.
    const pick = startOverPick({ fromToday, waitingOff, asked, hasAsked: hasDeck(asked) });
    if (pick !== null) setPicked(pick);
    setWaitingOff(true);
    clearPasteDraft();
    setConfirm(null);
    focusNext('box');
  }

  function cancelConfirm() {
    setConfirm(null);
    focusNext('opener');
  }

  return (
    <>
      <div className="screen page-flow is-form paste-screen" style={deckStyle(deck?.colour)}>
        <header className="form-bar">
          <button className="btn-text" type="button" onClick={close}>
            Close
          </button>
          <h1 ref={headingRef} tabIndex={-1}>
            Paste a list
          </h1>
          <span />
        </header>

        <div className="compose grow paste-body">
          {fromToday ? (
            <fieldset className={deckError ? 'field chips-field is-invalid' : 'field chips-field'} aria-describedby={deckError ? 'paste-deck-error' : undefined}>
              <legend>Deck</legend>
              <div className="chips">
                {decks.map((d, i) => (
                  <label key={d.id} className="chip" style={deckStyle(d.colour)}>
                    <input
                      ref={i === 0 ? firstChipRef : undefined}
                      type="radio"
                      name="paste-deck"
                      value={d.id}
                      checked={deckId === d.id}
                      aria-describedby={deckError ? 'paste-deck-error' : undefined}
                      onChange={() => pickDeck(d.id)}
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
                <p className="field-error" id="paste-deck-error">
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
          {/* D139(3): polite, ink, never red (nothing went wrong). Empty until the decks are read, so it's read out. */}
          <p className="waiting-note" role="status">
            {waiting}
          </p>

          {step === 'text' ? (
            <div className="field paste-field">
              <label htmlFor="paste-box">Your list</label>
              <p className="helper" id="paste-help">
                {HELPER}
              </p>
              <textarea
                ref={boxRef}
                id="paste-box"
                className="input paste-box"
                value={text}
                placeholder={PLACEHOLDER}
                aria-describedby="paste-help"
                aria-invalid={boxError || undefined}
                onChange={(e) => {
                  touched.current = true;
                  setText(e.target.value);
                  if (boxError) {
                    setBoxError(false);
                    setStatus({ kind: 'none' });
                  }
                }}
              />
            </div>
          ) : restoring ? null : (
            <section className="paste-check" aria-labelledby="paste-summary">
              <h2 className="paste-summary" id="paste-summary" ref={summaryRef} tabIndex={-1}>
                {summaryLine(tally)}
              </h2>
              <ol className={deck ? 'paste-rows' : 'paste-rows no-deck'} aria-label="Cards from your list" inert={saving || undefined}>
                {rows.map((r, i) => (
                  <PasteRowItem
                    key={r.id}
                    row={r}
                    n={i + 1}
                    dupName={dupNames.get(r.id) ?? null}
                    twice={twice.has(r.id)}
                    onEdit={onEdit}
                    onToggle={onToggle}
                    onRemove={onRemove}
                    onSplit={onSplit}
                  />
                ))}
              </ol>
              <div className="paste-more" inert={saving || undefined}>
                {more === null ? (
                  <button className="btn btn-secondary btn-compact" type="button" onClick={openMore}>
                    Paste more
                  </button>
                ) : (
                  <div className="field paste-field">
                    {restNote > 0 && <p className="rest-note">{uncheckedLine(restNote)}</p>}
                    <label htmlFor="paste-more-box">Your list</label>
                    <p className="helper" id="paste-more-help">
                      {HELPER}
                    </p>
                    <textarea
                      ref={moreRef}
                      id="paste-more-box"
                      className="input paste-box is-more"
                      value={more}
                      placeholder={PLACEHOLDER}
                      aria-describedby="paste-more-help"
                      aria-invalid={boxError || undefined}
                      onChange={(e) => {
                        touched.current = true;
                        setMore(e.target.value);
                        if (boxError) {
                          setBoxError(false);
                          setStatus({ kind: 'none' });
                        }
                      }}
                    />
                    <button className="btn btn-secondary check-more" type="button" onClick={checkMore}>
                      Check the list
                    </button>
                  </div>
                )}
              </div>
              <div className="paste-end" inert={saving || undefined}>
                <button
                  className="btn-text"
                  type="button"
                  onClick={(e) => {
                    opener.current = e.currentTarget;
                    setConfirm('start-over');
                  }}
                >
                  Start over
                </button>
              </div>
            </section>
          )}
        </div>

        <div className="action-zone paste-zone" ref={zoneRef}>
          <p className={status.kind === 'error' ? 'status is-error' : 'status'} role="status">
            {status.kind === 'added' && (
              <>
                Added{' '}
                <span className="mark" key={status.tick}>
                  {cards(status.n)}
                </span>{' '}
                to <span className="deck-name">{status.deckName}</span>.
              </>
            )}
            {status.kind === 'error' && status.text}
          </p>
          {/* One line at a time: the hint waits while "Added 3 cards to Biology." shows, and while restored rows are checked. */}
          {step === 'rows' && !restoring && ticked === 0 && status.kind !== 'added' && <p className="helper zone-hint">Tick Add on the cards you want.</p>}
          {step === 'text' ? (
            <button className="btn btn-primary" type="button" onClick={check}>
              Check the list
            </button>
          ) : (
            <div className="zone-row">
              <BothBox id="paste-both" checked={both} onChange={(on) => {
                touched.current = true;
                setBoth(on);
              }} noDeck={!deck} helper="sr" disabled={saving} />
              <button className="btn btn-primary" type="button" onClick={() => void add()} disabled={saving || restoring || ticked === 0}>
                {ticked === 0 ? 'Add cards' : `Add ${cards(tickedCards)}`}
              </button>
            </div>
          )}
        </div>
      </div>
      {confirm === 'start-over' && (
        <ConfirmSheet
          className="paste-confirm"
          title="Start over?"
          body={`The ${rowsWord(rows.length)} here will be cleared.${deck ? ` Cards you added stay in ${deck.name}.` : ''}`}
          action="Start over"
          onConfirm={confirmed}
          onCancel={cancelConfirm}
        />
      )}
      {confirm === 'close' && (
        <ConfirmSheet
          className="paste-confirm"
          title="Close this list?"
          body={rows.length === 1 ? "1 row isn't added yet. Closing clears it." : `${rowsWord(rows.length)} aren't added yet. Closing clears them.`}
          action="Clear and close"
          onConfirm={confirmed}
          onCancel={cancelConfirm}
        />
      )}
    </>
  );
}
