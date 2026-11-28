// R-D2 (D129 "A: Ruled ledger", desktop "Bento with wide chart"; D158, D159; mockups/r-d2-plan.md §C): a deck's Stats
// page. A ledger, not a dashboard: where the cards are now on ruled rows (every count opens exactly that many cards),
// Missed last time / Studied / Due now, then the answers by button and over time under their own 7 / 30 / 90-day
// switch, so the "now" numbers never move with the range. DOM order is reading order: Now, Missed and due, Your
// answers, Over time; from 48em a two-column bento with the chart full width under it. Read-only: nothing here writes.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Chevron, PlusIcon } from '../components/Icons';
import { StageLegend, StageSwatch } from '../components/StageBadge';
import { StageMeter } from '../components/Tiles';
import { deckStyle } from '../components/deckStyle';
import { STAGE_ORDER, STAGE_WORD } from '../lib/stages';
import { RANGES, shareText, type ByButton, type DeckStats, type RangeDays, type WeekBucket } from '../lib/stats';
import { localDayKey } from '../lib/time';
import { useTitle } from '../screens/useTitle';
import { AnswersChart, GradeSwatch, type ChartSlot } from './AnswersChart';
import {
  MISSED_SUB,
  answersSummary,
  chartTitle,
  dateTick,
  dayName,
  dayReadoutLine,
  dayRowPieces,
  daysOf,
  slugOf,
  weekName,
  weekReadoutLine,
  weekRowPieces,
  weekTick,
  weekdayTick,
  type ListGroup,
} from './copy';
import { GRADES, GRADE_EDGE, GRADE_FILL, GRADE_WORD } from './grades';
import { MissedDisc } from './MissedDisc';
import { Said, StatsBusy, StatsCover, StatsHeading, StatsShell } from './StatsFrame';
import type { StatsContext } from './StatsRoute';

/** §C7: the deck is gone (deleted in another tab): the body says so and offers Decks; focus goes to the line. */
export function DeletedBody() {
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => line.current?.focus(), []);
  return (
    <div className="tw:mx-2 tw:flex tw:flex-col tw:gap-3 tw:md:mx-0">
      <p ref={line} tabIndex={-1} className="tw:text-[17px]">
        This deck was deleted.
      </p>
      <div className="deck-actions">
        <Link className="btn btn-primary" to="/decks">
          Go to Decks
        </Link>
      </div>
    </div>
  );
}

/** §C7: the read failed. */
export function FailedBody({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="tw:mx-2 tw:flex tw:flex-col tw:items-start tw:gap-3 tw:md:mx-0">
      <p className="tw:text-[17px]">{"Couldn't load these stats."}</p>
      <button className="btn btn-secondary" type="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/** One ruled row of the ledger or the facts (§C3): lead (swatch or disc), the words, the count and share, chevron. */
function Row({
  to,
  onOpen,
  opens,
  lead,
  word,
  sub,
  count,
  countWords,
  share,
  shareCol = false,
  className = '',
}: {
  to?: string;
  onOpen?: () => void;
  /** The list it opens, for focus on the way back. */
  opens?: ListGroup;
  lead?: ReactNode;
  word: ReactNode;
  sub?: string;
  count: string;
  /** Read after the count, for screen readers: " cards". */
  countWords?: string;
  share?: string | null;
  shareCol?: boolean;
  className?: string;
}) {
  const subId = sub && opens ? `sub-${slugOf(opens)}` : undefined;
  // With a sub line, the lead (swatch or disc) sits on the first line, not in the middle of the row.
  const top = sub ? 'tw:self-start' : '';
  const inner = (
    <>
      <span className={`tw:flex tw:items-center tw:justify-center ${sub ? 'tw:h-lh tw:self-start tw:text-[20px] tw:leading-[1.45]' : ''}`}>{lead}</span>
      <span className={`tw:flex tw:min-w-0 tw:flex-col ${top}`}>
        {/* The words and the numbers share a line; at large text the numbers wrap under the words, never clipped. */}
        <span className="tw:flex tw:min-w-0 tw:flex-wrap tw:items-baseline tw:gap-x-3">
          <span className="tw:min-w-0 tw:[overflow-wrap:anywhere]">
            {word}
            <Said text=", " />
          </span>
          <span className="tw:ml-auto tw:flex tw:items-baseline tw:gap-x-3">
            <span className="tw:text-right tw:font-heading tw:text-[20px] tw:font-semibold tw:tabular-nums">{count}</span>
            {countWords && <span className="sr-only">{`${countWords}${share ? ',' : ''} `}</span>}
            {shareCol && <span className="tw:w-[4.5ch] tw:shrink-0 tw:text-right tw:text-[15px] tw:text-ink-2 tw:tabular-nums">{share ?? ''}</span>}
          </span>
        </span>
        {sub && (
          <span id={subId} aria-hidden={to ? true : undefined} className="tw:block tw:text-[15px] tw:leading-snug tw:text-pretty tw:text-ink-2">
            {sub}
          </span>
        )}
      </span>
      {to ? <Chevron /> : <span />}
    </>
  );
  const base = `stats-row tw:grid tw:min-h-12 tw:grid-cols-[16px_minmax(0,1fr)_16px] tw:items-center tw:gap-x-3 tw:py-2 ${className}`;
  if (to) {
    return (
      <Link
        className={`${base} tw:-mx-2 tw:rounded-lg tw:px-2 tw:no-underline tw:active:bg-rule tw:hover:bg-[color-mix(in_srgb,var(--rule)_60%,transparent)]`}
        to={to}
        onClick={onOpen}
        data-opens={opens ? slugOf(opens) : undefined}
        aria-describedby={subId}
      >
        {inner}
      </Link>
    );
  }
  return <div className={base}>{inner}</div>;
}

const ruled = 'tw:not-first:border-t tw:not-first:border-rule';

/** T1, "Where your cards are now": the bar, five stage rows, Total, Set aside, the legend. */
function NowTile({ stats, link, className }: { stats: DeckStats; link: (g: ListGroup) => { to: string; onOpen: () => void }; className: string }) {
  const n = (k: number) => (k === 1 ? ' card' : ' cards');
  const aside = stats.setAside > 0 && (
    <Row {...link('setAside')} opens="setAside" word="Set aside" sub="Not in the bar or the total" count={String(stats.setAside)} countWords={n(stats.setAside)} shareCol />
  );
  return (
    <section className={`tile ${className} tw:flex tw:flex-col tw:gap-4`} aria-labelledby="now-title">
      <h2 className="tile-title" id="now-title">
        Where your cards are now
      </h2>
      {stats.active === 0 ? (
        <>
          <p className="tw:text-[17px]">
            {stats.total === 1 ? "This deck's one card is set aside." : `All ${stats.total} cards are set aside.`} {"Set-aside cards aren't in the bar."}
          </p>
          <div className="tw:border-t tw:border-rule">{aside}</div>
        </>
      ) : (
        <>
          <StageMeter counts={stats.stages} size="cover" />
          <div>
            <ul className="tw:border-t-[1.5px] tw:border-ink">
              {STAGE_ORDER.map((s) => {
                const c = stats.stages[s];
                return (
                  <li key={s} className={ruled}>
                    <Row
                      {...(c > 0 ? link(s) : {})}
                      opens={s}
                      lead={<StageSwatch stage={s} />}
                      word={STAGE_WORD[s]}
                      count={String(c)}
                      countWords={n(c)}
                      share={shareText(c, stats.active)}
                      shareCol
                    />
                  </li>
                );
              })}
            </ul>
            <Row className="tw:border-t-[1.5px] tw:border-ink" word={<span className="tw:font-semibold">Total</span>} count={String(stats.active)} countWords={n(stats.active)} shareCol />
            {aside && <div className="tw:border-t tw:border-rule">{aside}</div>}
          </div>
          <StageLegend id="stats-legend" />
        </>
      )}
    </section>
  );
}

/** T2, hidden heading "Missed and due": Missed last time, Studied N of M, Due now. */
function FactsTile({ stats, due, link, className }: { stats: DeckStats; due: number | null; link: (g: ListGroup) => { to: string; onOpen: () => void }; className: string }) {
  const n = (k: number) => (k === 1 ? ' card' : ' cards');
  const missed = stats.missed;
  return (
    <section className={`tile ${className}`} aria-labelledby="facts-title">
      <h2 className="sr-only" id="facts-title">
        Missed and due
      </h2>
      <ul>
        <li className={ruled}>
          {missed > 0 ? (
            <Row
              {...link('missed')}
              opens="missed"
              lead={<MissedDisc />}
              word={<span className="missed">Missed last time</span>}
              sub={MISSED_SUB}
              count={String(missed)}
              countWords={n(missed)}
            />
          ) : (
            <Row word="Missed last time" count="0" countWords={n(0)} />
          )}
        </li>
        <li className={ruled}>
          <Row word="Studied" sub="Answered at least once" count={`${stats.studied} of ${stats.active}`} />
        </li>
        <li className={ruled}>
          {due !== null && due > 0 ? (
            <Row {...link('due')} opens="due" word="Due now" count={String(due)} countWords={n(due)} />
          ) : (
            <Row word="Due now" count={due === null ? '' : '0'} countWords={due === null ? undefined : n(0)} />
          )}
        </li>
      </ul>
    </section>
  );
}

/** §C6's range switch: three native radios as segments, one Tab stop, arrows select and apply. */
function RangeSwitch({ days, onChange }: { days: RangeDays; onChange: (d: RangeDays) => void }) {
  return (
    <fieldset>
      <legend className="sr-only">Show the last</legend>
      <div className="tw:grid tw:grid-cols-3 tw:gap-1 tw:rounded-[14px] tw:bg-rule tw:p-1">
        {RANGES.map((r) => (
          <label
            key={r}
            className="tw:relative tw:flex tw:min-h-10 tw:cursor-pointer tw:items-center tw:justify-center tw:rounded-[10px] tw:px-1 tw:text-center tw:text-[17px] tw:leading-tight tw:select-none tw:has-checked:bg-ink tw:has-checked:font-semibold tw:has-checked:text-[var(--tile-bg)] tw:not-has-checked:active:bg-[color-mix(in_srgb,var(--ink)_10%,var(--rule))]"
          >
            <input
              className="seg-input tw:absolute tw:inset-x-0 tw:-inset-y-1 tw:m-0 tw:cursor-pointer tw:appearance-none tw:rounded-[14px] tw:bg-transparent"
              type="radio"
              name="stats-range"
              value={r}
              checked={r === days}
              onChange={() => onChange(r)}
            />
            <span className="tw:pointer-events-none tw:relative tw:py-2">{r} days</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** T3, "Your answers" (§C5): the switch, the summary, four rows by button. These rows are the chart's legend. */
function AnswersTile({ stats, days, onRange, className }: { stats: DeckStats; days: RangeDays; onRange: (d: RangeDays) => void; className: string }) {
  const r = stats.ranges[days];
  return (
    <section className={`tile ${className} tw:flex tw:flex-col tw:gap-4`} aria-labelledby="answers-title">
      <h2 className="tile-title" id="answers-title">
        Your answers
      </h2>
      <RangeSwitch days={days} onChange={onRange} />
      <p className="tw:text-[17px] tw:text-pretty">{answersSummary(r, days, stats.everAnswered > 0)}</p>
      {/* D161(4): the four rows share one set of columns (subgrid), so the word column is as wide as the widest word at
          any text size and every bar starts 8px after it (at 200% text "Again" ran into its bar), and all four bars
          have the same track. At 100% text the columns land where they did: the swatch column and the count take the
          4px the narrower gap gives up. */}
      <ul className="tw:grid tw:grid-cols-[16px_minmax(calc(4.5em_+_4px),max-content)_minmax(0,1fr)_auto] tw:gap-x-2">
        {GRADES.map((g, i) => {
          const k = r.byButton[i];
          return (
            <li key={g} className="tw:col-span-full tw:grid tw:min-h-9 tw:grid-cols-subgrid tw:items-center">
              <GradeSwatch grade={g} />
              <span className="tw:text-[17px]">
                {GRADE_WORD[g]}
                <span className="sr-only">: </span>
              </span>
              <span aria-hidden="true" className="tw:block tw:h-2.5">
                {k > 0 && (
                  <span
                    className="tw:block tw:h-full tw:rounded-[2px]"
                    style={{ width: `max(4px, ${(k / r.answers) * 100}%)`, background: GRADE_FILL[g], boxShadow: `inset 0 0 0 1.5px ${GRADE_EDGE}` }}
                  />
                )}
              </span>
              <span className="tw:pl-1 tw:text-right tw:text-[17px] tw:font-semibold tw:tabular-nums">
                {k}
                <span className="sr-only">{k === 1 ? ' answer' : ' answers'}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The chart's slots for the range: 7 or 30 days, or the 90 days' Monday weeks (R11, R12). */
function slotsFor(days: RangeDays, stats: DeckStats, weeks: readonly WeekBucket[], today: string): ChartSlot[] {
  if (days === 90) {
    return weeks.map((w, i) => {
      const last = i === weeks.length - 1;
      return {
        key: w.first,
        name: weekName(w, last),
        readout: weekReadoutLine(w, last),
        row: weekRowPieces(w, last),
        tick: (weeks.length - 1 - i) % 4 === 0 ? weekTick(w, last) : '',
        strong: last,
        byButton: w.byButton,
      };
    });
  }
  const list = stats.days.slice(-days);
  return list.map((d, i) => ({
    key: d.key,
    name: dayName(d.key, today),
    readout: dayReadoutLine(d.key, today),
    row: dayRowPieces(d.key, today),
    tick: days === 7 ? weekdayTick(d.key, today) : (list.length - 1 - i) % 7 === 0 ? dateTick(d.key, today) : '',
    strong: d.key === today,
    byButton: d.byButton as ByButton,
  }));
}

/** T4, "Each day, last 7 days" (§C6): the stacked columns, the readout, the table; or the empty state. */
function TimeTile({ stats, weeks, days, today, className }: { stats: DeckStats; weeks: readonly WeekBucket[]; days: RangeDays; today: string; className: string }) {
  const r = stats.ranges[days];
  return (
    <section className={`tile ${className} tw:flex tw:min-w-0 tw:flex-col tw:gap-4`} aria-labelledby="time-title">
      <h2 className="tile-title" id="time-title">
        {chartTitle(days)}
      </h2>
      {r.answers === 0 ? (
        <div className="tw:flex tw:flex-col tw:gap-1">
          <p className="tw:text-[17px]">{stats.everAnswered > 0 ? `No answers in these ${days} days.` : 'No answers yet.'}</p>
          <p className="tw:text-[15px] tw:text-ink-2">Answers show up here after you review this deck.</p>
        </div>
      ) : (
        // Keyed by the range and the day (D160(8)): a new range, or a re-read after midnight, starts on the last column.
        <AnswersChart key={`${days}:${today}`} days={days} slots={slotsFor(days, stats, weeks, today)} />
      )}
    </section>
  );
}

/** §C7 Empty deck: one tile, left-aligned, the page's one filled button. */
function EmptyDeck({ deckId }: { deckId: string }) {
  return (
    <section className="tile tw:mt-6 tw:flex tw:flex-col tw:gap-3" aria-labelledby="empty-title">
      <h2 className="tile-title" id="empty-title">
        No cards yet
      </h2>
      <p className="tw:text-[17px]">Stats show up once this deck has cards.</p>
      <div className="deck-actions tw:mt-1">
        <Link className="btn btn-primary is-add" to={`/deck/${deckId}/add`}>
          <PlusIcon />
          Add card
        </Link>
      </div>
    </section>
  );
}

export function StatsPage({ ctx }: { ctx: StatsContext }) {
  const { deckId, deck, shown, read, due, snap } = ctx;
  const [params, setParams] = useSearchParams();
  const days = daysOf(params.get('days'));
  const heading = useRef<HTMLHeadingElement>(null);
  const location = useLocation();
  const [arrivedKey] = useState(location.key);
  const arrived = useRef(false);
  const name = deck?.name ?? shown?.name ?? '';
  const colour = deck?.colour ?? shown?.colour;
  const deleted = snap !== undefined && deck === null;
  const ready = deleted || read.status !== 'loading';
  useTitle(name ? `${name}: Stats` : 'Stats');

  // On arrival, focus goes to the h1; back from a list, to the row that opened it (§C4, C9). A fresh load leaves it.
  const { openedFrom, setOpenedFrom } = ctx;
  useEffect(() => {
    if (!ready || deleted || arrived.current) return;
    arrived.current = true;
    if (openedFrom) {
      setOpenedFrom(null);
      const row = document.querySelector<HTMLElement>(`[data-opens="${slugOf(openedFrom)}"]`);
      if (row) {
        row.focus();
        return;
      }
    }
    if (arrivedKey !== 'default') heading.current?.focus({ preventScroll: true });
  }, [ready, deleted, openedFrom, setOpenedFrom, arrivedKey]);

  const cover = (
    <StatsCover back={{ to: `/deck/${deckId}`, prefix: `/deck/${deckId}/stats` }} headingRef={heading}>
      <StatsHeading name={name} />
    </StatsCover>
  );
  if (deleted) {
    return (
      <StatsShell colour={colour} cover={cover}>
        <DeletedBody />
      </StatsShell>
    );
  }
  if (read.status === 'loading') {
    return (
      <StatsShell colour={colour} cover={cover}>
        <StatsBusy />
      </StatsShell>
    );
  }
  if (read.status === 'failed') {
    return (
      <StatsShell colour={colour} cover={cover}>
        <FailedBody onRetry={ctx.retry} />
      </StatsShell>
    );
  }
  const { stats, weeks } = read.view;
  if (stats.total === 0) {
    return (
      <main className="screen deck-screen stats-screen" style={deckStyle(colour)}>
        {cover}
        <EmptyDeck deckId={deckId} />
      </main>
    );
  }

  const today = localDayKey(read.at);
  const link = (g: ListGroup) => ({ to: `/deck/${deckId}/stats/${slugOf(g)}?days=${days}`, onOpen: () => setOpenedFrom(g) });
  const onRange = (d: RangeDays) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.set('days', String(d));
        return next;
      },
      { replace: true },
    );
  const allAside = stats.active === 0;
  return (
    <StatsShell colour={colour} cover={cover}>
      <div className="tw:grid tw:items-start tw:gap-3 tw:md:grid-cols-2 tw:md:gap-5 tw:md:[grid-template-areas:'now_side'_'now_answers'_'time_time']">
        <NowTile stats={stats} link={link} className="tw:md:[grid-area:now]" />
        {!allAside && <FactsTile stats={stats} due={due ? due.length : null} link={link} className="tw:md:[grid-area:side]" />}
        <AnswersTile stats={stats} days={days} onRange={onRange} className={allAside ? 'tw:md:[grid-area:side]' : 'tw:md:[grid-area:answers]'} />
        <TimeTile stats={stats} weeks={weeks} days={days} today={today} className="tw:md:[grid-area:time]" />
      </div>
    </StatsShell>
  );
}
