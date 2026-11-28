// R-D1 (D149, D150; mockups/r-d1-plan.md §4): the info sheet's body, ReviewMenu's third view, opened from the label
// row's (i). It only reads: opening it reveals, rates and saves nothing (Review's [role=dialog] check and `inert`
// block Space and 1–4 while it's open). The stage line, the Missed block when flagged, the facts, then "What the
// labels mean", closed each time the sheet opens (the view mounts afresh). R-D2: the legend is StageLegend, shared with
// the Stats page.
import { MissedFlag, StageLegend } from '../components/StageBadge';
import type { Card } from '../lib/db';
import { MISSED_LINE, STAGE_LINE, gapText, lastReviewText, nextReviewText } from '../lib/stageCopy';
import type { Stage } from '../lib/stages';

export interface CardInfoFacts {
  stage: Stage;
  missed: boolean;
  card: Pick<Card, 'state' | 'scheduledDays' | 'dueAt' | 'lastReviewAt' | 'suspendedAt'>;
  now: Date;
}

export function CardInfo({ info }: { info: CardInfoFacts }) {
  const { stage, missed, card, now } = info;
  const gap = gapText(card);
  return (
    <div className="card-info">
      <p className="info-line">{STAGE_LINE[stage]}</p>
      {missed && (
        <div className="info-missed">
          <MissedFlag />
          <p className="info-line">{MISSED_LINE}</p>
        </div>
      )}
      <dl className="info-facts">
        <div>
          <dt>Last review</dt>
          <dd>{lastReviewText(card, now)}</dd>
        </div>
        {gap !== null && (
          <div>
            <dt>Gap set last time</dt>
            <dd>{gap}</dd>
          </div>
        )}
        <div>
          <dt>Next review</dt>
          <dd>{nextReviewText(card, now)}</dd>
        </div>
      </dl>
      <StageLegend className="info-legend" id="stage-legend" thisStage={stage} />
    </div>
  );
}
