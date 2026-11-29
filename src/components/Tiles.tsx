// Tiles shared by Today and Progress (plan §4, §6; round 1 plan §2, §5; R-E): You, Last 7 days, Today's Streak and
// Goal + rank, and the deck rows with their bar. Every number comes from saved reviews and cards (D67, D73). Charts
// are aria-hidden with a text twin.
import { format } from 'date-fns';
import { Link } from 'react-router';
import { cards, plural, NBSP } from '../lib/copy';
import type { Deck } from '../lib/db';
import { stageParts } from '../lib/deckRows';
import { goalLabel } from '../lib/onboarding';
import { daysStudiedIn, heatStep, lastDays, streakOf, stripDays } from '../lib/progress';
import { STAGE_ORDER, stageTotal, type StageCounts } from '../lib/stages';
import { RANKS, levelLine, levelOf, nextLine, rankIndex, rankStart } from '../lib/xp';
import { parseDayKey } from '../lib/time';
import { Chevron } from './Icons';
import { deckStyle } from './deckStyle';
import { RankIcon } from './RankIcon';

export const dateOfKey = (key: string) => {
  const p = parseDayKey(key)!;
  return new Date(p.y, p.m - 1, p.d);
};

/** "12 days in a row" (D67, round 1 plan §2). Streak 0 says how to start one, with no blame. */
export function StreakLines({ perDay, now }: { perDay: ReadonlyMap<string, number>; now: Date }) {
  const { current, best } = streakOf(perDay, now);
  return (
    <div className="you-streak">
      {current > 0 ? <p className="streak-num">{plural(current, 'day')} in a row</p> : <p className="streak-zero">Review a card to start a streak.</p>}
      {best >= 1 && <p className="t-secondary streak-best">Best: {plural(best, 'day')}</p>}
    </div>
  );
}

/**
 * Done's strip (pass 2 R2): the last 7 days ending today, today last, each headed by its own weekday
 * initial. No later cells. aria-hidden: stripText says it in words. `fillToday` fills today's cell
 * 560 ms after it appears (plan §3).
 */
export function DayStrip({ perDay, now, fillToday = false }: { perDay: ReadonlyMap<string, number>; now: Date; fillToday?: boolean }) {
  const days = stripDays(perDay, now);
  return (
    <div className="week-cal" aria-hidden="true">
      {days.map((d) => (
        <span key={`h${d.key}`} className="wc-head">
          {d.letter}
        </span>
      ))}
      {days.map((d) => (
        <span
          key={d.key}
          className={`wc ${d.count > 0 ? `heat-${heatStep(d.count)}` : 'is-none'}${d.isToday ? ' is-today' : ''}${d.isToday && fillToday && d.count > 0 ? ' is-filling' : ''}`}
        />
      ))}
    </div>
  );
}

/** "Studied on 5 of the last 7 days." for Done's strip. */
export const stripText = (perDay: ReadonlyMap<string, number>, now: Date) => `Studied on ${daysStudiedIn(perDay, now, 7)} of the last 7 days.`;

/** A 10px capsule (plan §2, §5): the progress colour inside a progress-coloured border. */
function XpMeter({ fraction }: { fraction: number }) {
  return (
    <div className="meter is-xp" aria-hidden="true">
      <span className="m-fill" style={{ width: `${(Math.max(0, Math.min(1, fraction)) * 100).toFixed(1)}%` }} />
    </div>
  );
}

/**
 * The You tile on Progress (plan §2, §4, D75, D79): the 56px rank badge, the rank as the heading, "Level 5, 1,240 XP",
 * the XP meter, what's left to the next level, then the streak. R-E: Today has its own Streak and Goal + rank tiles.
 */
export function YouTile({ xp, perDay, now }: { xp: number; perDay: ReadonlyMap<string, number>; now: Date }) {
  const info = levelOf(xp);
  return (
    <section className="tile you" aria-labelledby="you-title">
      <div className="you-head">
        <RankIcon rank={info.rank} size={56} />
        <div className="you-id">
          <h2 className="you-rank" id="you-title">
            {info.rank}
          </h2>
          <p className="t-secondary">{levelLine(info)}</p>
        </div>
      </div>
      <XpMeter fraction={info.into / info.need} />
      <p className="you-next">{nextLine(info)}</p>
      {xp === 0 && <p className="you-next">Each card you write earns 15{NBSP}XP.</p>}
      <StreakLines perDay={perDay} now={now} />
    </section>
  );
}

/**
 * Today's Streak tile (R-E §1, D131): the streak line is the heading ("12 days in a row", or how to start one), the
 * best under it, then Done's strip of the last 7 days ending today, with Done's sentence for screen readers. At every
 * width the tile is its own height (D164: on desktop it tops the You stack beside Study). No controls.
 */
export function StreakTile({ perDay, now }: { perDay: ReadonlyMap<string, number>; now: Date }) {
  const { current, best } = streakOf(perDay, now);
  return (
    <section className="tile streak-tile" aria-labelledby="streak-title">
      <div className="st-head">
        <h2 className="tile-title" id="streak-title">
          {current > 0 ? `${plural(current, 'day')} in a row` : 'Review a card to start a streak.'}
        </h2>
        {best >= 1 && <p className="t-secondary st-best">Best: {plural(best, 'day')}</p>}
      </div>
      <DayStrip perDay={perDay} now={now} />
      <p className="sr-only">{stripText(perDay, now)}</p>
    </section>
  );
}

/** Today's goal ring (D89, R-E): 40px, the progress colour on the Rules track, no Nigi. It says its words itself. */
function GoalRing40({ xp, goal }: { xp: number; goal: number }) {
  const r = 18.5;
  const c = 2 * Math.PI * r;
  const k = Math.min(1, xp / goal);
  return (
    <span className="tg-ring" role="img" aria-label={`Daily goal: ${goalLabel(xp, goal)}`}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle className="t" cx="20" cy="20" r={r} />
        {k > 0 && <circle className="f" cx="20" cy="20" r={r} strokeDasharray={`${(c * k).toFixed(1)} ${c.toFixed(1)}`} />}
      </svg>
    </span>
  );
}

/**
 * Today's Goal + rank tile (R-E §1, D162 Q1 = B): one link to Progress (the 32px badge, the rank as the heading, its
 * level line, "See progress" for screen readers, a chevron), then, with a daily goal, the 40px ring beside "Daily
 * goal" and today's XP toward it (D89: read only). At 0 XP, how the first XP comes.
 */
export function GoalRankTile({ xp, goal, todayXp }: { xp: number; goal: number | null; todayXp: number }) {
  const info = levelOf(xp);
  return (
    <section className="tile goal-rank" aria-labelledby="rank-title">
      <Link className="rank-row" to="/progress">
        <span className="rr-badge">
          <RankIcon rank={info.rank} size={32} />
        </span>
        {/* Spaces between the pieces, so the link's name reads "Yellowtail Level 17, 3,240 XP See progress". */}
        <div className="rr-text">
          <h2 className="rr-name" id="rank-title">
            {info.rank}
          </h2>{' '}
          <span className="rr-level">{levelLine(info)}</span> <span className="sr-only">See progress</span>
        </div>
        <Chevron />
      </Link>
      {goal !== null && (
        <div className="today-goal">
          <GoalRing40 xp={todayXp} goal={goal} />
          {/* The ring says these words; shown once to the eye, read once by its label. */}
          <p className="tg-text" aria-hidden="true">
            <span className="tg-label">Daily goal</span>
            <span className="tg-num">{goalLabel(todayXp, goal)}</span>
          </p>
        </div>
      )}
      {xp === 0 && <p className="tg-earn">Each card you write earns 15{NBSP}XP.</p>}
    </section>
  );
}

/**
 * Progress's Ranks tile (D80, rank-badges-plan.md "Chief's settlements"): all ten ranks in order, each a
 * 56px badge, the name and the level it starts at. Reached ranks in full, the current one adds "You're
 * here", ranks ahead are silhouettes with their name and level in ink-2. No accent. Each row's words
 * are said once, by its sr-only line.
 */
export function RankLadder({ xp }: { xp: number }) {
  const current = rankIndex(levelOf(xp).rank);
  return (
    <section className="tile ranks" aria-labelledby="ranks-title">
      <h2 className="tile-title" id="ranks-title">
        Ranks
      </h2>
      <ol className="rank-ladder">
        {RANKS.map((rank, i) => {
          const where = i < current ? 'reached' : i === current ? 'current rank' : 'not yet';
          return (
            <li key={rank} className={i === current ? 'is-current' : i > current ? 'is-ahead' : undefined}>
              <RankIcon rank={rank} size={56} locked={i > current} />
              <span className="rl-text" aria-hidden="true">
                <span className="rl-name">{rank}</span>
                <span className="rl-sub">
                  <span className="rl-level">Level {rankStart(rank)}</span>
                  {i === current && <span className="rl-here">You're here</span>}
                </span>
              </span>
              <span className="sr-only">{`${rank}, level ${rankStart(rank)}, ${where}`}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * The stage bar (R-D1, D150; replaces D74's New / Learning / Solid): Mature, Young, Learning, Relearning, New, left
 * to right, each part sized by its count (at least 4px on a row, 6px on the cover, round1.css §5), empty parts left
 * out. Set-aside cards aren't in the counts. No active cards: no bar. aria-hidden: the words sit beside it.
 */
export function StageMeter({ counts, size }: { counts: StageCounts; size: 'row' | 'cover' }) {
  if (stageTotal(counts) === 0) return null;
  const parts = STAGE_ORDER.filter((k) => counts[k] > 0);
  return (
    <span className={`meter is-stages is-${size}`} aria-hidden="true">
      {parts.map((k) => (
        <span key={k} className={`is-${k}`} style={{ flexGrow: counts[k] }} />
      ))}
    </span>
  );
}

/** "84 cards reviewed, 12 added" (D50's numbers); a zero part is left out. */
export function weekLine(reviewed: number, added: number): string {
  if (reviewed > 0 && added > 0) return `${cards(reviewed)} reviewed, ${added}${NBSP}added`;
  if (reviewed > 0) return `${cards(reviewed)} reviewed`;
  return `${cards(added)} added`;
}

/** D71: the line's "reviewed" is the bars added up, so the two can never disagree. */
export function WeekTile({ perDay, now, added }: { perDay: ReadonlyMap<string, number>; now: Date; added: number }) {
  const days = lastDays(perDay, now, 7);
  const reviewed = days.reduce((sum, d) => sum + d.count, 0);
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <section className="tile week" aria-labelledby="week-title">
      <h2 className="tile-title" id="week-title">
        Last 7 days
      </h2>
      <p className="week-line">{weekLine(reviewed, added)}</p>
      <div className="bars" aria-hidden="true">
        {days.map((d) => (
          <div key={d.key} className="bar-col">
            <div className="bar-plot">
              {d.count > 0 && (
                <div className="bar-fill" style={{ height: `${(d.count / max) * 100}%` }}>
                  <span className="bar-n">{d.count}</span>
                </div>
              )}
            </div>
            <span className={d.isToday ? 'bar-day is-today' : 'bar-day'}>{d.isToday ? 'Today' : format(dateOfKey(d.key), 'EEE')}</span>
          </div>
        ))}
      </div>
      <ul className="sr-only">
        {days.map((d) => (
          <li key={d.key}>
            {d.isToday ? 'Today' : format(dateOfKey(d.key), 'EEEE')}: {d.count > 0 ? `${cards(d.count)} reviewed` : 'none'}
          </li>
        ))}
      </ul>
    </section>
  );
}

export interface DeckRow {
  deck: Deck;
  count: number;
  due: number;
  testDay: string | null;
  /** R-D1: over cards not set aside; `aside` counts the rest (stages + aside = count). */
  stages: StageCounts;
  aside: number;
}

/**
 * The deck list's ruled rows (Today's Decks tile and the Decks tab). `stages` (the Decks tab, pass 2 O2)
 * writes the stage counts into the sub line: "12 cards: 3 mature, 3 young, 2 learning, 1 relearning, 3 new"
 * (R-D1, D150), after the test day when a test is ahead: "Test Nov 18. 35 cards: 30 young, 5 new" (UI-CRIT-7 c,
 * D78). Only non-zero parts; it wraps. Set-aside cards aren't in the bar, so the line ends ", 1 set aside" (D133's
 * withAside) and its numbers add up to the card count. Today says the same words to screen readers only.
 * R-H §5.4 (D194): `toStats` (Progress's "Where your cards are now") is the stage words without the test day, each
 * row opening the deck's Stats, with no due column; `describedBy` names the tile's line that says where rows go.
 */
export function DeckRows({
  rows,
  stages: withStages = false,
  toStats = false,
  describedBy,
}: {
  rows: readonly DeckRow[];
  stages?: boolean;
  toStats?: boolean;
  describedBy?: string;
}) {
  return (
    <ul className="decks">
      {rows.map(({ deck, count, due, testDay, stages, aside }) => {
        const spelled = (withStages || toStats) && count > 0;
        const words = stageParts(stages, aside);
        const day = testDay && !toStats ? `${testDay}. ` : '';
        return (
          <li key={deck.id}>
            <Link
              className={toStats ? 'deck no-due' : 'deck'}
              to={toStats ? `/deck/${deck.id}/stats` : `/deck/${deck.id}`}
              style={deckStyle(deck.colour)}
              aria-describedby={describedBy}
            >
              <span className="swatch" aria-hidden="true" />
              <span>
                <span className="name">{deck.name}</span>{' '}
                <span className="sub">{spelled ? `${day}${cards(count)}: ${words}` : (testDay ?? (count === 0 ? 'No cards yet' : cards(count)))}</span>
                {count > 0 && (
                  <>
                    <StageMeter counts={stages} size="row" />
                    {!spelled && <span className="sr-only">, {words}</span>}
                  </>
                )}
              </span>
              {!toStats && <span className={due > 0 ? 'due' : 'due is-none'}>{due > 0 ? `${due}\u00A0due` : ''}</span>}
              <Chevron />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
