// Progress (D66, D67, plan §6; round 1 plan §4): the You tile (rank, level, XP and the streak), a
// heatmap of days studied (StudyHeatmap), the totals since you started, the last 7 days, and the ten ranks (D80). All counted from saved reviews and cards; nothing new is stored.
// No filled button here: nothing on this screen is an action.
import { useMemo, useRef } from 'react';
import { useNow, useReviewHistory, useSnapshot } from '../app/hooks';
import { StudyHeatmap } from '../components/StudyHeatmap';
import { RankLadder, WeekTile, YouTile } from '../components/Tiles';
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
  const xp = useMemo(() => (snap && history ? xpOf(snap.cards, history).total : 0), [snap, history]);

  if (!snap || !history) return <div className="booting" aria-busy="true" />;
  const totals = totalsOf(perDay, snap.cards);
  const week = lastSevenDays(snap.cards, snap.recentReviews, now);

  return (
    <main className="tiles-page progress-page">
      <header className="page-head">
        <h1 ref={heading} tabIndex={-1}>
          Progress
        </h1>
      </header>
      {/* Pass 2 C3: phone and DOM order You, Days studied, Since you started, Last 7 days. From 64em,
          two rails whose content sets their heights; below that the rails don't draw a box. */}
      <div className="progress-grid">
        <div className="p-rail">
          <div className="g-streak">
            <YouTile xp={xp} perDay={perDay} now={now} onToday={false} />
          </div>

          <section className="tile g-cal" aria-labelledby="cal-title">
            <h2 className="tile-title" id="cal-title">
              Days studied
            </h2>
            <StudyHeatmap perDay={perDay} now={now} />
          </section>
        </div>

        <div className="p-rail">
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
        </div>
      </div>
      {/* D80: the ten ranks under the grid, full width; two columns inside the tile from 48em. */}
      <div className="g-ranks">
        <RankLadder xp={xp} />
      </div>
    </main>
  );
}
