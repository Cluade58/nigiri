// Nigi's onboarding (D105-D112, D122; mockups/v3-revision-plan.md Part B): the intro story, Goal (step 1
// of 2), Subjects (step 2 of 2), then the hold finale. It always draws in the default Ink + Cobalt + Snow
// tokens (D106), scoped to this root; the stored theme isn't touched.
// D122: one Nigi for Goal, Subjects and Hold. The top bar and the anchor (Nigi and its bubble) sit
// outside the re-keyed step, so Nigi is never redrawn between steps: it travels in from the intro's
// drawing (FLIP with element.animate), lands, and only nod-hops when its pose changes. Skip is on every
// step, Hold and the question included: it saves nothing, marks onboarding done and goes to Today.
// Back on Goal reopens the intro on shot 5, settled. Only Yes on the finale saves (one write, D91).
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { BackIcon, CheckChip } from '../../components/Icons';
import { NigiPose, Sparkle, type Pose } from '../../components/Nigi';
import { useMediaQuery } from '../../app/hooks';
import { DAILY_GOALS, type DailyGoal } from '../../lib/db';
import { GOAL_EG } from '../../lib/onboarding';
import {
  MANY_LINE,
  MAX_SUBJECTS,
  MAX_SUBJECT_LENGTH,
  OTHER_LINES,
  SUBJECT_CHIPS,
  cleanSubject,
  sameSubject,
  subjectLine,
} from '../../lib/subjects';
import { Finale, FinaleFill, holdLine } from './Finale';
import { Intro, NIGI_OUT, SETTLE_FRAMES, SETTLE_MS, canAnimate, type IntroReturn } from './Intro';
import { REDUCED, type Move, type NigiApi } from './parts';

export type Step = 'intro' | 'goal' | 'subjects' | 'hold';

/** Dev only (screenshots): ?ob=goal|subjects|hold|question starts on that step. */
function devStart(): { step: Step; question: boolean } {
  if (!import.meta.env.DEV) return { step: 'intro', question: false };
  const v = new URLSearchParams(location.search).get('ob');
  if (v === 'goal' || v === 'subjects' || v === 'hold') return { step: v, question: false };
  if (v === 'question') return { step: 'hold', question: true };
  return { step: 'intro', question: false };
}

const GOAL_FIRST = 'First, a daily goal. What feels doable?';
const SUBJECTS_FIRST = 'Good job. Now, what are you studying?';
/** D122: Goal → Subjects, the pose changes to the cheer (with its nod-hop) 120 ms in. */
const SUBJECTS_POSE_AT = 120;
/** How long the intro stays over Goal as an inert overlay while its parts fade. */
const INTRO_FADE_MS = { travel: 240, skip: 150 } as const;

/** What the one Nigi is doing. */
interface NigiState {
  pose: Pose;
  line: string;
  move: Move;
  sparks: boolean;
  crouch: boolean;
  bubble: boolean;
}

function entryNigi(step: Step, question: boolean): NigiState {
  const base: NigiState = { pose: 'calm', line: GOAL_FIRST, move: { name: 'none', key: 0 }, sparks: false, crouch: false, bubble: true };
  if (step === 'subjects') return { ...base, pose: 'cheer', line: SUBJECTS_FIRST };
  if (step === 'hold') return question ? { ...base, pose: 'cheer', bubble: false } : { ...base, line: holdLine([]) };
  return base;
}

/**
 * Back, the Pop Stepper dots (D110) and Skip, on every step (D122). Inert while Yes saves (CR-13 m5),
 * so neither can leave the finale with a save still running.
 */
function TopBar({ step, onBack, onSkip, inert }: { step: Step; onBack: () => void; onSkip: () => void; inert: boolean }) {
  const n = step === 'goal' ? 1 : 2;
  return (
    <div className="ob-top" inert={inert || undefined}>
      <button className="btn-text ob-back" type="button" onClick={onBack}>
        <BackIcon />
        Back
      </button>
      <div className="ob-dots" aria-hidden="true" style={step === 'hold' ? { visibility: 'hidden' } : undefined}>
        <span className={n === 1 ? 'is-on' : 'is-done'} />
        <span className={n === 2 ? 'is-on' : ''} />
      </div>
      {step !== 'hold' && <span className="sr-only">Step {n} of 2</span>}
      <button className="btn-text ob-skip" type="button" onClick={onSkip}>
        Skip
      </button>
    </div>
  );
}

/** How Nigi arrives at the anchor: travelling from the intro's drawing, or fading in. */
interface Arrival {
  kind: 'travel' | 'fade';
  from: DOMRect | null;
  key: number;
}

/**
 * The anchor (D122): Nigi and its bubble. Phones and portrait tablets: a row under the top bar (88px,
 * 64px under 700px tall). From 64em and on a landscape phone: the intro frame's box on the left, Nigi
 * where the drawn Nigi sits in the frame, the bubble under it (nigi.css).
 */
function Anchor({
  nigi,
  arrival,
  reduced,
  boxRef,
  animsRef,
}: {
  nigi: NigiState;
  arrival: Arrival | null;
  reduced: boolean;
  boxRef: RefObject<HTMLDivElement | null>;
  animsRef: RefObject<Animation[]>;
}) {
  // FLIP: measure where Nigi is now, start it where the intro drew it, and let it travel (300) after a
  // 90 ms wait and a 60 ms crouch; then it lands (180). Skip intro: it fades in (240) and lands.
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el || !arrival || reduced || !canAnimate()) return;
    const land = el.querySelector<HTMLElement>('.ob-nigi-land');
    let move: Animation;
    if (arrival.kind === 'travel' && arrival.from) {
      const to = el.getBoundingClientRect();
      const f = arrival.from;
      const k = f.width / to.width;
      const dx = f.left - to.left;
      const dy = f.top - to.top;
      const src = `translate(${dx}px, ${dy}px) scale(${k})`;
      const crouch = `translate(${dx}px, ${dy + f.height * 0.04}px) scale(${k}, ${k * 0.96})`;
      move = el.animate(
        [
          { transform: src, offset: 0 },
          { transform: src, offset: 90 / 450, easing: 'ease-out' },
          { transform: crouch, offset: 150 / 450, easing: NIGI_OUT },
          { transform: 'none', offset: 1 },
        ],
        { duration: 450 },
      );
    } else {
      move = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: NIGI_OUT });
    }
    move.onfinish = () => {
      if (land) animsRef.current = [land.animate(SETTLE_FRAMES, { duration: SETTLE_MS, easing: NIGI_OUT })];
    };
    animsRef.current = [move];
    return () => {
      move.onfinish = null;
      move.cancel();
    };
    // Once per arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrival?.key]);

  const late = arrival?.kind === 'travel' && arrival.from !== null && !reduced;
  const bubble = ['ob-bubble', nigi.bubble ? '' : 'is-gone', late ? 'is-late' : ''].filter(Boolean).join(' ');
  return (
    <div className="ob-anchor">
      <div className={nigi.crouch && !reduced ? 'ob-nigi is-crouch' : 'ob-nigi'} ref={boxRef} aria-hidden="true">
        <div className="ob-nigi-land">
          <div key={nigi.move.key} className={nigi.move.name === 'none' ? 'ob-nigi-body' : `ob-nigi-body is-${nigi.move.name}`}>
            <NigiPose pose={nigi.pose} />
          </div>
        </div>
        {nigi.sparks && (
          <span key={`s${nigi.move.key}`} className="ob-nigi-sparks">
            <Sparkle colour="y" className="ob-sp s1" />
            <Sparkle colour="p" className="ob-sp s2" />
            <Sparkle colour="y" className="ob-sp s3" />
          </span>
        )}
      </div>
      <p className={bubble} role="status">
        <span className="sr-only">Nigi says: </span>
        {/* Re-keyed per line, so a new line crossfades in (120 ms) in the same bubble. */}
        <span className="ob-say" key={nigi.line}>
          {nigi.line}
        </span>
      </p>
    </div>
  );
}

const GOAL_LINES: Record<DailyGoal, string> = {
  50: 'Small steps add up. Good choice.',
  100: "That's a good idea. Steady wins.",
  200: 'Ooh, serious. I like it.',
  300: 'Big goal. Stop whenever you need to.',
};

/** The XP number ticks to the picked value (Frequency Selector feel, D110; 240 ms, D122). Visual only. */
function TickingNumber({ value, reduced }: { value: number; reduced: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current;
    if (reduced || from === value) {
      shown.current = value;
      el.textContent = String(value);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 240);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = Math.round((from + (value - from) * eased) / 10) * 10;
      shown.current = k >= 1 ? value : v;
      el.textContent = String(k >= 1 ? value : v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);
  return (
    <span ref={ref} className="ob-roll">
      {value}
    </span>
  );
}

function GoalStep({ goal, onPick, onContinue, reduced, nigi }: { goal: DailyGoal; onPick: (g: DailyGoal) => void; onContinue: () => void; reduced: boolean; nigi: NigiApi }) {
  const listRef = useRef<HTMLDivElement>(null);
  const hlRef = useRef<HTMLSpanElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);

  // Focus moves at the tap (D122), even while the content is still fading in.
  useEffect(() => {
    headRef.current?.focus({ preventScroll: true });
  }, []);

  // The highlight slides to the picked row (transform only; its height is set, not animated).
  useLayoutEffect(() => {
    const list = listRef.current;
    const hl = hlRef.current;
    if (!list || !hl) return;
    const place = () => {
      const row = list.querySelector<HTMLElement>(`[data-xp="${goal}"]`);
      if (!row) return;
      hl.style.height = `${row.offsetHeight}px`;
      hl.style.transform = `translateY(${row.offsetTop}px)`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(list);
    return () => ro.disconnect();
  }, [goal]);

  function pick(g: DailyGoal) {
    onPick(g);
    nigi.say(GOAL_LINES[g]);
    nigi.react();
  }

  return (
    <>
      <div className="ob-main">
        <h1 ref={headRef} tabIndex={-1} id="goal-title">
          Pick a daily goal
        </h1>
        <p className="ob-body">A goal you'll hit most days beats a big one you won't. You can change it in Settings.</p>
        <p className="ob-readout" aria-hidden="true">
          <TickingNumber value={goal} reduced={reduced} />
          <span className="ob-readout-unit"> XP a day</span>
        </p>
        <div className="ob-goals" role="radiogroup" aria-labelledby="goal-title" ref={listRef}>
          <span className="ob-goal-hl" ref={hlRef} aria-hidden="true" />
          {DAILY_GOALS.map((g) => (
            <label key={g} className="ob-goal" data-xp={g}>
              <input type="radio" name="ob-goal" value={g} checked={goal === g} onChange={() => pick(g)} />
              <span className="ob-radio" aria-hidden="true" />
              <span className="ob-goal-text">
                <span className="ob-xp">{g} XP a day</span>
                <span className="ob-eg">{GOAL_EG[g]}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="ob-note">Reviewing a card earns 10 XP. Writing one earns 15.</p>
      </div>
      <div className="ob-foot">
        <button className="btn btn-primary" type="button" onClick={onContinue}>
          Continue
        </button>
      </div>
    </>
  );
}

interface Burst {
  name: string;
  key: number;
}

function SubjectsStep({
  picked,
  typed,
  onChange,
  onContinue,
  reduced,
  nigi,
}: {
  picked: string[];
  typed: string[];
  onChange: (picked: string[], typed: string[]) => void;
  onContinue: () => void;
  reduced: boolean;
  nigi: NigiApi;
}) {
  const [text, setText] = useState('');
  const [helper, setHelper] = useState('');
  const [burst, setBurst] = useState<Burst | null>(null);
  const others = useRef(0);
  const saidMany = useRef(false);
  const headRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const all = [...SUBJECT_CHIPS, ...typed];
  const full = picked.length >= MAX_SUBJECTS;

  useEffect(() => {
    headRef.current?.focus({ preventScroll: true });
  }, []);

  // A pick: the chip bursts (480), Nigi goes back to calm with a nod-hop and says a new line.
  function react(name: string, count: number) {
    let l = subjectLine(name);
    if (count >= 4 && !saidMany.current) {
      saidMany.current = true;
      l = MANY_LINE;
    }
    if (!l) l = OTHER_LINES[others.current++ % OTHER_LINES.length];
    nigi.say(l);
    nigi.react('calm');
    if (!reduced) setBurst((b) => ({ name, key: (b?.key ?? 0) + 1 }));
  }

  function toggle(name: string) {
    const on = picked.some((p) => sameSubject(p, name));
    if (on) {
      // Unpicking: Nigi stays still.
      onChange(
        picked.filter((p) => !sameSubject(p, name)),
        typed,
      );
      setHelper('');
      return;
    }
    if (full) {
      setHelper("That's 12. Unpick one to add another.");
      return;
    }
    const next = [...picked, name];
    onChange(next, typed);
    setHelper('');
    react(name, next.length);
  }

  function add() {
    const name = cleanSubject(text);
    if (!name) {
      setHelper('Write a subject first.');
      return;
    }
    const existing = all.find((s) => sameSubject(s, name));
    if (existing && picked.some((p) => sameSubject(p, name))) {
      setHelper('Already on your list.');
      return;
    }
    if (full) {
      setHelper("That's 12. Unpick one to add another.");
      return;
    }
    const label = existing ?? name.slice(0, MAX_SUBJECT_LENGTH);
    const nextTyped = existing ? typed : [...typed, label];
    const next = [...picked, label];
    onChange(next, nextTyped);
    setText('');
    setHelper('');
    react(label, next.length);
    // D122: after Add, focus stays in the field, so the keyboard stays up for the next one.
    inputRef.current?.focus({ preventScroll: true });
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    add();
  }

  return (
    <>
      <div className="ob-main">
        <h1 ref={headRef} tabIndex={-1}>
          What are you studying?
        </h1>
        <p className="ob-body">Pick as many as you like. They'll be name ideas for your decks.</p>
        <div className="ob-chips" role="group" aria-label="Subjects">
          {all.map((name) => {
            const on = picked.some((p) => sameSubject(p, name));
            const off = full && !on;
            return (
              <span className="ob-chip-wrap" key={name}>
                <button className="ob-chip" type="button" aria-pressed={on} aria-disabled={off || undefined} onClick={() => toggle(name)}>
                  <CheckChip />
                  {name}
                </button>
                {burst && burst.name === name && (
                  <span className="ob-burst" key={burst.key} aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <Sparkle key={i} colour={i % 2 ? 'p' : 'y'} className={`ob-bs b${i}`} />
                    ))}
                  </span>
                )}
              </span>
            );
          })}
        </div>
        <div className="ob-add">
          <label htmlFor="ob-other">Something else</label>
          <div className="ob-add-row">
            <input
              ref={inputRef}
              className="input"
              id="ob-other"
              type="text"
              autoComplete="off"
              enterKeyHint="done"
              placeholder="German"
              maxLength={MAX_SUBJECT_LENGTH}
              value={text}
              aria-describedby="ob-other-help"
              aria-disabled={full || undefined}
              onChange={(e) => {
                setText(e.target.value);
                if (helper) setHelper('');
              }}
              onKeyDown={onKey}
            />
            {/* A tap on Add keeps focus (and a phone's keyboard) in the field. */}
            <button className="btn btn-secondary" type="button" onMouseDown={(e) => e.preventDefault()} onClick={add} aria-disabled={full || undefined}>
              Add
            </button>
          </div>
          <p className="helper ob-helper" id="ob-other-help" role="status">
            {helper}
          </p>
        </div>
      </div>
      <div className="ob-foot is-sticky">
        <button className="btn btn-primary" type="button" onClick={onContinue}>
          Continue
        </button>
      </div>
    </>
  );
}

export function Onboarding({ onSkip, onSaved, leaving }: { onSkip: () => void; onSaved: () => void; leaving: boolean }) {
  const reduced = useMediaQuery(REDUCED);
  const [start] = useState(devStart);
  const [step, setStep] = useState<Step>(start.step);
  /** Which way the step content slides in (12px from the right going forward, from the left on Back). */
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  /** Re-keys the step content (Nigi and the top bar stay). */
  const [stepKey, setStepKey] = useState(0);
  const [goal, setGoal] = useState<DailyGoal>(100);
  const [picked, setPicked] = useState<string[]>([]);
  const [typed, setTyped] = useState<string[]>([]);
  const [nigi, setNigi] = useState<NigiState>(() => entryNigi(start.step, start.question));
  /** The intro while it plays, and for a moment after, as an inert overlay fading over Goal. */
  const [intro, setIntro] = useState<{ back: IntroReturn | null; leaving: 'travel' | 'skip' | null; key: number } | null>(() =>
    start.step === 'intro' ? { back: null, leaving: null, key: 0 } : null,
  );
  const [arrival, setArrival] = useState<Arrival | null>(null);
  /** The step whose content waits 150 ms for the intro to clear (Nigi's travel). */
  const [lateKey, setLateKey] = useState(-1);
  // D116: once Yes has saved and the page fills, nothing behind the fill can be reached.
  const [fill, setFill] = useState<{ from: DOMRect | null } | null>(null);
  /** Yes on the finale is saving: Back and Skip wait (CR-13 m5). */
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const animsRef = useRef<Animation[]>([]);
  const poseTimer = useRef(0);

  // Each screen starts at the top (a phone keeps the old scroll otherwise).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  // The intro overlay goes once its parts have faded.
  const introLeaving = intro?.leaving ?? null;
  useEffect(() => {
    if (!introLeaving) return;
    const id = window.setTimeout(() => setIntro(null), INTRO_FADE_MS[introLeaving]);
    return () => window.clearTimeout(id);
  }, [introLeaving]);

  useEffect(() => () => window.clearTimeout(poseTimer.current), []);

  const api: NigiApi = {
    say: (line) => setNigi((n) => ({ ...n, line })),
    react: (pose, sparks = false) =>
      setNigi((n) => ({ ...n, pose: pose ?? n.pose, sparks, move: { name: reduced ? 'none' : 'hop', key: n.move.key + 1 } })),
    crouch: (on) => setNigi((n) => (n.crouch === on ? n : { ...n, crouch: on })),
    bubble: (on) => setNigi((n) => (n.bubble === on ? n : { ...n, bubble: on })),
  };

  /** Any new input first ends what's still running (D122). */
  function settleAll() {
    window.clearTimeout(poseTimer.current);
    for (const a of animsRef.current) a.finish();
    animsRef.current = [];
  }

  /** To a step: its content enters; Nigi's pose changes only with a nod-hop. */
  function go(next: Step, way: 'fwd' | 'back', pose: Pose, line: string) {
    settleAll();
    setSaving(false);
    seq.current += 1;
    setStepKey(seq.current);
    setDir(way);
    setStep(next);
    setNigi((n) => ({
      ...n,
      line,
      bubble: true,
      crouch: false,
      sparks: false,
      pose,
      move: n.pose !== pose ? { name: reduced ? 'none' : 'hop', key: n.move.key + 1 } : n.move,
    }));
  }

  function toGoalFromIntro(how: 'travel' | 'skip', from: DOMRect | null) {
    const travel = how === 'travel' && from !== null && !reduced && canAnimate();
    setIntro((i) => (i ? { ...i, leaving: travel ? 'travel' : 'skip' } : i));
    seq.current += 1;
    setArrival({ kind: travel ? 'travel' : 'fade', from, key: seq.current });
    if (travel) setLateKey(seq.current + 1);
    go('goal', 'fwd', 'calm', GOAL_FIRST);
  }

  function toSubjects(way: 'fwd' | 'back') {
    // The line changes in the same bubble at once; 120 ms in, the pose changes to the cheer with a nod-hop.
    go('subjects', way, nigi.pose, SUBJECTS_FIRST);
    poseTimer.current = window.setTimeout(() => api.react('cheer'), reduced ? 0 : SUBJECTS_POSE_AT);
  }

  function backToIntro() {
    settleAll();
    const from = boxRef.current?.getBoundingClientRect() ?? null;
    setArrival(null);
    setIntro((i) => ({ back: { from }, leaving: null, key: (i?.key ?? 0) + 1 }));
    setStep('intro');
  }

  function onFill() {
    setFill({ from: boxRef.current?.getBoundingClientRect() ?? null });
  }

  // CR h1: leaving, only the fixed fill is drawn (fading over Today), never the full-height root, so
  // Today gains no extra height or scrollbar for those 250 ms.
  if (leaving) return <FinaleFill from={null} reduced={reduced} leaving />;

  const filling = fill !== null;
  const stepClass = ['ob-step', `is-${dir}`, stepKey === lateKey ? 'is-late' : ''].filter(Boolean).join(' ');

  return (
    <div className="ob-root" data-theme="snow" data-step={step}>
      {step !== 'intro' && (
        <div className={`ob is-${step}${filling ? ' is-filling' : ''}${intro?.leaving === 'travel' ? ' is-after-travel' : ''}`} inert={filling || undefined}>
          <TopBar
            step={step}
            onBack={step === 'goal' ? backToIntro : step === 'subjects' ? () => go('goal', 'back', 'calm', GOAL_FIRST) : () => toSubjects('back')}
            onSkip={onSkip}
            inert={saving}
          />
          <Anchor nigi={nigi} arrival={arrival} reduced={reduced} boxRef={boxRef} animsRef={animsRef} />
          <div className={stepClass} key={stepKey}>
            {step === 'goal' && <GoalStep goal={goal} onPick={setGoal} onContinue={() => toSubjects('fwd')} reduced={reduced} nigi={api} />}
            {step === 'subjects' && (
              <SubjectsStep
                picked={picked}
                typed={typed}
                reduced={reduced}
                nigi={api}
                onChange={(p, t) => {
                  setPicked(p);
                  setTyped(t);
                }}
                onContinue={() => go('hold', 'fwd', 'calm', holdLine(picked))}
              />
            )}
            {step === 'hold' && (
              <Finale
                goal={goal}
                subjects={picked}
                reduced={reduced}
                startOnQuestion={start.question}
                nigi={api}
                onSaving={setSaving}
                onFill={onFill}
                onSaved={onSaved}
              />
            )}
          </div>
        </div>
      )}
      {intro && (
        <Intro
          key={intro.key}
          reduced={reduced}
          back={intro.back}
          leaving={intro.leaving}
          onFinish={(from) => toGoalFromIntro('travel', from)}
          onSkip={() => toGoalFromIntro('skip', null)}
        />
      )}
      {fill && <FinaleFill from={fill.from} reduced={reduced} />}
    </div>
  );
}
