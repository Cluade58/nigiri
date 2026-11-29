// Progress's "Days studied" heatmap (2026-11-26, the user: like a contribution graph, no new
// dependencies). Columns are weeks, oldest left, this week right; rows are Monday to Sunday. As many
// whole weeks as fit the tile (8 to 52). Counts come from cardsPerDay: nothing new is stored.
// R-H §5.4 (D194): the line under it counts from the first day studied (calendarLine), so a phone and a laptop say
// the same thing.
// A grid you can walk with the arrow keys; each day says its date and count in words, and a tooltip
// shows the same words on hover, tap (or a finger sliding across) and keyboard focus.
import { format } from 'date-fns';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { cards } from '../lib/copy';
import { calendarLine, calendarWeeks, heatStep, monthColumns, weeksThatFit, type CalendarCell } from '../lib/progress';
import { dateOfKey } from './Tiles';

/** Squares are at least CELL px when counting how many weeks fit, then grow to fill the width, up to CELL_MAX. */
const CELL = 14;
const CELL_MAX = 16;
const GAP = 3;
/** The weekday names' column. */
const GUTTER = 32;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** Like GitHub: only Mon, Wed and Fri are written beside the grid. */
const NAMED_ROWS = new Set([0, 2, 4]);

/** "12 November, 24 cards" / "12 November, none" / "today, 12 November, 3 cards". */
export function cellText(c: CalendarCell): string {
  const day = format(dateOfKey(c.key), 'd MMMM');
  return `${c.isToday ? 'today, ' : ''}${day}, ${c.count > 0 ? cards(c.count) : 'none'}`;
}

const capitalised = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function fitFor(width: number): { weeks: number; cell: number } {
  const avail = width - GUTTER;
  const weeks = weeksThatFit(avail, CELL, GAP);
  const cell = Math.max(8, Math.min(CELL_MAX, Math.floor(((avail - GAP * (weeks - 1)) / weeks) * 4) / 4));
  return { weeks, cell };
}

export function StudyHeatmap({ perDay, now }: { perDay: ReadonlyMap<string, number>; now: Date }) {
  const wrap = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  // 390px phone: 17 weeks. Measured before the first paint, then again whenever the tile's width changes.
  const [fit, setFit] = useState({ weeks: 17, cell: CELL });
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const next = fitFor(el.clientWidth);
      setFit((f) => (f.weeks === next.weeks && f.cell === next.cell ? f : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const weeks = useMemo(() => calendarWeeks(perDay, now, fit.weeks), [perDay, now, fit.weeks]);
  const past = useMemo(() => weeks.flat().filter((c) => !c.isFuture), [weeks]);
  const months = useMemo(() => monthColumns(weeks), [weeks]);
  const today = past[past.length - 1];

  // Roving focus: one day is in the Tab order (today, until you move); the arrow keys move from there.
  const [active, setActive] = useState<string | null>(null);
  const activeKey = active !== null && past.some((c) => c.key === active) ? active : today.key;
  // The day the tooltip is showing, if any.
  const [tip, setTip] = useState<string | null>(null);
  const tipCell = tip === null ? undefined : past.find((c) => c.key === tip);
  const focusedKey = useRef<string | null>(null);

  // Place the tooltip above its day, kept inside the tile. Written straight to the element: no re-render.
  useLayoutEffect(() => {
    const t = tipRef.current;
    const w = wrap.current;
    if (!t || !w || !tipCell) return;
    const td = w.querySelector<HTMLElement>(`td[data-key="${tipCell.key}"]`);
    if (!td) return;
    const wr = w.getBoundingClientRect();
    const r = td.getBoundingClientRect();
    const left = Math.max(0, Math.min(w.clientWidth - t.offsetWidth, r.left - wr.left + r.width / 2 - t.offsetWidth / 2));
    t.style.left = `${left}px`;
    t.style.top = `${r.top - wr.top - t.offsetHeight - 6}px`;
  }, [tipCell, fit]);

  // A tap outside the grid puts the tooltip away (a finger has no "leave").
  useEffect(() => {
    if (tip === null) return;
    const away = (e: globalThis.PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setTip(null);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [tip]);

  const keyAt = (x: number, y: number) => {
    const td = document.elementFromPoint(x, y)?.closest<HTMLElement>('td[data-key]');
    return td && wrap.current?.contains(td) ? (td.dataset.key ?? null) : null;
  };
  // Hover with a mouse; press and slide with a finger or pen (touch-action keeps vertical scrolling).
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && e.type === 'pointermove' && e.buttons === 0) return;
    const key = keyAt(e.clientX, e.clientY);
    if (key) setTip(key);
  };
  const onLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') setTip(focusedKey.current);
  };
  const onFocus = (e: FocusEvent) => {
    const key = (e.target as HTMLElement).dataset.key;
    if (!key) return;
    focusedKey.current = key;
    setActive(key);
    setTip(key);
  };
  const onBlur = (e: FocusEvent) => {
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
    focusedKey.current = null;
    setTip(null);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setTip(null);
      return;
    }
    // Days run oldest first from a Monday, so i % 7 is the weekday and i / 7 the week column.
    const i = past.findIndex((c) => c.key === activeKey);
    const last = past.length - 1;
    let j = i;
    if (e.key === 'ArrowUp' && i % 7 > 0) j = i - 1;
    else if (e.key === 'ArrowDown' && i % 7 < 6 && i < last) j = i + 1;
    else if (e.key === 'ArrowLeft' && i >= 7) j = i - 7;
    else if (e.key === 'ArrowRight' && Math.floor(i / 7) < Math.floor(last / 7)) j = Math.min(i + 7, last);
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = last;
    else if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    if (j !== i) wrap.current?.querySelector<HTMLElement>(`td[data-key="${past[j].key}"]`)?.focus();
  };

  // The entrance: columns arrive left to right, the whole wave inside about 0.7 s.
  const step = Math.min(24, Math.round(440 / fit.weeks));
  const style = { '--cell': `${fit.cell}px`, '--gap': `${GAP}px`, '--gutter': `${GUTTER}px`, '--weeks': fit.weeks } as CSSProperties;

  return (
    <>
      <div className="heat" ref={wrap} style={style}>
        <div className="heat-months" aria-hidden="true">
          {months.map((m) => (
            <span
              key={m.col}
              style={m.col >= fit.weeks - 1 ? { right: 0 } : { left: `calc(${m.col} * (var(--cell) + var(--gap)))` }}
            >
              {format(new Date(2026, m.month, 1), 'MMM')}
            </span>
          ))}
        </div>
        <table
          className="heat-grid"
          role="grid"
          aria-readonly="true"
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={onLeave}
          onFocus={onFocus}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
        >
          <caption className="sr-only">Days studied, last {fit.weeks} weeks</caption>
          <tbody>
            {WEEKDAYS.map((name, d) => (
              <tr key={name}>
                <th scope="row">
                  <span aria-hidden="true">{NAMED_ROWS.has(d) ? name.slice(0, 3) : ''}</span>
                  <span className="sr-only">{name}</span>
                </th>
                {weeks.map((w, col) => {
                  const c = w[d];
                  if (c.isFuture) return <td key={c.key} className="day is-future" />;
                  return (
                    <td
                      key={c.key}
                      data-key={c.key}
                      tabIndex={c.key === activeKey ? 0 : -1}
                      className={`day heat-${heatStep(c.count)}${c.isToday ? ' is-today' : ''}${c.key === tipCell?.key ? ' is-tip' : ''}`}
                    >
                      <span className="cell" aria-hidden="true" style={{ '--d': `${col * step}ms` } as CSSProperties} />
                      <span className="sr-only">{cellText(c)}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="heat-tip" ref={tipRef} aria-hidden="true" hidden={!tipCell}>
          {tipCell ? capitalised(cellText(tipCell)) : ''}
        </div>
      </div>
      <div className="heat-foot">
        <p className="t-secondary cal-line">
          {calendarLine(perDay, now, past.length) ?? 'Days you review cards fill in here.'}
        </p>
        <div className="heat-legend" aria-hidden="true">
          <span>Less</span>
          {[0, 1, 2, 3].map((n) => (
            <span key={n} className={`day heat-${n}`}>
              <span className="cell" />
            </span>
          ))}
          <span>More</span>
        </div>
      </div>
    </>
  );
}
