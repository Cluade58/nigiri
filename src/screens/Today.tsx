// Today: "T2: true bento" (R-E: D131, D162, D163; mockups/r-e-plan.md). DOM = phone = focus order at every width:
// Study, Tests (with a test ahead), Decks, then Getting started (until the first review) or Streak, then Goal + rank
// (once there is a deck). From 48em a three-column grid puts Study, Tests and Decks in a wide left column and
// Streak (or Getting started) over Goal + rank on the right, in one top-aligned stack (`div.today-you`, D164; no CSS
// `order`). With no deck yet: Study, then Getting started. The tab bar (under 64em) or the sidebar (from 64em) is
// drawn by the Shell, not here.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { DESKTOP } from '../app/Nav';
import { useMediaQuery, useNow, useReviewHistory, useSnapshot } from '../app/hooks';
import { Chevron, PlusIcon, StepCheck } from '../components/Icons';
import { DeckRows, GoalRankTile, StreakTile } from '../components/Tiles';
import { deckStyle } from '../components/deckStyle';
import { cards } from '../lib/copy';
import { deckRowsOf } from '../lib/deckRows';
import { cardsPerDay } from '../lib/progress';
import { activeCards, computeDue } from '../lib/queue';
import { ALL_DECKS, clearSession, continueOf, peekSession } from '../lib/session';
import { notesTodayOf, type Snapshot } from '../lib/snapshot';
import { asideNote, fitLine, planLine, studiedLine, whenLine, withAside } from '../lib/testCopy';
import { fitWithAside, tallyByDeck, testApplies } from '../lib/testMode';
import { continueParts, minutesLine, nextDueAt, nextDueLine, orderDecks, showWelcomeBack, studyCount, todayTitle } from '../lib/today';
import { xpOf } from '../lib/xp';
import { NigiPose } from '../components/Nigi';
import { arrivingFromOnboarding, markMetNigi, markWavedDay, nigiToday, readMetNigi, readWavedDay, takeTodayHeadingFocus, xpToday } from '../lib/onboarding';
import { localDayKey } from '../lib/time';
import { useTitle } from './useTitle';

type StudyState = 'first' | 'nocards' | 'due' | 'clear';

function todayView(snap: Snapshot, now: Date) {
  // D133: set-aside cards are left out of the due count, the tests' share and fit, and the next-due line.
  const active = activeCards(snap.cards);
  const due = computeDue({ cards: active, tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, now), now });
  const dueCount = due.due.length;
  const state: StudyState = snap.decks.length === 0 ? 'first' : snap.cards.length === 0 ? 'nocards' : dueCount > 0 ? 'due' : 'clear';
  // One count for here and the test screen (tallyByDeck, fitWithAside): set-aside cards apart.
  const tally = tallyByDeck(snap.cards);
  const next = state === 'clear' ? nextDueAt(active, due, now) : null;
  const ordered = orderDecks(snap.decks, snap.tests, now);
  // D50: the Tests tile lists every test today or ahead, soonest first (same day: newest deck first,
  // which orderDecks already does), then one fit line for all of them (D33, D61(3)).
  const tests = ordered.flatMap((deck) => {
    const t = snap.tests.get(deck.id);
    if (!testApplies(t, now)) return [];
    const n = tally.get(deck.id) ?? { active: 0, studied: 0, aside: 0 };
    return [
      {
        deck,
        when: whenLine(t.date, now),
        studied: withAside(studiedLine(n.studied, n.active), n.aside),
        plan: planLine(due.shares.get(deck.id) ?? null, t.date, now),
      },
    ];
  });
  // The fit check and its note: set-aside cards in the decks it counts (those with a test today or ahead).
  const checked = tests.length > 0 ? fitWithAside(snap.decks.map((d) => d.id), tally, snap.tests, snap.settings.minutesPerDay, now) : null;
  return {
    tests,
    fit: checked ? fitLine(checked.fit) : null,
    fitNote: asideNote(checked?.aside ?? 0),
    state,
    dueCount,
    minutes: minutesLine(dueCount),
    welcome: showWelcomeBack({ now, dueCount, lastReviewAt: snap.lastReviewAt, cardCreatedAts: snap.cards.map((c) => c.createdAt) }),
    nextLine: next ? nextDueLine(next, now) : null,
    decks: deckRowsOf(snap, now, due.dueByDeck),
    // Plan §8c: until the first review ever.
    // D140: "written so far" counts written cards (notes), so Both directions counts once.
    gettingStarted: snap.lastReviewAt === null ? { decks: snap.decks.length, cards: snap.notes.length } : null,
  };
}

/**
 * Plan §8c (D75 settlement 1): three steps until the first review ever. Not links. A done step is an
 * ink disc with a check; step 3 ticks with the first review, when the tile goes, so it never shows ticked.
 */
function GettingStarted({ decks, cards: made }: { decks: number; cards: number }) {
  const steps = [
    { text: 'Make a deck', done: decks >= 1, sub: null },
    { text: 'Write a few cards', done: made >= 3, sub: made >= 1 && made < 3 ? `${made} written so far` : null },
    { text: 'Review your cards', done: false, sub: null },
  ];
  return (
    <section className="tile getting-started" aria-labelledby="gs-title">
      <h2 className="tile-title" id="gs-title">
        Getting started
      </h2>
      <ol className="gs-steps">
        {steps.map((st, i) => (
          <li key={st.text} className={st.done ? 'gs-step is-done' : 'gs-step'}>
            <span className="gs-mark" aria-hidden="true">
              {st.done ? <StepCheck /> : i + 1}
            </span>
            <span className="gs-text">
              {st.text}
              {st.done && <span className="sr-only">, done</span>}
              {st.sub && <span className="gs-sub">{st.sub}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * D89, D92: Nigi at 56px beside Study's heading, drawn alone (the old ring's no-goal look). R-E (D162 Q1 = B): the
 * goal ring and its words moved to the Goal + rank tile, so the due count stays the one loud number.
 */
function StudyNigi({ pose, wave }: { pose: 'calm' | 'wave' | 'sleepy'; wave: boolean }) {
  return (
    <div className="goal-ring is-bare">
      <div className="rg" aria-hidden="true">
        <NigiPose pose={pose} crop className={wave ? 'today-nigi is-wave' : 'today-nigi'} />
      </div>
    </div>
  );
}

/**
 * D196(11): Continue's line, its second sentence kept whole on its line ("Under a minute, with a short wait."), so a
 * line that wraps at 390px breaks at the sentence boundary.
 */
function ContinueLine({ parts: [done, time] }: { parts: readonly [string, string] }) {
  return (
    <>
      {done} <span className="keep-line">{time}</span>
    </>
  );
}

function AddCardButton({ filled }: { filled: boolean }) {
  return (
    <Link className={filled ? 'btn btn-primary btn-wide is-add' : 'btn btn-secondary btn-wide'} to="/add">
      <PlusIcon />
      Add card
    </Link>
  );
}

export function Today() {
  useTitle('Nigiri');
  const now = useNow();
  const snap = useSnapshot(now);
  const history = useReviewHistory();
  const desktop = useMediaQuery(DESKTOP);
  const view = useMemo(() => (snap ? todayView(snap, now) : null), [snap, now]);
  const perDay = useMemo(() => cardsPerDay(history ?? []), [history]);
  const xp = useMemo(() => (snap && history ? xpOf(snap.cards, history, snap.notes).total : null), [snap, history]);
  // The goal only reads today's XP (D73, D89): nothing is added or stored.
  const today = useMemo(() => (snap && history ? xpToday(snap.cards, history, snap.notes, now) : null), [snap, history, now]);
  // Nigi's first meeting and first open of the day, as they were when Today opened, so the line holds still.
  // D122: straight from onboarding, shot 1's greeting was the greeting, so Nigi doesn't wave again (its line stays).
  const [seen] = useState(() => ({ met: readMetNigi(), waved: readWavedDay(), fromOnboarding: arrivingFromOnboarding() }));
  const headRef = useRef<HTMLHeadingElement>(null);
  const ready = view !== null;
  // R-A (D133): a session in progress, if it can be continued: valid today, at least one saved rating and
  // at least one card left (study-ahead off, D63). Review never opens by itself.
  const resume = useMemo(() => {
    if (!snap) return null;
    const rec = peekSession();
    return { rec, info: continueOf(rec, snap, now) };
  }, [snap, now]);
  useEffect(() => {
    // Otherwise the record is discarded, after a second look at this moment (CR-19A H1): Today's `now` can
    // be up to a minute old, so a session another window began since would look as if it hadn't begun yet.
    if (!snap || !resume?.rec || resume.info) return;
    if (!continueOf(peekSession(), snap, new Date())) clearSession();
  }, [resume, snap]);
  const cont = resume?.info ?? null;
  useEffect(() => {
    if (!ready) return;
    markMetNigi();
    markWavedDay(localDayKey(new Date()));
    // D109: after onboarding, focus lands on Today's heading.
    if (takeTodayHeadingFocus()) headRef.current?.focus({ preventScroll: true });
  }, [ready]);

  // m4: Study doesn't wait on the full review history; Streak and Goal + rank appear when it arrives.
  if (!view) return <div className="booting" aria-busy="true" />;
  const { state } = view;
  // R-H §5.2 (D192): while Continue is offered, Study's one number is the session's "N left" (Review's header on
  // arrival); otherwise the cards due now. Display only: continueOf alone decides when Continue shows.
  const count = studyCount(view.dueCount, cont);
  const first = state === 'first';
  const hasTests = view.tests.length > 0 && view.fit !== null;
  // The You stack is drawn only when it holds a tile (D164).
  const showStreak = !first && history !== undefined;
  const youTiles = view.gettingStarted !== null || showStreak || (!first && xp !== null);
  const goal = snap?.settings.dailyGoalXp ?? null;
  const nigi = nigiToday({
    firstMeeting: !seen.met,
    firstOfDay: seen.waved !== localDayKey(now),
    welcome: view.welcome,
    decks: snap?.decks.length ?? 0,
    cards: snap?.cards.length ?? 0,
    // D196(2) (LS-H2 F1, D92): while Continue is offered Nigi counts the session's cards left, as the Study tile does,
    // so "All done for today" never sits above "1 card left".
    dueCount: cont ? cont.left : view.dueCount,
    goal,
    todayXp: today ?? 0,
    hour: now.getHours(),
  });
  const ring = <StudyNigi pose={nigi.pose} wave={nigi.wave && !seen.fromOnboarding} />;
  // CR h3: the line waits for the review history (today's XP), so it never swaps on the first draw.
  const nigiLine = history !== undefined && nigi.line && (
    <p className="nigi-line">
      <span className="sr-only">Nigi says: </span>
      {nigi.line}
    </p>
  );

  return (
    <main className="today">
      <header className="app-head">
        <span className="brand">Nigiri</span>
      </header>

      <div className="rails">
        <section className="tile study" aria-labelledby="today-title">
          {first ? (
            <>
              <div className="study-top">
                <div>
                  <h1 className="t-hero" id="today-title" ref={headRef} tabIndex={-1}>
                    Make your first deck
                  </h1>
                  {nigiLine}
                </div>
                {ring}
              </div>
              <p className="t-secondary first-lines">
                One for each class or unit.
                <br />
                Then you write the cards, and Nigiri picks when each one comes back.
              </p>
              <div className="study-row">
                <Link className="btn btn-primary btn-wide is-add" to="/new-deck">
                  <PlusIcon />
                  New deck
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="study-top">
                <div>
                  <h1 id="today-title" ref={headRef} tabIndex={-1}>
                    {todayTitle(now)}
                  </h1>
                  {view.welcome ? (
                    <p className="t-secondary welcome">
                      Welcome back.
                      <br />
                      The cards waiting longest come first.
                    </p>
                  ) : (
                    nigiLine
                  )}
                </div>
                {ring}
              </div>
              {state === 'nocards' && <p className="t-secondary empty-note">Add a card whenever something is worth remembering.</p>}
              {state === 'clear' && !cont && <p className="nothing">Nothing due right now</p>}
              {state === 'clear' && !cont && view.nextLine && <p className="t-secondary next-due">{view.nextLine}</p>}
              {state === 'due' || cont ? (
                <>
                  {/* R-E §3: the count and its button, side by side on a wide Study tile when they fit, else stacked. */}
                  <div className="study-band">
                    {count && (
                      <p className="due-focus" id="study-count">
                        <span className="num">{count.n}</span> {count.words}
                      </p>
                    )}
                    <div className="study-row">
                      {cont ? (
                        // "Continue Biology": only the name truncates, on one line; the full name stays in the DOM. D196(6)
                        // (CR-H1 M3): its description starts with Study's number ("2 cards left"), which its name doesn't say.
                        <Link
                          className="btn btn-primary btn-wide continue-btn"
                          to={cont.scope === ALL_DECKS ? '/review' : `/deck/${cont.scope}/review`}
                          aria-describedby={count ? 'study-count lead-note' : 'lead-note'}
                        >
                          <span>Continue</span> <span className="name">{cont.deckName ?? 'review'}</span>
                        </Link>
                      ) : (
                        <Link className="btn btn-primary btn-wide" to="/review" aria-describedby="lead-note">
                          Review {cards(view.dueCount)}
                        </Link>
                      )}
                    </div>
                  </div>
                  <p className="t-secondary lead-note" id="lead-note">
                    {cont ? <ContinueLine parts={continueParts(cont.reviewed, cont.left, cont.waiting)} /> : view.minutes}
                    <br />
                    Every rating saves, so you can stop anytime.
                  </p>
                  {/* From 64em the sidebar has Add card, so the tile drops it. */}
                  {!desktop && (
                    <div className="study-row is-add-row">
                      <AddCardButton filled={false} />
                    </div>
                  )}
                </>
              ) : (
                <div className="study-row">
                  <AddCardButton filled />
                </div>
              )}
            </>
          )}
        </section>
        {hasTests && view.fit && (
          <section className="tile tests-tile" aria-labelledby="tests-title">
            <div className="tile-head is-bare">
              <h2 className="tile-title" id="tests-title">
                Tests
              </h2>
            </div>
            <ul className="decks">
              {view.tests.map(({ deck, when, studied, plan }) => (
                <li key={deck.id}>
                  <Link className="deck test-row" to={`/deck/${deck.id}`} style={deckStyle(deck.colour)}>
                    <span className="swatch" aria-hidden="true" />
                    <span className="test-facts">
                      {/* Spaces between the facts, so the link's spoken name doesn't run them together. */}
                      <span className="name">{deck.name}</span> <span className="when">{when}</span> <span className="sub">{studied}</span>{' '}
                      {plan && <span className="sub plan">{plan}</span>}
                    </span>
                    <Chevron />
                  </Link>
                </li>
              ))}
            </ul>
            {/* The fit verdict is in words, never colour alone; no highlighter here (UI-BENTO-1). */}
            <p className="fit-line">
              <strong>{view.fit.verdict}</strong>
              {view.fit.rest}
            </p>
            {view.fitNote && <p className="t-secondary aside-note">{view.fitNote}</p>}
          </section>
        )}

        {!first && (
          <section className="tile decks-tile" aria-labelledby="decks-title">
            <div className="tile-head">
              <h2 className="tile-title" id="decks-title">
                Decks
              </h2>
              <Link className="btn btn-secondary" to="/new-deck">
                <PlusIcon />
                New deck
              </Link>
            </div>
            <DeckRows rows={view.decks} />
          </section>
        )}

        {/* You: Getting started until the first review ever, then Streak; Goal + rank once there is a deck. One stack
            (D164): from 48em it sits in column 3 beside the study column's rows, top-aligned at its own height. */}
        {youTiles && (
          <div className="today-you">
            {view.gettingStarted ? (
              <GettingStarted decks={view.gettingStarted.decks} cards={view.gettingStarted.cards} />
            ) : (
              showStreak && <StreakTile perDay={perDay} now={now} />
            )}
            {!first && xp !== null && <GoalRankTile xp={xp} goal={goal} todayXp={today ?? 0} />}
          </div>
        )}
      </div>
    </main>
  );
}
