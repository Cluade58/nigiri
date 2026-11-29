// Nigi's onboarding (D105-D112, D166-D168, D175-D179; mockups/r-g-plan.md): the full-screen story that plays by
// itself, then the questions, Goal (step 1 of 2) and Subjects (step 2 of 2), full screen on the Snow page, then the
// Cobalt fill and Nigi's cheer, then Today. It always draws in the default Ink + Cobalt + Snow tokens (D106), scoped
// to this root; the stored theme isn't touched.
//
// "I want to learn" and Skip intro (or Esc) go to Goal and save nothing. One Nigi for both steps (D122): the top bar
// and the anchor (Nigi and its bubble) sit outside the re-keyed step, so Nigi is never redrawn between steps; it
// travels in from the story's end frame (FLIP with element.animate), or fades in after Skip intro, lands, and only
// nod-hops when its pose changes. Start learning saves the goal and the subjects in one write (D91), then the
// onboarded flag; a step's Skip saves nothing but the flag. Light music plays underneath from the first tap
// (music.ts), and Android phones get a light tick on each pick (haptic, parts.tsx).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { useApp } from '../../app/context';
import { useMediaQuery } from '../../app/hooks';
import { BackIcon, CheckChip } from '../../components/Icons';
import { NigiPose, Sparkle, type Pose } from '../../components/Nigi';
import { DAILY_GOALS, type DailyGoal } from '../../lib/db';
import { GOAL_EG, markOnboarded, saveOnboarding } from '../../lib/onboarding';
import { MANY_LINE, MAX_SUBJECTS, MAX_SUBJECT_LENGTH, OTHER_LINES, SUBJECT_CHIPS, cleanSubject, sameSubject, subjectLine } from '../../lib/subjects';
import { CHEER_MS, FILL_MS, FinaleFill, STILL_MS } from './Finale';
import { Intro } from './Intro';
import { FADE, MusicEngine, TRACK_LUFS, gainFor, musicAllowedHere, type MusicView } from './music';
import { MusicPill } from './MusicPill';
import { NIGI_OUT, REDUCED, SETTLE_FRAMES, SETTLE_MS, canAnimate, haptic, type Move, type NigiApi, type NigiSpot } from './parts';

type Step = 'story' | 'goal' | 'subjects';

/** ?ob=goal|subjects starts on that step (QA, screenshots; in every build, like the story's ?t= and ?end=). */
function startStep(): Step {
  const v = new URLSearchParams(location.search).get('ob');
  return v === 'goal' || v === 'subjects' ? v : 'story';
}

const GOAL_FIRST = 'First, a daily goal. What feels doable?';
const SUBJECTS_FIRST = 'Good job. Now, what are you studying?';
/** D122: Goal to Subjects, the pose changes to the cheer (with its nod-hop) 120 ms in. */
const SUBJECTS_POSE_AT = 120;
/**
 * How long the story stays over Goal as an inert layer while it fades: 60 + 150 ms after "I want to learn" (a
 * fade-through, D180: Goal's text only comes in from 210 ms), 150 after Skip.
 */
const STORY_FADE_MS = { travel: 210, skip: 150 } as const;

/** What the one Nigi is doing. */
interface NigiState {
  pose: Pose;
  line: string;
  move: Move;
}

const entryNigi = (step: Step): NigiState =>
  step === 'subjects' ? { pose: 'cheer', line: SUBJECTS_FIRST, move: { name: 'none', key: 0 } } : { pose: 'calm', line: GOAL_FIRST, move: { name: 'none', key: 0 } };

/** The music engine for as long as onboarding shows: fetched 1 s after the first frame (at once on a step). */
function useMusic(delayMs: number): { engine: MusicEngine; view: MusicView } {
  const [engine] = useState(() => new MusicEngine(`${import.meta.env.BASE_URL}nigi/music.m4a`, { allowed: musicAllowedHere(), level: gainFor(TRACK_LUFS) }));
  const view = useSyncExternalStore(engine.subscribe, engine.getView);
  useEffect(() => {
    engine.open();
    const raf = requestAnimationFrame(() => engine.load(delayMs));
    return () => {
      cancelAnimationFrame(raf);
      engine.close();
    };
  }, [engine, delayMs]);
  return { engine, view };
}

/**
 * Back (Subjects only; Goal keeps its slot empty, so the bar never shifts), the Pop Stepper dots (D110), Skip and
 * Music, at the story's pill positions: Music in the top-right corner, in the same box as in the story (D180). Tab:
 * Back, Skip, Music. Inert while Start learning saves (CR-13 m5).
 */
function TopBar({
  step,
  onBack,
  onSkip,
  inert,
  music,
  onMusic,
  musicSlot,
}: {
  step: Step;
  onBack: () => void;
  onSkip: () => void;
  inert: boolean;
  music: MusicView;
  onMusic: () => void;
  musicSlot: boolean;
}) {
  const n = step === 'goal' ? 1 : 2;
  return (
    <div className="ob-top" inert={inert || undefined}>
      <div className="ob-top-l">
        {step === 'subjects' && (
          <button className="ob-pill ob-back" type="button" onClick={onBack}>
            <BackIcon />
            Back
          </button>
        )}
      </div>
      <div className="ob-dots" aria-hidden="true">
        <span className={n === 1 ? 'is-on' : 'is-done'} />
        <span className={n === 2 ? 'is-on' : ''} />
      </div>
      <span className="sr-only">Step {n} of 2</span>
      <div className="ob-top-r">
        {/* A step's Skip leaves: it never starts the music (data-no-music). */}
        <button className="ob-pill ob-skip-s" type="button" data-no-music="" onClick={onSkip}>
          Skip
        </button>
        <MusicPill music={music} onToggle={onMusic} reserve={musicSlot} />
      </div>
    </div>
  );
}

/** How Nigi arrives at the anchor: travelling from the story's end frame, or fading in. */
interface Arrival {
  kind: 'travel' | 'fade';
  from: NigiSpot | null;
  key: number;
}

/** The anchor (D122): Nigi and its bubble, the pair centred above the step. */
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
  // FLIP: measure where Nigi is now, start it exactly where the story drew it, and let it travel (300) after a
  // 90 ms wait and a 60 ms crouch; then it lands (180). Skip intro: it fades in (240) and lands.
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el || !arrival || reduced || !canAnimate()) return;
    const land = el.querySelector<HTMLElement>('.ob-nigi-land');
    let move: Animation;
    if (arrival.kind === 'travel' && arrival.from) {
      const to = el.getBoundingClientRect();
      const f = arrival.from;
      const k = f.size / to.width;
      const dx = f.left - to.left;
      const dy = f.top - to.top;
      const src = `translate(${dx}px, ${dy}px) scale(${k})`;
      const crouch = `translate(${dx}px, ${dy + f.size * 0.04}px) scale(${k}, ${k * 0.96})`;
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
  return (
    <div className="ob-anchor">
      <div className="ob-nigi" ref={boxRef} aria-hidden="true">
        <div className="ob-nigi-land">
          <div key={nigi.move.key} className={nigi.move.name === 'none' ? 'ob-nigi-body' : `ob-nigi-body is-${nigi.move.name}`}>
            <NigiPose pose={nigi.pose} />
          </div>
        </div>
      </div>
      <p className={late ? 'ob-bubble is-late' : 'ob-bubble'} role="status">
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
  const placed = useRef(false);

  // Focus moves at the press (D122), even while the content is still fading in.
  useEffect(() => {
    headRef.current?.focus({ preventScroll: true });
  }, []);

  // The highlight slides to the picked row or tile (transform only, x and y; its size is set, not animated). Its
  // first placement and a resize jump straight there.
  useLayoutEffect(() => {
    const list = listRef.current;
    const hl = hlRef.current;
    if (!list || !hl) return;
    const place = (slide: boolean) => {
      const row = list.querySelector<HTMLElement>(`[data-xp="${goal}"]`);
      if (!row) return;
      if (!slide) hl.style.transition = 'none';
      hl.style.width = `${row.offsetWidth}px`;
      hl.style.height = `${row.offsetHeight}px`;
      hl.style.transform = `translate(${row.offsetLeft}px, ${row.offsetTop}px)`;
      if (!slide) {
        void hl.offsetWidth;
        hl.style.transition = '';
      }
    };
    place(placed.current);
    placed.current = true;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(list);
    return () => ro.disconnect();
  }, [goal]);

  function pick(g: DailyGoal) {
    onPick(g);
    haptic(8);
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
                <span className="ob-xp">
                  <span className="ob-xp-n">{g}</span> <span className="ob-xp-u">XP a day</span>
                </span>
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
  onStart,
  saving,
  error,
  startRef,
  reduced,
  nigi,
}: {
  picked: string[];
  typed: string[];
  onChange: (picked: string[], typed: string[]) => void;
  onStart: () => void;
  saving: boolean;
  error: string;
  startRef: RefObject<HTMLButtonElement | null>;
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
      // Unpicking: a tick, and Nigi stays still.
      haptic(8);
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
    haptic(8);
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
    // Cleaned again after the cut, so a cut never leaves a space at the end (the saved list must be trimmed).
    const label = existing ?? cleanSubject(name.slice(0, MAX_SUBJECT_LENGTH));
    const nextTyped = existing ? typed : [...typed, label];
    const next = [...picked, label];
    haptic(8);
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
      <div className="ob-foot is-last">
        <button ref={startRef} className="btn btn-primary" type="button" onClick={onStart} disabled={saving}>
          Start learning
        </button>
        <p className="ob-save-err" role="alert">
          {error}
        </p>
      </div>
    </>
  );
}

export function Onboarding({ onSkip, onSaved, leaving }: { onSkip: () => void; onSaved: () => void; leaving: boolean }) {
  const { db } = useApp();
  const reduced = useMediaQuery(REDUCED);
  const [first] = useState(startStep);
  const [step, setStep] = useState<Step>(first);
  /** Which way the step content slides in (12px from the right going forward, from the left on Back). */
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  /** Re-keys the step content (Nigi and the top bar stay). */
  const [stepKey, setStepKey] = useState(0);
  const [goal, setGoal] = useState<DailyGoal>(100);
  const [picked, setPicked] = useState<string[]>([]);
  const [typed, setTyped] = useState<string[]>([]);
  const [nigi, setNigi] = useState<NigiState>(() => entryNigi(first));
  /** The story while it plays, and for a moment after, as an inert layer fading over Goal. */
  const [story, setStory] = useState<{ leaving: 'travel' | 'skip' | null } | null>(() => (first === 'story' ? { leaving: null } : null));
  const [arrival, setArrival] = useState<Arrival | null>(null);
  /** The step whose content waits 210 ms for the story to clear (Nigi's travel). */
  const [lateKey, setLateKey] = useState(-1);
  // D116: once Start learning has saved and the page fills, nothing behind the fill can be reached.
  const [fill, setFill] = useState<{ from: DOMRect | null; pose: Pose } | null>(null);
  /** Start learning is saving: Back and Skip wait (CR-13 m5). */
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const savingRef = useRef(false);
  const alive = useRef(true);
  const seq = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const animsRef = useRef<Animation[]>([]);
  const timers = useRef<number[]>([]);
  const { engine, view: music } = useMusic(first === 'story' ? 1000 : 0);

  useEffect(() => {
    alive.current = true;
    const list = timers.current;
    return () => {
      alive.current = false;
      list.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // Each step starts at the top (a phone keeps the old scroll otherwise).
  useEffect(() => {
    if (rootRef.current) rootRef.current.scrollTop = 0;
  }, [step]);

  // The story goes once it has faded.
  const storyLeaving = story?.leaving ?? null;
  useEffect(() => {
    if (!storyLeaving) return;
    const id = window.setTimeout(() => setStory(null), reduced ? 150 : STORY_FADE_MS[storyLeaving]);
    return () => window.clearTimeout(id);
  }, [storyLeaving, reduced]);

  const api: NigiApi = {
    say: (line) => setNigi((n) => ({ ...n, line })),
    react: (pose) => setNigi((n) => ({ ...n, pose: pose ?? n.pose, move: { name: reduced ? 'none' : 'hop', key: n.move.key + 1 } })),
  };

  /** Any new input first ends what's still running (D122). */
  function settleAll() {
    timers.current.splice(0).forEach((t) => window.clearTimeout(t));
    for (const a of animsRef.current) a.finish();
    animsRef.current = [];
  }

  /** To a step: its content enters; Nigi's pose changes only with a nod-hop. */
  function go(next: Step, way: 'fwd' | 'back', pose: Pose, line: string) {
    settleAll();
    seq.current += 1;
    setStepKey(seq.current);
    setDir(way);
    setStep(next);
    setNigi((n) => ({ ...n, line, pose, move: n.pose !== pose ? { name: reduced ? 'none' : 'hop', key: n.move.key + 1 } : n.move }));
  }

  /** From the story to Goal: Nigi travels from the end frame ("I want to learn"), or fades in (Skip intro, Esc). */
  function toGoal(how: 'travel' | 'skip', from: NigiSpot | null) {
    const travel = how === 'travel' && from !== null && !reduced && canAnimate();
    engine.setPaused(false);
    setStory({ leaving: travel ? 'travel' : 'skip' });
    seq.current += 1;
    setArrival({ kind: travel ? 'travel' : 'fade', from, key: seq.current });
    if (travel) setLateKey(seq.current + 1);
    go('goal', 'fwd', 'calm', GOAL_FIRST);
  }

  function toSubjects() {
    // The line changes in the same bubble at once; 120 ms in, the pose changes to the cheer with a nod-hop.
    go('subjects', 'fwd', nigi.pose, SUBJECTS_FIRST);
    timers.current.push(window.setTimeout(() => api.react('cheer'), reduced ? 0 : SUBJECTS_POSE_AT));
  }

  function skip() {
    engine.leave(FADE.skipOut);
    onSkip();
  }

  async function start() {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await saveOnboarding(db, { goal, subjects: picked });
    } catch {
      if (!alive.current) return;
      setError('Not saved. Try again.');
      savingRef.current = false;
      setSaving(false);
      // The button turns on again in this render; focus goes back to it.
      window.setTimeout(() => startRef.current?.focus(), 0);
      return;
    }
    // CR-13 m5: onboarding went meanwhile: nothing fills, nothing is scheduled, nothing navigates.
    if (!alive.current) return;
    markOnboarded();
    haptic([12, 80, 20]);
    engine.leave(reduced ? FADE.fillOutReduced : FADE.fillOut);
    setFill({ from: boxRef.current?.getBoundingClientRect() ?? null, pose: nigi.pose });
    timers.current.push(window.setTimeout(onSaved, reduced ? STILL_MS : FILL_MS + CHEER_MS));
  }

  // The first tap or click inside onboarding starts the music (resume() inside this handler, D179). Not the Music
  // pill (it starts it itself), not a step's Skip (it leaves), and not a radio moved with the arrow keys (a click
  // with no pointer): bare keys never start it.
  const onGesture = useCallback(
    (e: ReactPointerEvent<HTMLDivElement> | ReactMouseEvent<HTMLDivElement>) => {
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('[data-no-music], [data-music-btn]')) return;
      if (e.type === 'click' && e.detail === 0 && t instanceof HTMLInputElement && t.type === 'radio') return;
      engine.gesture();
    },
    [engine],
  );
  const onMusic = useCallback(() => engine.toggle(), [engine]);
  const onPaused = useCallback((p: boolean) => engine.setPaused(p), [engine]);

  // CR h1: leaving after the fill, only the fixed fill is drawn (fading over Today), never the full-height root,
  // so Today gains no extra height or scrollbar for those 250 ms.
  if (leaving && fill) return <FinaleFill from={null} reduced={reduced} leaving />;

  const filling = fill !== null;
  const stepClass = ['ob-step', `is-${dir}`, stepKey === lateKey ? 'is-late' : ''].filter(Boolean).join(' ');
  // Kept for good once the questions came from the story (their entrance runs once, and must keep its delay to the
  // end): after Nigi's travel the top bar waits for the story to clear; with reduced motion everything does.
  const obClass = ['ob', `is-${step}`, filling ? 'is-filling' : '', arrival ? 'is-after-story' : '', arrival?.kind === 'travel' ? 'is-after-travel' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={rootRef}
      className={leaving ? 'ob-root is-leaving' : 'ob-root'}
      data-theme="snow"
      data-step={step}
      data-music={music.state}
      onPointerUpCapture={onGesture}
      onClickCapture={onGesture}
    >
      {step !== 'story' && (
        <div className={obClass} inert={filling || undefined}>
          <TopBar
            step={step}
            onBack={() => go('goal', 'back', 'calm', GOAL_FIRST)}
            onSkip={skip}
            inert={saving}
            music={music}
            onMusic={onMusic}
            musicSlot={engine.allowed}
          />
          <div className="ob-comp">
            <Anchor nigi={nigi} arrival={arrival} reduced={reduced} boxRef={boxRef} animsRef={animsRef} />
            <div className={stepClass} key={stepKey}>
              {step === 'goal' && <GoalStep goal={goal} onPick={setGoal} onContinue={toSubjects} reduced={reduced} nigi={api} />}
              {step === 'subjects' && (
                <SubjectsStep
                  picked={picked}
                  typed={typed}
                  reduced={reduced}
                  nigi={api}
                  saving={saving}
                  error={error}
                  startRef={startRef}
                  onStart={() => void start()}
                  onChange={(p, t) => {
                    setPicked(p);
                    setTyped(t);
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}
      {story && (
        // Re-keyed by reduced motion: a change of that setting starts the story again in the right mode.
        <Intro
          key={reduced ? 'still' : 'motion'}
          reduced={reduced}
          leaving={story.leaving}
          onSkip={() => toGoal('skip', null)}
          onLearn={(spot) => toGoal('travel', spot)}
          music={music}
          musicSlot={engine.allowed}
          onMusic={onMusic}
          onPaused={onPaused}
        />
      )}
      {fill && <FinaleFill from={fill.from} pose={fill.pose} reduced={reduced} />}
    </div>
  );
}
