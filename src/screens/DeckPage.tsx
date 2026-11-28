// The deck page (mockups/deck.html): Review N cards for this deck, the test line, then its cards,
// newest first. Tap a card to edit or delete it. An address for a deck that no longer exists goes home.
// From 48em, Add card sits beside Review (like Today) instead of in the phone bar (UI-BENTO-1 §5).
// D63: with a test ahead, the daily share is a pace, not a limit, so the cards it holds back can be
// studied early from here (never from Today), with one outlined pill under the test line.
// D77: a row link opens the practice round (every card, shuffled, nothing saved).
// Round 1: the cover carries the deck's stage bar; rows show the card text plain (§7). R-D1 (D150): the bar has the
// five stages (Mature, Young, Learning, Relearning, New) and its key under it; set-aside cards aren't in it.
// R-C1 (D140, D142): one row per written card (a note), tagged "Both directions" when it has a reverse card;
// the cover, due count, test and Practice count cards. The marked section lists single cards (a reverse
// card's row shows the back first, tagged "Reverse card"). "Study N cards early" is the due count with study
// ahead minus the due count without (D141), hidden at 0.
// R-C2 (D145): a typed card's row is tagged "Type the answer" after "Both directions", before the mark tags.
// R-C3 (D154; mockups/r-c3-plan.md §11.7): a Cloze card's row shows its front with each blank as […] ("blank" for
// screen readers) and its blanks' words, tagged "3 blanks" first; in the marked section a single card shows its own
// question (its blank as […]) and its words. Delete on the row deletes all its cards.
// R-D2 (§C1, §C4): "See stats" (the deck's Stats page) under Practice, the same ruled row, with at least one card; the
// due count comes from deckDueInput, shared with Stats' Due now; the rows are the shared CardRow.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router';
import { useBack } from '../app/Nav';
import { useNow, useSnapshot } from '../app/hooks';
import { BackIcon, Chevron, PlusIcon } from '../components/Icons';
import { StageMeter } from '../components/Tiles';
import { StageKey } from '../components/StageBadge';
import { deckStyle } from '../components/deckStyle';
import { BOTH_LABEL, TYPE_LABEL } from '../components/BothBox';
import { cards } from '../lib/copy';
import type { Card, Note } from '../lib/db';
import { blanksTag, clozeRow } from '../lib/cloze';
import { cardsOfNote, faceOf, newestFirst, noteRows, type NoteRow } from '../lib/notes';
import { computeDue } from '../lib/queue';
import { deckDueInput } from '../lib/deckRows';
import { isNewCard } from '../lib/scheduler';
import { planLine, studiedLine, studyEarlyCount, whenLine, withAside } from '../lib/testCopy';
import { testApplies } from '../lib/testMode';
import { stageCounts, stageTotal } from '../lib/stages';
import { CardRow } from './CardRow';
import { EditSheet, marksOf, rowTags, type EditResult } from './EditSheet';
import { useTitle } from './useTitle';

export function DeckPage() {
  const { deckId } = useParams();
  const now = useNow();
  const snap = useSnapshot(now);
  const location = useLocation();
  const [editing, setEditing] = useState<NoteRow | null>(null);
  /** The hidden polite line after a save that changed the deck's card count ("Saved. Biology has 15 cards."). */
  const [live, setLive] = useState('');
  const opener = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  /** Where focus goes once the sheet has closed and the page is no longer inert. */
  const refocus = useRef<'opener' | 'heading' | null>(null);
  const back = useBack('/decks', `/deck/${deckId}/`);

  // CR-13 m6: focus moves in the commit that removes `inert` from the page, never in a frame callback
  // that could run while the page is still inert (focus would fall to the body).
  useLayoutEffect(() => {
    const target = refocus.current;
    if (editing !== null || target === null) return;
    refocus.current = null;
    if (target === 'opener' && opener.current?.isConnected) opener.current.focus();
    else heading.current?.focus();
  }, [editing]);

  const view = useMemo(() => {
    if (!snap) return null;
    const deck = snap.decks.find((d) => d.id === deckId);
    if (!deck) return { deck: null } as const;
    const list = snap.cards.filter((c) => c.deckId === deck.id);
    // D133: set-aside cards stay in the deck's list and its card count, and are left out of everything
    // that schedules (due, the test's share and "studied of M", Practice); the lines say how many.
    // R-D2 R6: the due input is the shared one, so the Stats page's Due now is this page's Review number.
    const input = deckDueInput(snap, deck.id, now);
    const active = input.cards;
    const aside = list.length - active.length;
    const result = computeDue(input);
    // D140: one row per written card, newest first (a note's createdAt is its forward card's).
    const deckNotes = snap.notes.filter((n) => n.deckId === deck.id).sort(newestFirst);
    const rows = noteRows(deckNotes, list);
    // Plan §6: flagged or set-aside cards, most recently marked first.
    const markedAt = (c: Card) => Math.max(c.suspendedAt?.getTime() ?? -Infinity, c.flaggedAt?.getTime() ?? -Infinity);
    const marked = list.filter((c) => c.suspendedAt != null || c.flaggedAt != null).sort((a, b) => markedAt(b) - markedAt(a) || (a.id < b.id ? -1 : 1));
    const saved = snap.tests.get(deck.id);
    // D44: facts only. After test day the deck acts as if it has no test (D30), so it's "Add a test" again.
    const test = testApplies(saved, now)
      ? {
          when: whenLine(saved.date, now),
          studied: withAside(studiedLine(active.filter((c) => !isNewCard(c)).length, active.length), aside),
          plan: planLine(result.shares.get(deck.id) ?? null, saved.date, now),
          // D63: new cards the share holds back today. On test day and the day before nothing is held
          // back (everything is due), and once every card is studied there's nothing left to hold.
          // D141: what study ahead adds, as it'd count (a reverse card resting behind its forward card isn't).
          early: studyEarlyCount(computeDue(input, { includeHeldBack: true }).due.length - result.due.length, saved.date, now),
        }
      : null;
    return { deck, rows, count: list.length, due: result.due.length, test, stages: stageCounts(list), aside, practice: active.length, marked } as const;
  }, [snap, deckId, now]);

  useTitle(view?.deck?.name ?? 'Deck');

  // Arriving from another screen, focus starts at the deck's name (focus-on-route-change).
  useEffect(() => {
    if (view?.deck && location.key !== 'default') heading.current?.focus({ preventScroll: true });
    // Only when the page first has its deck.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.deck?.id]);

  if (!view) return <div className="booting" aria-busy="true" />;
  if (!view.deck) return <Navigate to="/" replace />;
  const { deck, rows, count: n, due, test, stages, aside, practice, marked } = view;
  const counts = n === 0 ? 'No cards yet' : withAside(due > 0 ? `${cards(n)}, ${due}\u00A0due` : cards(n), aside);
  const anyAside = marked.some((c) => c.suspendedAt != null);
  const anyFlag = marked.some((c) => c.flaggedAt != null);
  const markedTitle = anyAside && anyFlag ? 'Flagged and set aside' : anyAside ? 'Set aside' : 'Flagged';

  /** Opens the edit sheet on a written card and every card it makes. */
  function open(row: NoteRow, button: HTMLButtonElement) {
    opener.current = button;
    setLive('');
    setEditing(row);
  }

  /**
   * A row: the question first, then the answer, then the tags on a third line. In Cards, one row per written
   * card ("Both directions" before any mark tags); in the marked section, one card (a reverse card's row
   * shows its question, the back, first, tagged "Reverse card").
   */
  const textRow = (key: string, row: NoteRow, face: { prompt: string; answer: string }, words: string[]) => (
    <CardRow key={key} prompt={face.prompt} answer={face.answer} tags={words} onOpen={(button) => open(row, button)} />
  );
  /** R-C2 (D145): "Type the answer" after "Both directions" (or "Reverse card"), before the mark tags. */
  const typeTag = (note: Note) => (note.answerMode === 'type' ? [TYPE_LABEL] : []);
  const noteRow = (row: NoteRow) => {
    if (row.note.kind === 'cloze') {
      const { prompt, words } = clozeRow(row.note.front);
      return textRow(row.note.id, row, { prompt, answer: words }, rowTags(row.cards.map(marksOf), [blanksTag(row.cards.length)]));
    }
    return textRow(row.note.id, row, faceOf(row.note, 'fwd'), rowTags(row.cards.map(marksOf), [...(row.cards.length > 1 ? [BOTH_LABEL] : []), ...typeTag(row.note)]));
  };
  const markedRow = (card: Card) => {
    const note = snap?.notesById.get(card.noteId);
    if (!note) return null;
    const row = { note, cards: cardsOfNote(snap?.cards ?? [], note.id) };
    return textRow(card.id, row, faceOf(note, card.slot), rowTags([marksOf(card)], [...(card.slot === 'rev' ? ['Reverse card'] : []), ...typeTag(note)]));
  };

  // A deleted card, or one already gone (deleted in another tab, v3 A4), leaves no row to go back to:
  // focus goes to the deck's name and the live list drops the row.
  function closeSheet(result: EditResult) {
    refocus.current = result.kind === 'deleted' || result.kind === 'missing' ? 'heading' : 'opener';
    setEditing(null);
    // D142: a save that added or removed the reverse card says the deck's new count, politely, unseen.
    if (result.kind === 'saved' && result.cardsChanged && view?.deck) setLive(`Saved. ${view.deck.name} has ${cards(result.count)}.`);
  }

  return (
    <>
      <div inert={editing !== null}>
        <main className="screen deck-screen" style={deckStyle(deck.colour)}>
          {/* The cover: the deck's colour as a wash, holding Back, the name and the counts (plan §3). */}
          <div className="deck-cover">
            <header className="form-bar">
              <Link className="btn-text back-link" to={back.to} onClick={back.onClick}>
                <BackIcon />
                Back
              </Link>
              <span />
              {/* v3 A1: rename, recolour or delete, on its own screen. */}
              <Link className="btn-text edit-deck-link" to={`/deck/${deck.id}/edit`}>
                Edit deck
              </Link>
            </header>
            <h1 className="t-hero" ref={heading} tabIndex={-1}>
              {deck.name}
            </h1>
            {/* While a test is set, "of 35" is in the test line and the due count is on the button. */}
            {!test && <p className="t-secondary counts">{counts}</p>}
            {/* R-D1 §5 (D150): the five stages, with the key under the bar. No active cards: no bar. */}
            {stageTotal(stages) > 0 && (
              <div className="cover-stages">
                <StageMeter counts={stages} size="cover" />
                <StageKey counts={stages} />
              </div>
            )}
          </div>

          <div className="lead">
            {due > 0 ? (
              <div className="study-row deck-actions">
                <Link className="btn btn-primary" to={`/deck/${deck.id}/review`}>
                  Review {cards(due)}
                </Link>
                <Link className="btn btn-secondary" to={`/deck/${deck.id}/add`}>
                  <PlusIcon />
                  Add card
                </Link>
              </div>
            ) : (
              <>
                {n === 0 ? <p className="t-secondary">Add a card whenever something is worth remembering.</p> : <p className="nothing">Nothing due right now</p>}
                <div className="study-row deck-actions">
                  <Link className="btn btn-primary is-add" to={`/deck/${deck.id}/add`}>
                    <PlusIcon />
                    Add card
                  </Link>
                </div>
              </>
            )}
          </div>

          {/* One block in every state, so focus survives a recount: the test link (P-UI-3: Add a test, or
              the test's facts and Edit test, read last), then D63's pill under the plan, inside the rules. */}
          <div className={test && test.early > 0 ? 'test-block has-early' : 'test-block'}>
            <Link className={test ? 'test-line has-test' : 'test-line'} to={`/deck/${deck.id}/test`}>
              {test ? (
                <span className="test-info">
                  {/* A space after each fact, so the link's spoken name doesn't run them together (P-UI-9). */}
                  <span className="when">{test.when}</span> <span className="t-secondary">{test.studied}</span>{' '}
                  {test.plan && <span className="t-secondary">{test.plan}</span>}{' '}
                </span>
              ) : (
                <span className="t-secondary">No test date yet</span>
              )}
              <span className="link-label">{test ? 'Edit test' : 'Add a test'}</span>
            </Link>
            {test && test.early > 0 && (
              <div className="early">
                {/* Outlined and compact, never the filled button: Review stays this page's one main action. */}
                <Link className="btn btn-secondary btn-compact" to={`/deck/${deck.id}/review?early=1`}>
                  Study {cards(test.early)} early
                </Link>
                {due > 0 && (
                  <p className="t-secondary early-note">
                    The {cards(due)} due now {due === 1 ? 'comes' : 'come'} first.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* D77: the whole deck once, shuffled, rating nothing. Under the test row, only with cards. */}
          {/* D133: Practice leaves set-aside cards out too. */}
          {practice > 0 && (
            <Link className="row-link practice-row" to={`/deck/${deck.id}/practice`}>
              Practice all {cards(practice)}
              <Chevron />
            </Link>
          )}
          {/* R-D2 §C1: the one way into the deck's Stats page, with at least one card (set aside or not). */}
          {n > 0 && (
            <Link className="row-link practice-row" to={`/deck/${deck.id}/stats`}>
              See stats
              <Chevron />
            </Link>
          )}

          {/* R-A (plan §6): the flagged and set-aside cards, most recently marked first. They stay in Cards too. */}
          {marked.length > 0 && (
            <section className="sec marked-sec" aria-labelledby="marked-title">
              <div className="sec-head">
                <h2 className="t-title" id="marked-title">
                  {markedTitle}
                </h2>
              </div>
              <ul className="card-list">{marked.map(markedRow)}</ul>
            </section>
          )}

          {n > 0 && (
            <section className="sec" aria-labelledby="cards-title" style={{ marginTop: 'var(--s4)' }}>
              <div className="sec-head">
                <h2 className="t-title" id="cards-title">
                  Cards
                </h2>
                <span className="t-meta">Tap one to edit it</span>
              </div>
              <ul className="card-list">{rows.map(noteRow)}</ul>
            </section>
          )}
          <p className="sr-only" role="status" aria-live="polite">
            {live}
          </p>
        </main>
      </div>

      {editing && <EditSheet key={editing.note.id} row={editing} onClose={closeSheet} />}
    </>
  );
}
