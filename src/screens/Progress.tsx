// Progress (D66, D67, plan §6; round 1 plan §4): the You tile (rank, level, XP and the streak), a
// heatmap of days studied (StudyHeatmap), the totals since you started, the last 7 days, and the ten ranks (D80). All counted from saved reviews and cards; nothing new is stored.
// No filled button here: nothing on this screen is an action.
// R-H §5.4 (D194): one grid from 48em, You and Days studied across the column (so a laptop shows at least as many weeks
// as a phone), Since you started beside Last 7 days, then "Where your cards are now": each deck's stage bar and words
// (the Decks tab's), opening that deck's Stats. Effort stays in the tiles above; what a deck's cards are doing is per
// deck, never added up.
import { useMemo, useRef } from 'react';
import { useNow, useReviewHistory, useSnapshot } from '../app/hooks';
import { StudyHeatmap } from '../components/StudyHeatmap';
import { DeckRows, RankLadder, WeekTile, YouTile } from '../components/Tiles';
import { stageRowsOf } from '../lib/deckRows';
import { cardsPerDay, totalsOf } from '../lib/progress';
import { lastSevenDays } from '../lib/today';
import { xpOf } from '../lib/xp';
import { useArrivalFocus } from './useArrivalFocus';
import { useTitle } from './useTitle';

export function Progress() {
  useTitle('Progress');
  const now = useNow();
  const snap = useSnapshot(now);
  const history = useReviewHistory();
  const heading = useRef<HTMLHeadingElement>(null);
  useArrivalFocus(heading, snap !== undefined && history !== undefined);
  const perDay = useMemo(() => cardsPerDay(history ?? []), [history]);
  // xpOf walks every card and review: only again when they change, not on every minute tick.
  const xp = useMemo(() => (snap && history ? xpOf(snap.cards, history, snap.notes).total : 0), [snap, history]);

  if (!snap || !history) return <div className="booting" aria-busy="true" />;
  const totals = totalsOf(perDay, snap.cards);
  const week = lastSevenDays(snap.cards, snap.recentReviews, now);
  const decks = stageRowsOf(snap, now);

  return (
    <main className="tiles-page progress-page">
      <header className="page-head">
        <h1 ref={heading} tabIndex={-1}>
          Progress
        </h1>
      </header>
      {/* Phone and DOM order: You, Days studied, Since you started, Last 7 days, Where your cards are now. From 48em
          (R-H §5.4) one grid: You and Days studied full width, then Since you started beside Last 7 days, then the decks. */}
      <div className="progress-grid">
        <div className="g-streak">
          <YouTile xp={xp} perDay={perDay} now={now} />
        </div>

        <section className="tile g-cal" aria-labelledby="cal-title">
          <h2 className="tile-title" id="cal-title">
            Days studied
          </h2>
          <StudyHeatmap perDay={perDay} now={now} />
        </section>

        <section className="tile totals g-totals" aria-labelledby="totals-title">
          <h2 className="tile-title" id="totals-title">
            Since you started
          </h2>
          <dl className="totals-list">
            <div>
              <dt>Days studied</dt>
              <dd>{totals.daysStudied}</dd>
            </div>
            <div>
              <dt>Cards reviewed</dt>
              <dd>{totals.cardsReviewed}</dd>
            </div>
            <div>
              <dt>Cards made</dt>
              <dd>{totals.cardsMade}</dd>
            </div>
          </dl>
        </section>

        {(week.added > 0 || week.reviewed > 0) && (
          <div className="g-week">
            <WeekTile perDay={perDay} now={now} added={week.added} />
          </div>
        )}

        {/* R-H §5.4: each deck with cards, the Decks tab's stage words and bar, no due count; none: no tile. */}
        {decks.length > 0 && (
          <section className="tile g-decks" aria-labelledby="where-title">
            <div className="tile-head is-bare is-stacked">
              <h2 className="tile-title" id="where-title">
                Where your cards are now
              </h2>
              <p className="t-secondary" id="where-sub">
                Tap a deck to see its stats.
              </p>
            </div>
            <DeckRows rows={decks} toStats describedBy="where-sub" />
          </section>
        )}
      </div>
      {/* D80: the ten ranks under the grid, full width; two columns inside the tile from 48em. */}
      <div className="g-ranks">
        <RankLadder xp={xp} />
      </div>
    </main>
  );
}
