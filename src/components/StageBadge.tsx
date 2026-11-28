// R-D1 (D150; mockups/r-d1-plan.md §2, §3, §5): the stage swatch, the review's label row and the deck cover's key.
// Every fill is a small piece of the deck bar (round1.css §5b): solid, mid, light, striped or empty, with the
// meter's 1.5px progress edge, and the stage's word is always shown beside it. No text ever sits on a fill.
import { useState, type Ref } from 'react';
import { NBSP } from '../lib/copy';
import { LEGEND_LINE, LEGEND_MISSED, LEGEND_TOGGLE, THIS_CARD } from '../lib/stageCopy';
import { STAGE_ORDER, STAGE_WORD, type Stage, type StageCounts } from '../lib/stages';
import { ChevronDown, InfoIcon } from './Icons';

/** A 16×10 piece of the bar in the stage's fill. Decorative: the word is beside it. */
export function StageSwatch({ stage }: { stage: Stage }) {
  return <span className={`stage-sw is-${stage}`} aria-hidden="true" />;
}

/** The (i) button's name: "About Relearning", or "About Relearning and Missed last time". */
export function infoLabel(stage: Stage, missed: boolean): string {
  return `About ${STAGE_WORD[stage]}${missed ? ' and Missed last time' : ''}`;
}

/** The red disc with "!" and "Missed last time" (no outline). Screen readers hear ", Missed last time". */
export function MissedFlag() {
  return (
    <span className="missed">
      <span className="sr-only">, </span>
      <span className="missed-disc" aria-hidden="true">
        !
      </span>
      Missed last time
    </span>
  );
}

/**
 * The label row, first in the card's body above the question, the same before and after Show answer: the stage
 * pill (a plain span, not a button), Missed last time when flagged, then (i), which opens the info sheet. Missed and
 * (i) wrap together, so (i) never sits alone on a line.
 */
export function StageRow({ stage, missed, open, onInfo, infoRef }: { stage: Stage; missed: boolean; open: boolean; onInfo: () => void; infoRef: Ref<HTMLButtonElement> }) {
  return (
    <p className="stage-row">
      <span className="stage-pill">
        <StageSwatch stage={stage} />
        {STAGE_WORD[stage]}
      </span>
      <span className="stage-tail">
        {missed && <MissedFlag />}
        <button className="stage-info" type="button" ref={infoRef} aria-label={infoLabel(stage, missed)} aria-haspopup="dialog" aria-expanded={open} onClick={onInfo}>
          <span className="info-ring">
            <InfoIcon />
          </span>
        </button>
      </span>
    </p>
  );
}

/**
 * The deck cover's key (§5): "[▭] 3 mature" for each stage with cards, in the bar's order, wrapping, in the secondary
 * ink. Commas only for screen readers. Nothing when no card is active.
 */
export function StageKey({ counts }: { counts: StageCounts }) {
  const parts = STAGE_ORDER.filter((s) => counts[s] > 0);
  if (parts.length === 0) return null;
  return (
    <p className="t-secondary stage-key">
      {parts.map((s, i) => (
        <span key={s} className="stage-key-item">
          {i > 0 && <span className="sr-only">, </span>}
          <StageSwatch stage={s} />
          {counts[s]}
          {NBSP}
          {s}
        </span>
      ))}
    </p>
  );
}

/**
 * R-D1 §4's legend, "What the labels mean": a text button (ChevronDown, aria-expanded), closed each time it mounts,
 * then one row per stage in the bar's order (swatch, word, line) and the Missed line. The info sheet passes the card's
 * own stage ("This card" ends its row); R-D2's Stats page (§C3) shows it without.
 */
export function StageLegend({ id, className, thisStage }: { id: string; className?: string; thisStage?: Stage }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <button className="btn-text legend-toggle" type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((v) => !v)}>
        {LEGEND_TOGGLE}
        <ChevronDown />
      </button>
      {open && (
        <div id={id}>
          <ul className="legend-rows">
            {STAGE_ORDER.map((s) => (
              <li key={s} className={s === thisStage ? 'is-this' : undefined}>
                <StageSwatch stage={s} />
                <span className="legend-text">
                  <span className="legend-word">{STAGE_WORD[s]}</span> <span className="legend-line">{LEGEND_LINE[s]}</span>
                  {s === thisStage && (
                    <>
                      {' '}
                      <span className="legend-this">{THIS_CARD}</span>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="legend-missed">{LEGEND_MISSED}</p>
        </div>
      )}
    </div>
  );
}
