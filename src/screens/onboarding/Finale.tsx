// The hold finale (D101 as changed by D109, D110, D122): hold "Hold here" for 1.5 s, or press it with a
// keyboard or assistive tech; the button pops, Nigi (in the shared anchor) nod-hops into its cheer with
// sparkles, and at 150 ms the bubble fades as the button morphs into the question card (300 ms). Yes
// saves goal and subjects in one write; then the page fills upwards with the accent (600 ms) while the
// same Nigi, drawn above the fill, travels (300 ms) to the centre and cheers (700 ms), and Today opens.
// Reserved slots (helper, "Tap to continue instead", the save error) keep everything in place.
// Sliding off the button counts as letting go (D116, plan NIGI-4 P3): the ring drains, as on an early release.
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useApp } from '../../app/context';
import { NigiPose, Sparkle } from '../../components/Nigi';
import type { DailyGoal } from '../../lib/db';
import { markOnboarded, saveOnboarding } from '../../lib/onboarding';
import { NIGI_OUT, TRAVEL_MS, canAnimate } from './Intro';
import type { NigiApi } from './parts';

const HOLD_MS = 1500;
const RING = 2 * Math.PI * 84;
/** How far past the button's circle a finger may drift during a hold before it counts as letting go. */
const SLIDE_SLACK = 12;
/** D109: fill 600 ms, then Nigi's cheer 700 ms, then the fade into Today (the App runs that part). */
const FILL_MS = 600;
const CHEER_MS = 700;
/** Reduced motion: the filled page and still cheer, held 800 ms after a 150 ms crossfade. */
const STILL_MS = 150 + 800;
/** D122: the question card morphs in 150 ms after the hold completes, as the bubble fades. */
const MORPH_AT = 150;

type Phase = 'hold' | 'question' | 'filling';

function devHoldAt(): number | null {
  if (!import.meta.env.DEV) return null;
  const v = Number(new URLSearchParams(location.search).get('holdAt'));
  return v > 0 && v < 1 ? v : null;
}

const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

/** What Nigi says on the hold, before and after an early release. */
export const holdLine = (subjects: readonly string[]) => (subjects.length > 0 ? 'Nice. One last thing.' : 'No problem. You can name decks later.');

export function Finale({
  goal,
  subjects,
  reduced,
  startOnQuestion,
  nigi,
  onSaving,
  onFill,
  onSaved,
}: {
  goal: DailyGoal;
  subjects: string[];
  reduced: boolean;
  startOnQuestion: boolean;
  nigi: NigiApi;
  /** Yes is saving (true) or its save failed (false): the top bar is inert meanwhile (CR-13 m5). */
  onSaving: (on: boolean) => void;
  /** Yes saved and the fill starts: the onboarding behind it goes inert (D116), and Nigi travels into it. */
  onFill: () => void;
  onSaved: () => void;
}) {
  const { db } = useApp();
  const [phase, setPhase] = useState<Phase>(startOnQuestion ? 'question' : 'hold');
  const [devAt] = useState(devHoldAt);
  const [helper, setHelper] = useState('');
  const [tapInstead, setTapInstead] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  /** Set when the ring fills, so a second Enter in the 150 ms before the card appears does nothing. */
  const completing = useRef(startOnQuestion);
  const unitRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<SVGCircleElement>(null);
  const yesRef = useRef<HTMLButtonElement>(null);
  const holdRef = useRef<HTMLButtonElement>(null);
  /** False once this step has gone, so a save that finishes later neither fills the page nor navigates. */
  const alive = useRef(true);
  const hold = useRef<{ start: number; raf: number; pointer: boolean; id: number; early: number; said: boolean; ticks: number }>({
    start: 0,
    raf: 0,
    pointer: false,
    id: -1,
    early: 0,
    said: false,
    ticks: 0,
  });
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const list = timers.current;
    const h = hold.current;
    alive.current = true;
    return () => {
      alive.current = false;
      cancelAnimationFrame(h.raf);
      list.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // Arriving at the hold, focus goes to the hold button (plan Part B §2) in the same commit that draws
  // it, so it never falls to the page when Subjects' Continue goes (QA-13 D1). The phase never comes
  // back to the hold, so this runs once per arrival.
  useLayoutEffect(() => {
    if (phase === 'hold') holdRef.current?.focus({ preventScroll: true });
  }, [phase]);

  // Dev only: a still of the hold at a given point, for the screenshot (?ob=hold&holdAt=0.6).
  useEffect(() => {
    if (devAt === null) return;
    if (fillRef.current) fillRef.current.style.strokeDashoffset = String(RING * (1 - devAt));
    if (unitRef.current && !reduced) unitRef.current.style.transform = `scale(${1 + 0.3 * ease(devAt)})`;
  }, [devAt, reduced]);

  // Focus goes to Yes as soon as the question is there. On a short screen (a landscape phone) Yes is
  // scrolled just into view, so the focused button is never hidden (QA D3).
  useEffect(() => {
    if (phase !== 'question') return;
    const yes = yesRef.current;
    yes?.focus({ preventScroll: true });
    yes?.scrollIntoView({ block: 'nearest' });
  }, [phase]);

  function draw(p: number) {
    const unit = unitRef.current;
    const fill = fillRef.current;
    if (fill) fill.style.strokeDashoffset = String(RING * (1 - p));
    if (unit) unit.style.transform = reduced ? '' : `scale(${1 + 0.3 * ease(p)})`;
  }

  function complete() {
    if (completing.current) return;
    completing.current = true;
    const h = hold.current;
    cancelAnimationFrame(h.raf);
    h.pointer = false;
    try {
      navigator.vibrate?.(20);
    } catch {
      // no haptics here
    }
    draw(1);
    nigi.crouch(false);
    setHelper('');
    // The pose changes to the cheer, so it comes with a nod-hop; sparkles once (D122).
    nigi.react('cheer', !reduced);
    if (reduced) {
      nigi.bubble(false);
      setPhase('question');
      return;
    }
    // The button pops (200), then at 150 ms the bubble fades and the card morphs in.
    const unit = unitRef.current;
    if (unit && canAnimate()) {
      unit.animate([{ transform: 'scale(1.3)' }, { transform: 'scale(1.38)', offset: 0.4 }, { transform: 'scale(1.3)' }], { duration: 200, easing: NIGI_OUT });
    }
    timers.current.push(
      window.setTimeout(() => {
        nigi.bubble(false);
        setPhase('question');
      }, MORPH_AT),
    );
  }

  function frame(t: number) {
    const h = hold.current;
    const p = Math.min(1, (t - h.start) / HOLD_MS);
    draw(p);
    if (p >= 0.5 && !h.said) {
      h.said = true;
      nigi.say('Keep going.');
    }
    const tick = p >= 2 / 3 ? 2 : p >= 1 / 3 ? 1 : 0;
    if (tick > h.ticks) {
      h.ticks = tick;
      try {
        navigator.vibrate?.(8);
      } catch {
        // no haptics here
      }
    }
    if (p >= 1) complete();
    else h.raf = requestAnimationFrame(frame);
  }

  function onDown(e: ReactPointerEvent<HTMLButtonElement>) {
    const h = hold.current;
    // CR m1: a second finger while one is holding doesn't start a second loop.
    if (h.pointer || phase !== 'hold' || completing.current || e.button !== 0) return;
    h.pointer = true;
    h.id = e.pointerId;
    h.start = performance.now();
    h.said = false;
    h.ticks = 0;
    unitRef.current?.classList.remove('is-draining');
    nigi.crouch(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // capture is a nicety
    }
    h.raf = requestAnimationFrame(frame);
  }

  // Pointer capture keeps the events coming after the finger leaves the button, so leaving is measured
  // here: outside the button's circle (plus a little slack, as the button grows) is letting go.
  function onMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const h = hold.current;
    if (!h.pointer || e.pointerId !== h.id) return;
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) > r.width / 2 + SLIDE_SLACK) release();
  }

  function onUp(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.pointerId === hold.current.id) release();
  }

  function release() {
    const h = hold.current;
    if (!h.pointer || phase !== 'hold' || completing.current) return;
    h.pointer = false;
    cancelAnimationFrame(h.raf);
    // Early release: the ring drains and the button shrinks back in 250 ms; nothing else moves.
    unitRef.current?.classList.add('is-draining');
    draw(0);
    nigi.crouch(false);
    h.early += 1;
    setHelper('Keep holding until the ring fills.');
    if (h.early >= 2) setTapInstead(true);
    nigi.say(holdLine(subjects));
  }

  // Keyboard (Enter, Space) and assistive tech send a click with no pointer hold (detail 0): it
  // completes at once. A pointer's click is the end of a hold, which pointerdown and pointerup handle.
  function onClick(e: ReactMouseEvent<HTMLButtonElement>) {
    if (phase === 'hold' && e.detail === 0) complete();
  }

  async function yes() {
    if (savingRef.current || phase !== 'question') return;
    savingRef.current = true;
    setSaving(true);
    onSaving(true);
    setError('');
    try {
      await saveOnboarding(db, { goal, subjects });
    } catch {
      if (!alive.current) return;
      setError('Not saved. Try Yes again.');
      savingRef.current = false;
      setSaving(false);
      onSaving(false);
      yesRef.current?.focus();
      return;
    }
    // CR-13 m5: this step went meanwhile (the top bar is inert while saving, so only in an edge case):
    // nothing fills, nothing is scheduled, and nothing navigates.
    if (!alive.current) return;
    markOnboarded();
    setPhase('filling');
    onFill();
    timers.current.push(window.setTimeout(onSaved, reduced ? STILL_MS : FILL_MS + CHEER_MS));
  }

  const question = phase !== 'hold';

  return (
    <div className="ob-main is-hold">
      <div className="ob-hold-area">
        {!question ? (
          <>
            <div className="ob-hold-wrap">
              <div className="ob-hold-unit" ref={unitRef}>
                <svg viewBox="0 0 172 172" aria-hidden="true">
                  <circle cx="86" cy="86" r="84" className="ob-ring-track" />
                  <circle ref={fillRef} cx="86" cy="86" r="84" className="ob-ring-fill" strokeDasharray={RING} strokeDashoffset={RING} />
                </svg>
                <button
                  className="ob-hold-btn"
                  type="button"
                  ref={holdRef}
                  aria-describedby="ob-hold-desc"
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  onLostPointerCapture={onUp}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={onClick}
                >
                  Hold here
                </button>
              </div>
            </div>
            <span className="sr-only" id="ob-hold-desc">
              Press and hold, or press to continue.
            </span>
            <p className="ob-hold-help" role="status">
              {helper}
            </p>
            <button className="btn-text ob-tap-instead" type="button" onClick={complete} style={tapInstead ? undefined : { visibility: 'hidden' }} tabIndex={tapInstead ? undefined : -1} aria-hidden={!tapInstead || undefined}>
              Tap to continue instead
            </button>
          </>
        ) : (
          <div className={reduced ? 'ob-qcard is-still' : 'ob-qcard'}>
            <h1 id="ob-q">Are you ready to remember everything you learn?</h1>
            <button className="btn btn-primary" type="button" ref={yesRef} aria-describedby="ob-q" onClick={() => void yes()} disabled={saving && phase === 'question'}>
              Yes
            </button>
            <p className="ob-save-err" role="alert">
              {error}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * D109 as amended by D122: the page fills upwards with the accent (600 ms) and the same Nigi, drawn
 * above the fill, travels from its anchor (`from`) to the centre at 160px (300 ms from 300 ms), then
 * cheers (700 ms from 600 ms). Its own layer, outside the steps, so the fill's rise doesn't carry Nigi.
 * Reduced motion: the filled page and the still cheer crossfade in 150 ms (D109). `leaving` is the
 * 250 ms fade over Today, at the final frame.
 */
export function FinaleFill({ from, reduced, leaving = false }: { from: DOMRect | null; reduced: boolean; leaving?: boolean }) {
  const nigiRef = useRef<HTMLDivElement>(null);
  const [travels] = useState(() => !leaving && !reduced && from !== null && canAnimate());
  useLayoutEffect(() => {
    const el = nigiRef.current;
    if (!travels || !el || !from) return;
    const to = el.getBoundingClientRect();
    const k = from.width / to.width;
    const a = el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${k})` }, { transform: 'none' }], {
      duration: TRAVEL_MS,
      delay: 300,
      easing: NIGI_OUT,
      fill: 'backwards',
    });
    return () => a.cancel();
    // Once, when the fill starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const cls = ['ob-finale', reduced ? 'is-still' : '', leaving ? 'is-leaving' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls} data-theme="snow" aria-hidden="true">
      <div className="ob-fill" />
      <div className="ob-fill-stage">
        <div className={travels || leaving || reduced ? 'ob-fill-nigi' : 'ob-fill-nigi is-plain'} ref={nigiRef}>
          <div className="ob-fill-cheer">
            <NigiPose pose="cheer" />
          </div>
          {!reduced && !leaving && (
            <>
              <Sparkle colour="y" className="ob-fs f1" />
              <Sparkle colour="p" className="ob-fs f2" />
              <Sparkle colour="y" className="ob-fs f3" />
              <Sparkle colour="p" className="ob-fs f4" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
