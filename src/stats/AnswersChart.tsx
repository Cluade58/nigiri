// R-D2 §C6 (D159; recharts 3.11.0, in the Stats chunk only): answers over time. Stacked columns, Again at the baseline,
// then Hard, Good and Easy, in ink steps (grades.ts), with a 2px tile gap between segments and every mark's 1.5px ink
// edge; no tooltip, legend, gradient, dashed line or animation. The SVG is aria-hidden and takes no pointer events:
// behind it, one native radio per column, full plot height, picks a day or week (tap, drag to scrub, arrows), and a
// fixed readout under the plot says its dates and exact counts, with Earlier and Later as the equal-size alternative.
// Show as a table gives the same numbers as rows. The SVG's wrapper is also inert (QA-21A D1): recharts draws through
// React portals, and Chrome makes an SVG group with React's focus listeners a Tab stop. Only a person's change of the
// column is announced, by one hidden live line (D160(3)); the readout's visible lines aren't live.
import { Fragment, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';
import type { BarShapeProps } from 'recharts/types/cartesian/Bar';
import { WIDE, useMediaQuery } from '../app/hooks';
import { BackIcon, ChevronDown, ForwardIcon } from '../components/Icons';
import { answersIn, type ByButton, type RangeDays } from '../lib/stats';
import { TZ_LINE, answersWord, lineText, tableCaption, type Pieces, type ReadoutLine } from './copy';
import { GRADES, GRADE_EDGE, GRADE_FILL, GRADE_WORD, type GradeKey } from './grades';

/** One column: a day (7 and 30 days) or a Monday week (90 days). */
export interface ChartSlot {
  key: string;
  /** The radio's name: "Tuesday, November 25", "Today", "Week of November 17", "This week". */
  name: string;
  /** The readout's first line: "Tue, Nov 25", "Today so far", "Nov 17 to 23", "This week so far, Nov 23 to 28". */
  readout: ReadoutLine;
  /** The table's row, in pieces: "Tue, Nov 25", "Today (so far)", "This week (so far), Nov 23 to 28". */
  row: Pieces;
  /** The axis label, or '' for none. */
  tick: string;
  /** Today or this week: its axis label in ink, 600. */
  strong: boolean;
  byButton: ByButton;
}

/** The 12×12 grade swatch (C6 fill, 1.5px ink edge). */
export function GradeSwatch({ grade }: { grade: (typeof GRADES)[number] }) {
  return (
    <span
      aria-hidden="true"
      className="tw:inline-block tw:size-3 tw:shrink-0 tw:rounded-[2px]"
      style={{ background: GRADE_FILL[grade], boxShadow: `inset 0 0 0 1.5px ${GRADE_EDGE}` }}
    />
  );
}

const AXIS = 20;
const GAP = 2;

/** The next 1, 2 or 5 × 10ⁿ at or above `max`. */
export function niceTop(max: number): number {
  let p = 1;
  while (p * 10 <= max) p *= 10;
  for (const m of [1, 2, 5, 10]) if (m * p >= max) return m * p;
  return 10 * p;
}

type Row = Record<GradeKey, number> & { i: number; total: number };

/** A segment: inset 1.5px ink edge, 2px radius, a 2px tile gap under it when a segment sits below. */
function gradeShape(g: GradeKey) {
  const lower = GRADES.slice(0, GRADES.indexOf(g));
  return function GradeRect(props: BarShapeProps): ReactElement {
    const { x, y, width, height } = props;
    const row = props.payload as Row | undefined;
    if (!row || row[g] <= 0 || !(height > 0)) return <g />;
    const h = lower.some((k) => row[k] > 0) ? height - GAP : height;
    if (h <= 1.5) return <rect x={x} y={y} width={width} height={Math.max(h, 1)} style={{ fill: GRADE_EDGE }} />;
    return <rect x={x + 0.75} y={y + 0.75} width={Math.max(0, width - 1.5)} height={h - 1.5} rx={2} style={{ fill: GRADE_FILL[g], stroke: GRADE_EDGE, strokeWidth: 1.5 }} />;
  };
}
const SHAPES: Record<GradeKey, (p: BarShapeProps) => ReactElement> = { again: gradeShape('again'), hard: gradeShape('hard'), good: gradeShape('good'), easy: gradeShape('easy') };

/** A segment with answers is never thinner than its edge and gap; a stack grows rather than hide one. */
const minHeight = (v: unknown) => (typeof v === 'number' && v > 0 ? 5 : 0);

/** D161(1): a date label's pieces as no-wrap spans with a space between them; a line breaks only at those spaces. */
function PieceSpans({ pieces }: { pieces: Pieces }) {
  return (
    <>
      {pieces.map((piece, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="tw:whitespace-nowrap">{piece}</span>
        </Fragment>
      ))}
    </>
  );
}

/** The readout's second line as words: "6 answers: 1 Again, 0 Hard, 4 Good, 1 Easy", or "No answers". */
const countsText = (b: Readonly<ByButton>): string =>
  answersWord(b) + (answersIn(b) > 0 ? `: ${GRADES.map((g, i) => `${b[i]} ${GRADE_WORD[g]}`).join(', ')}` : '');

/**
 * D159(4), D160(5): the table's box scrolls sideways only when the table is wider than it (200% text). Only then is it
 * a named region and a Tab stop, so a keyboard can scroll it; while the table fits it is neither. A ResizeObserver on
 * the box and the table follows width and text-size changes. D161(2): more than 1px wider, so a rounding difference
 * never makes a fitting table a Tab stop.
 */
function TableBox({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const check = () => setWide(el.scrollWidth - el.clientWidth > 1);
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="tw:overflow-x-auto" {...(wide ? { role: 'region', tabIndex: 0, 'aria-labelledby': labelledBy } : {})}>
      {children}
    </div>
  );
}

export function AnswersChart({ days, slots }: { days: RangeDays; slots: ChartSlot[] }) {
  const wide = useMediaQuery(WIDE);
  const plotH = wide ? 200 : 160;
  const topM = days === 7 ? 22 : 10;
  const yW = days === 7 ? 0 : 32;
  const height = topM + plotH + AXIS;
  const unit = days === 90 ? 'week' : 'day';
  const n = slots.length;
  const uid = useId();

  const wrap = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The selected column: the last (today, this week) until the person picks another.
  const [sel, setSel] = useState(n - 1);
  const at = Math.min(Math.max(sel, 0), n - 1);
  const [table, setTable] = useState(false);
  // The hidden live line: empty on mount and after a re-read; set only when the person changes the column.
  const [said, setSaid] = useState('');

  const totals = slots.map((s) => answersIn(s.byButton));
  const max = Math.max(0, ...totals);
  const top = days === 7 ? Math.max(1, max) : niceTop(max);
  const half = top / 2;
  const ticks = Number.isInteger(half) && half > 0 ? [0, half, top] : [0, top];
  const data: Row[] = slots.map((s, i) => ({ i, again: s.byButton[0], hard: s.byButton[1], good: s.byButton[2], easy: s.byButton[3], total: totals[i] }));
  const plotW = Math.max(0, width - yW);
  const band = n > 0 ? plotW / n : 0;
  const barW = Math.min(24, band * 0.7);

  const clamp = (i: number) => Math.min(Math.max(i, 0), n - 1);
  const choose = (i: number) => setSel(clamp(i));
  /** A person's pick (a tap, an arrow, the end of a drag, Earlier or Later): select it and say it. */
  const pick = (i: number) => {
    const k = clamp(i);
    setSel(k);
    const slot = slots[k];
    if (slot) setSaid(`${lineText(slot.readout)}. ${countsText(slot.byButton)}`);
  };
  const focusSlot = (i: number) => strip.current?.querySelectorAll<HTMLInputElement>('input')[i]?.focus();

  // Arrows move one column and stop at the ends (a native radio group would wrap around).
  const onKeyDown = (e: KeyboardEvent) => {
    let j: number;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = at - 1;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = at + 1;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = n - 1;
    else return;
    e.preventDefault();
    const k = clamp(j);
    if (k !== at) pick(k);
    focusSlot(k);
  };
  // Drag to scrub (as the heatmap): past a 6px threshold the strip captures the pointer; vertical scrolling stays.
  const drag = useRef<{ id: number; x: number; on: boolean; i?: number } | null>(null);
  const indexAt = (clientX: number) => {
    const r = strip.current!.getBoundingClientRect();
    return Math.floor(((clientX - r.left) / r.width) * n);
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    drag.current = { id: e.pointerId, x: e.clientX, on: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.on) {
      if (Math.abs(e.clientX - d.x) < 6) return;
      d.on = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    d.i = clamp(indexAt(e.clientX));
    choose(d.i);
  };
  // A scrub is said once, where it ends (a tap is said by the radio's change).
  const endDrag = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.on && d.i !== undefined) pick(d.i);
  };

  const s = slots[at];
  // Axis labels from the right: one that would touch the label after it is left out (a 320px phone's 30 days, where
  // "Nov 21" would run into "Today"). Widths are estimated for 13px text.
  const shownTicks = new Set<number>();
  let edge = Infinity;
  for (let i = n - 1; i >= 0; i--) {
    const label = slots[i].tick;
    if (!label) continue;
    const w = label.length * (slots[i].strong ? 7.8 : 7.2);
    const right = i === n - 1 && days !== 7 ? plotW : (i + 0.5) * band + w / 2;
    if (right > edge - 6) continue;
    shownTicks.add(i);
    edge = right - w;
  }
  const tick = (props: { x?: number | string; y?: number | string; payload?: { value: number } }) => {
    const i = Number(props.payload?.value ?? 0);
    const slot = slots[i];
    if (!slot?.tick || !shownTicks.has(i)) return <g />;
    const x = Number(props.x ?? 0);
    // The last label ends at the plot's right edge, so "This week" and "Today" never run off it. The baseline sits 16px
    // under the plot, clear of the 3px marker and with room for descenders in the 20px band.
    const end = i === n - 1 && days !== 7;
    return (
      <text
        x={end ? x + band / 2 : x}
        y={topM + plotH + 16}
        textAnchor={end ? 'end' : 'middle'}
        style={{ fontSize: 13, fill: slot.strong ? 'var(--ink)' : 'var(--ink-2)', fontWeight: slot.strong ? 600 : 400, fontVariantNumeric: 'tabular-nums' }}
      >
        {slot.tick}
      </text>
    );
  };
  // 7 days: each column's total on its cap, drawn by its top segment (a stack's height is the segments' own).
  const cap = (g: GradeKey) => (props: { x?: number | string; y?: number | string; width?: number | string; index?: number }) => {
    const row = data[props.index ?? 0];
    const total = row?.total ?? 0;
    if (!total || GRADES.slice(GRADES.indexOf(g) + 1).some((k) => row[k] > 0) || row[g] <= 0) return <g />;
    return (
      <text
        x={Number(props.x ?? 0) + Number(props.width ?? 0) / 2}
        y={Number(props.y ?? 0) - 6}
        textAnchor="middle"
        style={{ fontSize: 13, fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}
      >
        {total}
      </text>
    );
  };

  const word = unit === 'week' ? 'week' : 'day';
  return (
    <>
      <div ref={wrap} className="tw:relative tw:w-full" style={{ height }}>
        {/* The pickers sit behind the chart: the SVG on top takes no pointer events. */}
        <fieldset className="tw:absolute" style={{ left: yW, top: topM, width: plotW, height: plotH + AXIS }} aria-describedby={`${uid}-desc`}>
          <legend className="sr-only">{unit === 'week' ? 'Pick a week' : 'Pick a day'}</legend>
          <div
            ref={strip}
            className="tw:flex tw:h-full tw:touch-pan-y tw:select-none"
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {slots.map((slot, i) => (
              <label key={slot.key} className="tw:relative tw:h-full tw:min-w-0 tw:flex-1 tw:cursor-pointer">
                {i === at && (
                  <>
                    <span aria-hidden="true" className="tw:pointer-events-none tw:absolute tw:inset-x-0 tw:top-0 tw:bg-rule" style={{ height: plotH }} />
                    <span
                      aria-hidden="true"
                      className="tw:pointer-events-none tw:absolute tw:left-1/2 tw:-translate-x-1/2 tw:rounded-[1px] tw:bg-ink"
                      style={{ top: plotH + 2, width: Math.max(barW, 4), height: 3 }}
                    />
                  </>
                )}
                {/* D161(4): the radio, and so its focus ring, covers the plot only, as the band does: the ring never
                    crosses an axis label. A tap under the plot still picks the column (the label holds the radio). */}
                <input
                  className="pick-input tw:absolute tw:inset-x-0 tw:top-0 tw:z-[1] tw:m-0 tw:cursor-pointer tw:appearance-none tw:bg-transparent"
                  style={{ height: plotH }}
                  type="radio"
                  name={`${uid}-pick`}
                  checked={i === at}
                  onChange={() => pick(i)}
                />
                <span className="sr-only">{slot.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p id={`${uid}-desc`} className="sr-only">
          Columns stack Again at the bottom, then Hard, Good and Easy.
        </p>
        {width > 0 && (
          <div aria-hidden="true" inert className="tw:pointer-events-none tw:absolute tw:inset-0">
            <BarChart
              width={width}
              height={height}
              data={data}
              margin={{ top: topM, right: 0, bottom: 0, left: 0 }}
              // recharts takes the category gap on each side of a column: 15% a side leaves the plan's 70% column.
              barCategoryGap="15%"
              maxBarSize={24}
              accessibilityLayer={false}
            >
              {days !== 7 && <CartesianGrid vertical={false} stroke="var(--rule)" strokeWidth={1} />}
              <XAxis dataKey="i" type="category" interval={0} height={AXIS} tickLine={false} axisLine={{ stroke: 'var(--rule)', strokeWidth: 1 }} tick={tick} />
              {days === 7 ? (
                <YAxis hide domain={[0, top]} />
              ) : (
                <YAxis
                  width={yW}
                  domain={[0, top]}
                  ticks={ticks}
                  interval={0}
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 13, fill: 'var(--ink-2)', style: { fontVariantNumeric: 'tabular-nums' } }}
                />
              )}
              {GRADES.map((g) => (
                <Bar key={g} dataKey={g} stackId="answers" isAnimationActive={false} shape={SHAPES[g]} minPointSize={minHeight}>
                  {days === 7 && <LabelList dataKey={g} content={cap(g)} />}
                </Bar>
              ))}
            </BarChart>
          </div>
        )}
      </div>

      {/* The readout, fixed under the plot: the dates on line 1 with Earlier and Later, the counts on line 2. */}
      <div className="tw:grid tw:grid-cols-[minmax(0,1fr)_auto] tw:items-start tw:gap-x-2">
        <div data-readout="" className="tw:flex tw:min-h-12 tw:min-w-0 tw:flex-col tw:justify-center">
          <p className="tw:text-[17px] tw:font-semibold tw:leading-snug">
            {s.readout.lead}
            {/* The date label stays on one line (D160(6)): as an inline block it moves to the next line whole, and
                wraps inside only when it's wider than the line itself (200% text on a phone), and then only between
                its pieces (D161(1)): "Aug 31" | "to Sep 6", never "Aug 31 to Sep" | "6". */}
            {s.readout.pieces.length > 0 && (
              <span className="tw:inline-block">
                <PieceSpans pieces={s.readout.pieces} />
              </span>
            )}
          </p>
          <p className="tw:text-[15px] tw:leading-snug tw:[overflow-wrap:anywhere]">
            {answersWord(s.byButton)}
            {answersIn(s.byButton) > 0 && (
              <>
                {': '}
                {GRADES.map((g, i) => (
                  <span key={g}>
                    {/* Each count keeps its swatch and word together; lines break between them. */}
                    <span className="tw:whitespace-nowrap">
                      <GradeSwatch grade={g} /> {s.byButton[i]} {GRADE_WORD[g]}
                    </span>
                    {i < GRADES.length - 1 ? ', ' : ''}
                  </span>
                ))}
              </>
            )}
          </p>
        </div>
        <div className="tw:-mr-3 tw:flex">
          <button className="btn-icon" type="button" aria-label={`Earlier ${word}`} disabled={at === 0} onClick={() => pick(at - 1)}>
            <BackIcon />
          </button>
          <button className="btn-icon" type="button" aria-label={`Later ${word}`} disabled={at === n - 1} onClick={() => pick(at + 1)}>
            <ForwardIcon />
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>

      <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2">
        <div>
          <button className="btn-text legend-toggle" type="button" aria-expanded={table} aria-controls={table ? `${uid}-table` : undefined} onClick={() => setTable((v) => !v)}>
            {table ? 'Hide the table' : 'Show as a table'}
            <ChevronDown />
          </button>
        </div>
        {table && (
          <div id={`${uid}-table`} className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2 tw:md:max-w-[40rem]">
            <p id={`${uid}-cap`} className="tw:text-[15px] tw:font-semibold">
              {tableCaption(days)}
            </p>
            <p id={`${uid}-tz`} className="tw:max-w-[65ch] tw:text-[15px] tw:text-ink-2">
              {TZ_LINE}
            </p>
            {/* D159(4): at 200% text only this table may scroll sideways, inside its own box. The table keeps its name
                (the title line) whether or not the box is a region. */}
            <TableBox labelledBy={`${uid}-cap`}>
              <table aria-labelledby={`${uid}-cap`} aria-describedby={`${uid}-tz`} className="tw:w-full tw:border-collapse tw:text-[15px] tw:tabular-nums tw:max-[359.98px]:text-[13px]">
                <thead>
                  <tr className="tw:border-b-[1.5px] tw:border-ink">
                    <th scope="col" className="tw:py-2 tw:pr-2 tw:text-left tw:font-semibold">
                      {unit === 'week' ? 'Week' : 'Day'}
                    </th>
                    {GRADES.map((g) => (
                      <th key={g} scope="col" className="tw:py-2 tw:pl-2 tw:text-right tw:font-semibold">
                        {GRADE_WORD[g]}
                      </th>
                    ))}
                    <th scope="col" className="tw:py-2 tw:pl-2 tw:text-right tw:font-semibold">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {slots.map((slot, i) => (
                    <tr key={slot.key} className="tw:border-t tw:border-rule tw:first:border-t-0">
                      {/* D161(1): the row's label breaks only between its pieces, whether or not the box scrolls. */}
                      <th scope="row" className="tw:py-2 tw:pr-2 tw:text-left tw:font-normal">
                        <PieceSpans pieces={slot.row} />
                      </th>
                      {slot.byButton.map((k, b) => (
                        <td key={b} className="tw:py-2 tw:pl-2 tw:text-right">
                          {k}
                        </td>
                      ))}
                      <td className="tw:py-2 tw:pl-2 tw:text-right tw:font-semibold">{totals[i]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableBox>
          </div>
        )}
      </div>
    </>
  );
}
