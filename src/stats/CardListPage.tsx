// R-D2 (D159(1), (3); mockups/r-d2-plan.md §C4): the cards a Stats count opens, #/deck/:deckId/stats/:group. One row
// per card id (a Reverse note's two cards and each Cloze blank are their own rows, R1), each its own question; the
// rows are the deck page's (CardRow) and open the same edit sheet for that card's written card. Stage lists and Set
// aside in the deck page's order, Missed most recent Again first, Due now in Review's order (with the page's one
// filled button, Review N cards). The list comes from the parent's single read (Due now from the live snapshot), so
// it is always exactly as long as the count that opened it. Read-only, apart from the edit sheet's own saves.
// R-H §5.3 (D193): each list leads to its next step, inside the result, before "Tap one to edit it": Young and Mature
// offer a practice round of their cards that aren't due now (the deck page's ruled row, with its sub-line); Missed,
// Learning, Relearning and New say they come back in Review; any list with cards due says how many and links to Review.
// R-H pass 2 (D196): "Tap one to edit it" sits with the cards it's about; a list waits (StatsBusy) for the live due
// read, so the lines above the cards don't push them down on a direct load; the practice row's name is its label.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { Chevron } from '../components/Icons';
import { StageSwatch } from '../components/StageBadge';
import { deckStyle } from '../components/deckStyle';
import { blanksOf, isClozeSlot, numberOf } from '../lib/cloze';
import { cards as cardsText } from '../lib/copy';
import type { Card, Note } from '../lib/db';
import { cardsOfNote, faceOf, type NoteRow } from '../lib/notes';
import { isPracticeGroup, practicePool } from '../lib/practice';
import { STAGE_WORD, stageOf } from '../lib/stages';
import { CardRow } from '../screens/CardRow';
import { EditSheet, type EditResult } from '../screens/EditSheet';
import { useArrivalFocus } from '../screens/useArrivalFocus';
import { useTitle } from '../screens/useTitle';
import { LIST_TITLE, comeBackLine, daysOf, dueLine, groupOfSlug, listCount, listMeaning, practiceRowLabel, practiceSub, slugOf, type ListGroup } from './copy';
import { MissedDisc } from './MissedDisc';
import { StatsBusy, StatsCover } from './StatsFrame';
import { DeletedBody, FailedBody } from './StatsPage';
import type { StatsContext } from './StatsRoute';

/** Lists that mix stages show each card's stage pill first (§C4). */
const MIXED: ReadonlySet<ListGroup> = new Set(['missed', 'due', 'setAside']);

/** "Reverse card"; "Blank 2 of 3", the blank's place in the sentence (text order, blanksOf). */
function slotTags(note: Note, card: Card): string[] {
  if (card.slot === 'rev') return ['Reverse card'];
  if (isClozeSlot(card.slot)) {
    const blanks = blanksOf(note.front).blanks;
    const place = blanks.findIndex((b) => b.n === numberOf(card.slot));
    if (place >= 0) return [`Blank ${place + 1} of ${blanks.length}`];
  }
  return [];
}

export function CardListPage({ ctx }: { ctx: StatsContext }) {
  const { group: slug } = useParams();
  const [params] = useSearchParams();
  const days = daysOf(params.get('days'));
  const group = groupOfSlug(slug);
  const { deckId, deck, shown, read, due, snap, refresh } = ctx;
  const heading = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState<NoteRow | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const refocus = useRef<'opener' | 'heading' | null>(null);
  const name = deck?.name ?? shown?.name ?? '';
  const colour = deck?.colour ?? shown?.colour;
  const deleted = snap !== undefined && deck === null;
  const title = group ? LIST_TITLE[group] : '';
  useTitle(name ? `${name}: ${title}` : title);

  // The rows: the parent's read (Due now: the live snapshot, in Review's order), each with its note.
  const rows = useMemo(() => {
    if (!group || read.status !== 'ok') return null;
    if (group === 'due') {
      if (!due || !snap) return null;
      return due.map((card) => ({ card, note: snap.notesById.get(card.noteId), pool: snap.cards }));
    }
    const { history } = read;
    const byId = new Map(history.cards.map((c) => [c.id, c]));
    const notes = new Map(history.notes.map((n) => [n.id, n]));
    return read.view.stats.lists[group].map((id) => {
      const card = byId.get(id)!;
      return { card, note: notes.get(card.noteId), pool: history.cards };
    });
  }, [group, read, due, snap]);

  // R-H §5.3: the deck page's due cards, from the live snapshot (null until it's read).
  const dueIds = useMemo(() => (due ? new Set(due.map((c) => c.id)) : null), [due]);

  useArrivalFocus(heading, rows !== null || deleted);

  // CR-13 m6 (as the deck page): focus moves in the commit that removes `inert`, back to the row or to the h1.
  useLayoutEffect(() => {
    const target = refocus.current;
    if (editing !== null || target === null) return;
    refocus.current = null;
    if (target === 'opener' && opener.current?.isConnected) opener.current.focus();
    else heading.current?.focus();
  }, [editing]);
  // After the read that follows a save, a row that left the list (brought back, now another stage) can't keep focus.
  useEffect(() => {
    if (editing === null && opener.current && !opener.current.isConnected && document.activeElement === document.body) heading.current?.focus();
  }, [rows, editing]);

  if (!group) return <Navigate to={`/deck/${deckId}/stats?days=${days}`} replace />;

  const cover = (
    <StatsCover back={{ to: `/deck/${deckId}/stats?days=${days}`, prefix: `/deck/${deckId}/stats/` }} headingRef={heading}>
      {group === 'missed' ? (
        // The disc on the heading's first line (D160(4)): the row and the disc share the heading's line height; the
        // words keep the row's baseline (an SVG has none of its own).
        <span className="t-hero tw:inline-flex tw:items-baseline tw:gap-3">
          <MissedDisc heading />
          <span className="tw:min-w-0">{title}</span>
        </span>
      ) : (
        <span className="t-hero">{title}</span>
      )}
    </StatsCover>
  );

  function open(note: Note, pool: readonly Card[], button: HTMLButtonElement) {
    opener.current = button;
    setEditing({ note, cards: cardsOfNote(pool, note.id) });
  }
  function close(result: EditResult) {
    refocus.current = result.kind === 'deleted' || result.kind === 'missing' ? 'heading' : 'opener';
    setEditing(null);
    // The shared read runs again, so this list and the Stats counts follow the save. Every close: Bring card back and
    // Remove flag save at once and the sheet then closes with Cancel.
    refresh();
  }

  let body;
  if (deleted) body = <DeletedBody />;
  else if (read.status === 'failed') body = <FailedBody onRetry={ctx.retry} />;
  // D196(14) (CR-H1 M4): a list also waits for the live due cards, so its next step arrives with the cards, not after.
  else if (!rows || dueIds === null) body = <StatsBusy />;
  else {
    const mixed = MIXED.has(group);
    // R-H §5.3: this list's cards due now (Due now has its own button), the practice pool (Young and Mature: the
    // list's cards not due now, practicePool, as the round works it out) and the come-back line. Shown once the live
    // due cards are read, so a number never changes under the reader.
    const dueHere = dueIds && group !== 'due' ? rows.filter((r) => dueIds.has(r.card.id)).length : 0;
    const practise = isPracticeGroup(group) ? group : null;
    const pool = practise && dueIds && read.status === 'ok' ? practicePool(practise, read.history.cards, dueIds).length : 0;
    const back = rows.length > 0 ? comeBackLine(group, rows.length) : null;
    // The app's element rules (p, ul: margin 0) beat Tailwind's layers, so the spacing is the column's gap.
    body = (
      <div className="tw:mt-5 tw:flex tw:flex-col tw:gap-5">
        <div className="tw:flex tw:flex-col tw:gap-1">
          <p className="t-secondary tw:text-pretty tw:[overflow-wrap:anywhere]">
            {listCount(rows.length, name)} {listMeaning(group, rows.length)}
          </p>
          {back && <p className="list-line">{back}</p>}
          {(pool > 0 || dueHere > 0) && (
            <div className="tw:my-2 tw:flex tw:flex-col tw:gap-3">
              {practise && pool > 0 && (
                // D196(13): the link's name is its label ("Practice 7 cards"); the sub-line is its description.
                <Link
                  className="row-link list-practice"
                  to={`/deck/${deckId}/stats/${slugOf(practise)}/practice?days=${days}`}
                  aria-labelledby="list-practice-label"
                  aria-describedby="list-practice-sub"
                >
                  <span className="row-text">
                    <span id="list-practice-label">{practiceRowLabel(pool)}</span>{' '}
                    <span className="row-sub" id="list-practice-sub">
                      {practiceSub(pool)}
                    </span>
                  </span>
                  <Chevron />
                </Link>
              )}
              {dueHere > 0 && (
                <p className="due-line">
                  <span>{dueLine(dueHere, rows.length, practise !== null)}</span>
                  <Link className="btn-text" to={`/deck/${deckId}/review`} aria-label={`Review due cards in ${name}`}>
                    Review due cards
                  </Link>
                </p>
              )}
            </div>
          )}
        </div>
        {group === 'due' && rows.length > 0 && (
          <div className="deck-actions">
            <Link className="btn btn-primary" to={`/deck/${deckId}/review`}>
              Review {cardsText(rows.length)}
            </Link>
          </div>
        )}
        {rows.length === 0 ? (
          <p className="tw:text-[17px]">No cards here right now.</p>
        ) : (
          // D196(10): "Tap one to edit it" sits with the cards it's about, on every list (Due now too), the column's gap
          // above it.
          <div className="tw:flex tw:flex-col">
            <p className="t-secondary tap-line tw:text-pretty">Tap one to edit it</p>
            <ul className="card-list stats-list">
              {/* D160 (amended): the rows render, and show focus, as the deck page's do: no content-visibility, whose
                  paint containment clipped the app's outside ring (offset 2px). */}
              {rows.map(({ card, note, pool }) => {
                if (!note) return null;
                const face = faceOf(note, card.slot);
                const stage = stageOf(card);
                return (
                  <CardRow
                    key={card.id}
                    prompt={face.prompt}
                    answer={face.answer}
                    tags={slotTags(note, card)}
                    lead={
                      mixed ? (
                        <span className="stage-pill">
                          <StageSwatch stage={stage} />
                          {STAGE_WORD[stage]}
                        </span>
                      ) : undefined
                    }
                    onOpen={(button) => open(note, pool, button)}
                  />
                );
              })}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div inert={editing !== null}>
        <main className="screen deck-screen stats-screen" style={deckStyle(colour)}>
          {cover}
          {body}
        </main>
      </div>
      {editing && <EditSheet key={editing.note.id} row={editing} onClose={close} />}
    </>
  );
}
