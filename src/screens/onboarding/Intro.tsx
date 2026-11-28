// Nigi's intro story (D96-D100 as changed by D106-D108, D111, D122): five shots, captions as big app
// text fading in line by line, Skip intro and Next always there (Skip intro is the first focus).
// D122: no auto-advance. Each shot plays once, then settles (end pose, every caption, its story-bar
// segment full) and waits. Next, a tap on the frame, Enter, Space or → settles a playing shot at once,
// and on a settled shot goes on to the next one; Esc is Skip intro. Nothing loops (the rain is bounded).
// Under each clip the drawn scene runs the same story in code, so a clip that can't play (missing,
// slow, offline, Save-Data, prefers-reduced-data, ?clips=0) changes nothing but the picture.
// Reduced motion: no video, no keyframes; each shot is its settled still, changed with a 150 ms fade.
// Layout (nigi.css): full-bleed on phones, framed on tablets, and from 64em (or a landscape phone) the
// frame on the left with the captions, Next and Skip intro in a column beside it, on the same grid as
// the questions, so Nigi in the frame and Nigi on Goal sit in the same place.
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { NigiPose } from '../../components/Nigi';

/**
 * The clips' playback speed (D113: back to 1.0x; the take2 shots are already 5 s shorter). Caption
 * times, shot lengths and the drawn fallback's moves are written in clip seconds and scale from this.
 */
export const PLAYBACK_RATE = 1;
/** A time in clip seconds, as wall-clock milliseconds at PLAYBACK_RATE. */
const wall = (s: number) => Math.round((s * 1000) / PLAYBACK_RATE);
/** D113: a shot's last caption stays at least this long; past the clip's end its last frame holds. */
export const LAST_CAPTION_MIN_MS = 1600;

interface Cap {
  at: number;
  text: string;
}
interface Shot {
  bg: 'snow' | 'ink';
  /** Seconds of clip (take2: 4.04, 6.04, 5.04, 6.04, 4.04 s as probed). */
  dur: number;
  /** A code transition before the clip starts: lights out (800 ms) or lights on (600 ms). */
  lead: number;
  caps: Cap[];
}

// D108's lines, exactly. **x** is the bold word, drawn in Cobalt on Snow. Times follow take2's beats
// (D113): shot 2's second line as the last card fades, shot 3's line as Nigi perks up just before the
// bulb pops (3.2 s), shot 4's second line as the first card comes back.
export const SHOTS: Shot[] = [
  { bg: 'snow', dur: 4, lead: 0, caps: [{ at: 0.4, text: 'Have you ever felt like you forget **everything**?' }] },
  {
    bg: 'ink',
    dur: 6,
    lead: 800,
    caps: [
      { at: 0.4, text: 'You study all night for the test…' },
      { at: 3.2, text: "…and a week later, it's gone." },
    ],
  },
  { bg: 'ink', dur: 5, lead: 0, caps: [{ at: 2.0, text: "Wait. What if you didn't have to forget?" }] },
  {
    bg: 'snow',
    dur: 6,
    lead: 600,
    caps: [
      { at: 0.3, text: "It's called **spaced repetition**." },
      { at: 2.5, text: "Each card comes back right before you'd forget it." },
    ],
  },
  {
    bg: 'snow',
    dur: 4,
    lead: 0,
    caps: [
      { at: 0.3, text: 'Short gaps at first. Longer ones once it sticks.' },
      { at: 2.0, text: "Let's set you up." },
    ],
  },
];

const plain = (t: string) => t.replace(/\*\*/g, '');
/** D122's bounded rain: shot 2 rains 7 cycles of 700 ms from its 800 ms lead (gone by 6.39 s); shot 3 rains 5, cut off at the bulb pop. */
const RAIN_CYCLES: Record<number, number> = { 1: 7, 2: 5 };
const capTime = (shot: number, i: number) => SHOTS[shot].lead + wall(SHOTS[shot].caps[i].at);
/** The shot's wall length: its lead and clip, held longer if the last caption needs it (D113). */
export const shotLength = (shot: number) => {
  const sh = SHOTS[shot];
  return Math.max(sh.lead + wall(sh.dur), capTime(shot, sh.caps.length - 1) + LAST_CAPTION_MIN_MS);
};
/** The whole intro at PLAYBACK_RATE, in ms, if nobody taps (the onboarding hand-off comes after). */
export const introLength = () => SHOTS.reduce((sum, _, i) => sum + shotLength(i), 0);
/** The last caption due at `ms` into the shot (-1 before the first). */
function capAt(shot: number, ms: number): number {
  let c = -1;
  SHOTS[shot].caps.forEach((_, i) => {
    if (capTime(shot, i) <= ms) c = i;
  });
  return c;
}

/** The clips are left out for Save-Data, prefers-reduced-data, offline, and ?clips=0 (QA, the e2e). */
function clipsAllowed(): boolean {
  if (new URLSearchParams(location.search).get('clips') === '0') return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return false;
  if (window.matchMedia?.('(prefers-reduced-data: reduce)').matches) return false;
  if (navigator.onLine === false) return false;
  return true;
}

const clipUrl = (shot: number) => `${import.meta.env.BASE_URL}nigi/shot-${shot + 1}.mp4`;

/** Dev only (screenshots): ?shot=2&cap=2 starts at shot 2's second caption. */
function devStart(): { shot: number; seek: number } {
  if (!import.meta.env.DEV) return { shot: 0, seek: 0 };
  const q = new URLSearchParams(location.search);
  const n = Math.min(5, Math.max(1, Number(q.get('shot')) || 1)) - 1;
  const c = Number(q.get('cap')) || 0;
  if (!q.get('shot')) return { shot: 0, seek: 0 };
  const i = Math.min(SHOTS[n].caps.length, Math.max(1, c)) - 1;
  return { shot: n, seek: c ? capTime(n, i) : 0 };
}

interface State {
  shot: number;
  /** The last caption showing (-1 before the first). Captions accumulate within a shot. */
  cap: number;
  /** Where the shot's clock starts, in ms (shotLength when the shot was settled at once). */
  seek: number;
  /** Bumped when the scene must redraw from `seek` (a new shot, or a shot settled at once). */
  run: number;
  /** Played through (or settled at once): end pose, every caption, the segment full; nothing runs. */
  settled: boolean;
}
type Action =
  | { type: 'go'; shot: number; still: boolean }
  | { type: 'cap'; cap: number }
  /** The shot reached its length on its own: nothing is redrawn. */
  | { type: 'settled' }
  /** A tap mid-shot: the drawn end state at --seek: shotLength, and the remaining lines fade in. */
  | { type: 'settle-now' };

const lastCap = (shot: number) => SHOTS[shot].caps.length - 1;

function reduce(s: State, a: Action): State {
  switch (a.type) {
    case 'cap':
      return a.cap > s.cap ? { ...s, cap: a.cap } : s;
    case 'settled':
      return { ...s, cap: lastCap(s.shot), settled: true };
    case 'settle-now':
      return { ...s, seek: shotLength(s.shot), cap: lastCap(s.shot), settled: true, run: s.run + 1 };
    case 'go':
      return a.still
        ? { shot: a.shot, seek: shotLength(a.shot), cap: lastCap(a.shot), settled: true, run: s.run + 1 }
        : { shot: a.shot, seek: 0, cap: capAt(a.shot, 0), settled: false, run: s.run + 1 };
  }
}

// ---------- Captions ----------

/**
 * One line, fading in whole (520 ms ease-out, nigi.css `.ob-line.is-in`) once it's due. A line not yet
 * due keeps its space (hidden), so nothing shifts when the next one fades in. Split into words only so
 * the bold words can be Cobalt. Visual only: the live region has the lines.
 */
function Line({ text, shown }: { text: string; shown: boolean }) {
  // Words with the space before them; punctuation right after a bold word stays attached ("everything?").
  const words: { w: string; b: boolean; gap: boolean }[] = [];
  let gap = false;
  text.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
    const b = part.startsWith('**');
    for (const piece of (b ? part.slice(2, -2) : part).split(/(\s+)/)) {
      if (!piece) continue;
      if (/^\s+$/.test(piece)) gap = true;
      else {
        words.push({ w: piece, b, gap: gap && words.length > 0 });
        gap = false;
      }
    }
  });
  const out: ReactNode[] = [];
  words.forEach((x, i) => {
    if (x.gap) out.push(' ');
    out.push(
      <span key={i} className={x.b ? 'ob-w is-b' : 'ob-w'}>
        {x.w}
      </span>,
    );
  });
  return <p className={shown ? 'ob-line is-in' : 'ob-line'}>{out}</p>;
}

// ---------- The drawn scenes (1080x1920, the clip's frame) ----------

const W = 1080;
const H = 1920;
const NB = 620;
const NX = (W - NB) / 2;
const NY = H * 0.4 - NB * 0.62;

/**
 * Where the drawn Nigi sits on screen, from the scene's box: the scene is 1080x1920 drawn with
 * `xMidYMid slice`, and Nigi is the 620-unit square at (NX, NY). Used for Nigi's travel to and from
 * the questions' anchor (D122): 57.4% of the frame's width, its top at 20% of the height.
 */
export function poseRectIn(box: DOMRect): DOMRect {
  const k = Math.max(box.width / W, box.height / H);
  const ox = box.left + (box.width - W * k) / 2;
  const oy = box.top + (box.height - H * k) / 2;
  return new DOMRect(ox + NX * k, oy + NY * k, NB * k, NB * k);
}
const t = (ms: number) => ({ '--at': `${ms}ms` }) as CSSProperties;
/** A move at `sec` clip seconds into the shot, after its lead: scales with PLAYBACK_RATE like the captions. */
const at = (shot: number, sec: number) => t(SHOTS[shot].lead + wall(sec));

function Pose({ pose, className, style }: { pose: string; className?: string; style?: CSSProperties }) {
  return (
    <g className={className} style={style}>
      <svg x={NX} y={NY} width={NB} height={NB} viewBox="0 0 64 64">
        <use href={`#ng-a-${pose}`} />
      </svg>
    </g>
  );
}

interface CardAt {
  x: number;
  y: number;
  w: number;
  r: number;
}
const S4_CARDS: CardAt[] = [
  { x: 175, y: 330, w: 160, r: -16 },
  { x: 745, y: 300, w: 160, r: 14 },
  { x: 460, y: 160, w: 160, r: -4 },
];
const S5_CARDS: CardAt[] = [
  { x: 745, y: 905, w: 150, r: -3 },
  { x: 750, y: 887, w: 150, r: 2 },
  { x: 755, y: 869, w: 150, r: 6 },
];

function Card({ c, className, style }: { c: CardAt; className?: string; style?: CSSProperties }) {
  const h = (c.w * 24) / 34;
  return (
    <g className={className} style={style}>
      <g transform={`rotate(${c.r} ${c.x + c.w / 2} ${c.y + h / 2})`}>
        <use href="#ng-card-plain" x={c.x} y={c.y} width={c.w} height={h} />
      </g>
    </g>
  );
}

const Bulb = ({ className, style }: { className?: string; style?: CSSProperties }) => (
  <g className={className} style={style}>
    <use href="#ng-bulb" x={W / 2 + 30} y={NY - 70} width={270} height={304} />
  </g>
);

// Where the cloud's puffs fly when it bursts at the bulb pop (D113), from the cloud's middle.
const PUFFS = [
  { dx: -250, dy: 10, r: 46 },
  { dx: 230, dy: -20, r: 40 },
  { dx: -130, dy: -80, r: 34 },
  { dx: 120, dy: -90, r: 38 },
  { dx: 270, dy: 110, r: 30 },
  { dx: -280, dy: 130, r: 28 },
];

/**
 * D122: the rain is bounded. Each drop falls `cycles` times from `rainAt` (ms into the shot) and ends
 * transparent, so a settled shot shows the cloud with no drops, and nothing runs forever.
 */
function Cloud({
  rain,
  rainAt = 0,
  cycles = 0,
  burstAt,
  className,
  style,
}: {
  rain: boolean;
  rainAt?: number;
  cycles?: number;
  burstAt?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const drops = [400, 450, 505, 560, 615, 665, 430, 590];
  const burst = burstAt !== undefined;
  return (
    <g className={className} style={style}>
      <g className={burst ? 'ob-a ob-cloud-burst' : undefined} style={burst ? t(burstAt) : undefined}>
        <use href="#ng-cloud" x={350} y={120} width={380} height={225} />
      </g>
      {burst &&
        PUFFS.map((p, i) => (
          <g key={i} className="ob-a ob-puff" style={{ '--at': `${burstAt + 40 * i}ms`, '--dx': `${p.dx}px`, '--dy': `${p.dy}px` } as CSSProperties}>
            <circle cx={540} cy={230} r={p.r} fill="#FFFFFF" stroke="#FFFFFF" strokeWidth={14} />
            <circle cx={540} cy={230} r={p.r} fill="#D5D9E2" stroke="#2B2530" strokeWidth={6} />
          </g>
        ))}
      {rain && (
        <g className={burst ? 'ob-a ob-rain-stop' : undefined} style={burst ? t(burstAt) : undefined}>
          {drops.map((x, i) => (
            <g key={i} className="ob-drop" style={{ '--d': `${(i * 137) % 700}ms`, '--at': `${rainAt}ms`, '--n': cycles } as CSSProperties}>
              <use href="#ng-drop" x={x} y={300 + (i % 3) * 18} width={36} height={54} />
            </g>
          ))}
        </g>
      )}
    </g>
  );
}

function SceneSvg({ children }: { children: ReactNode }) {
  return (
    <svg className="ob-scene-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

/**
 * A shot's drawn scene, timed to take2's beats in clip seconds (`at`). `still` is reduced motion's
 * end frame: no keyframes. Past the clip's end every move holds its end pose (fill-mode both).
 */
function Scene({ shot, still }: { shot: number; still: boolean }) {
  if (shot === 0) {
    // Hello (--t-greet, 900 ms, once): a nod-hop from 1.2 s, the pose switches to wave as it lands
    // (360 ms later), then a 540 ms wave with two swings.
    return still ? (
      <SceneSvg>
        <Pose pose="wave" />
      </SceneSvg>
    ) : (
      <SceneSvg>
        <g className="ob-a ob-hop" style={at(0, 1.2)}>
          <Pose pose="calm" className="ob-a ob-off" style={at(0, 1.56)} />
          <Pose pose="wave" className="ob-a ob-on ob-wave" style={at(0, 1.56)} />
        </g>
      </SceneSvg>
    );
  }
  if (shot === 1) {
    // Forgetting: the rain cloud is there from the start, two cards fall away, Nigi turns sad.
    return (
      <>
        <SceneSvg>
          {still ? (
            <>
              <Cloud rain />
              <Pose pose="sad" />
            </>
          ) : (
            <>
              <Card c={{ x: 180, y: -60, w: 170, r: -14 }} className="ob-a ob-fall" style={at(1, 0.3)} />
              <Card c={{ x: 730, y: -120, w: 160, r: 12 }} className="ob-a ob-fall" style={at(1, 0.9)} />
              <Cloud rain rainAt={SHOTS[1].lead} cycles={RAIN_CYCLES[1]} className="ob-a ob-cloud-in" style={at(1, 0)} />
              <Pose pose="lookup" className="ob-a ob-off" style={at(1, 3.2)} />
              <g className="ob-a ob-on" style={at(1, 3.2)}>
                <Pose pose="sad" className="ob-a ob-sigh" style={at(1, 3.6)} />
              </g>
            </>
          )}
        </SceneSvg>
        {!still && (
          <div className="ob-lights-out" aria-hidden="true">
            <SceneSvg>
              <Pose pose="wave" />
            </SceneSvg>
          </div>
        )}
      </>
    );
  }
  if (shot === 2) {
    // Discovery: still raining; Nigi looks up (2.2 s), then the bulb pops, the cloud bursts into puffs
    // and the rain stops (3.2 s), as in take2.
    const pop = SHOTS[2].lead + wall(3.2);
    return still ? (
      <SceneSvg>
        <Bulb />
        <Pose pose="idea" />
      </SceneSvg>
    ) : (
      <SceneSvg>
        <Cloud rain cycles={RAIN_CYCLES[2]} burstAt={pop} />
        <Bulb className="ob-a ob-pop" style={t(pop)} />
        <Pose pose="sad" className="ob-a ob-off" style={at(2, 2.2)} />
        <g className="ob-a ob-on" style={at(2, 2.2)}>
          <Pose pose="lookup" className="ob-a ob-off" style={t(pop)} />
        </g>
        <g className="ob-a ob-on" style={t(pop)}>
          <Pose pose="idea" className="ob-a ob-perk" style={t(pop)} />
        </g>
      </SceneSvg>
    );
  }
  if (shot === 3) {
    // Each card flies out from Nigi and comes back, each gap longer than the last (widening gaps):
    // back at about 2.5, 3.6 and 4.6 s, then Nigi cheers with the three cards beside it.
    const flights = [
      { at: 0.8, len: 1.7 },
      { at: 1.2, len: 2.4 },
      { at: 1.6, len: 3.0 },
    ];
    return (
      <>
        <div className="ob-lights-under" aria-hidden="true">
          <SceneSvg>
            <Bulb />
            <Pose pose="idea" />
          </SceneSvg>
        </div>
        <div className={still ? 'ob-layer' : 'ob-layer ob-lights-on'}>
          <SceneSvg>
            {still ? (
              <>
                {S4_CARDS.map((c, i) => (
                  <Card key={i} c={c} />
                ))}
                <Pose pose="cheer" />
              </>
            ) : (
              <>
                <Bulb className="ob-a ob-fade-out" style={at(3, 0.1)} />
                {S4_CARDS.map((c, i) => {
                  const h = (c.w * 24) / 34;
                  const dx = 540 - (c.x + c.w / 2);
                  const dy = 720 - (c.y + h / 2);
                  const f = flights[i];
                  return (
                    <Card
                      key={i}
                      c={c}
                      className="ob-a ob-fly"
                      style={{ ...at(3, f.at), '--len': `${wall(f.len)}ms`, '--dx': `${dx}px`, '--dy': `${dy}px`, '--ox': `${-dx * 0.6}px`, '--oy': `${-dy * 0.6 - 120}px` } as CSSProperties}
                    />
                  );
                })}
                <Pose pose="idea" className="ob-a ob-off" style={at(3, 0.7)} />
                <g className="ob-a ob-on" style={at(3, 0.7)}>
                  <Pose pose="calm" className="ob-a ob-off" style={at(3, 5.0)} />
                  <g className="ob-a ob-hop" style={at(3, 2.4)}>
                    <g className="ob-a ob-hop2" style={at(3, 3.5)}>
                      <g className="ob-a ob-hop3" style={at(3, 4.5)}>
                        <Pose pose="cheer" className="ob-a ob-on" style={at(3, 5.0)} />
                      </g>
                    </g>
                  </g>
                </g>
              </>
            )}
          </SceneSvg>
        </div>
      </>
    );
  }
  // Shot 5: Nigi cheers, the three cards stack beside it, then Nigi settles calm and looks at you.
  // Nigi is one group (.ob-nigi-g), so it can hide while the same drawing travels to Goal and back.
  return still ? (
    <SceneSvg>
      {S5_CARDS.map((c, i) => (
        <Card key={i} c={c} />
      ))}
      <g className="ob-nigi-g">
        <Pose pose="calm" />
      </g>
    </SceneSvg>
  ) : (
    <SceneSvg>
      {S5_CARDS.map((c, i) => {
        const from = S4_CARDS[i];
        return (
          <Card
            key={i}
            c={c}
            className="ob-a ob-stack"
            style={{ ...at(4, 0.9 + i * 0.15), '--dx': `${from.x - c.x}px`, '--dy': `${from.y - c.y}px` } as CSSProperties}
          />
        );
      })}
      <g className="ob-nigi-g">
        <g className="ob-a ob-cheer" style={at(4, 0.1)}>
          <Pose pose="cheer" className="ob-a ob-off" style={at(4, 2.6)} />
        </g>
        <Pose pose="calm" className="ob-a ob-on" style={at(4, 2.6)} />
      </g>
    </SceneSvg>
  );
}

// ---------- The clips ----------

/**
 * One <video> per shot, loaded one ahead: shot 1 when the intro opens, each next shot when the one
 * before starts. Hidden until `playing`, so the drawn scene underneath is the poster (no black flash).
 * It plays once and holds its last frame; a shot settled at once (or opened settled) shows the drawn
 * end state instead of a paused frame.
 */
function Clip({ shot, run, seek }: { shot: number; run: number | null; seek: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const ready = useRef(false);
  const failed = useRef(false);
  const past = seek >= SHOTS[shot].lead + wall(SHOTS[shot].dur) - 50;

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    v.defaultPlaybackRate = PLAYBACK_RATE;
    v.playbackRate = PLAYBACK_RATE;
  }, []);

  // Its turn: plays only if it can play through now (or within the first second, while the drawn
  // scene runs underneath); otherwise this shot stays drawn. The next shot tries again.
  useEffect(() => {
    const v = ref.current;
    if (!v || run === null || failed.current) return;
    if (past) {
      v.pause();
      return;
    }
    let joined = false;
    let timer = 0;
    let late: (() => void) | null = null;
    const origin = performance.now() - seek;
    const play = () => {
      if (joined || failed.current) return;
      joined = true;
      const into = ((performance.now() - origin - SHOTS[shot].lead) / 1000) * PLAYBACK_RATE;
      // Past the clip's end (the last caption's hold): play() would restart it, so the scene stays drawn.
      if (Number.isFinite(v.duration) && into >= v.duration - 0.05) return;
      try {
        v.playbackRate = PLAYBACK_RATE;
        v.currentTime = Math.max(0, into);
      } catch {
        // seeking can throw before metadata; the scene underneath carries on
      }
      v.play().catch(() => {
        failed.current = true;
        setOn(false);
      });
    };
    const begin = () => {
      if (ready.current || v.readyState >= 4) play();
      else {
        const onLate = () => {
          if (performance.now() - origin - SHOTS[shot].lead < 1000) play();
        };
        late = onLate;
        v.addEventListener('canplaythrough', onLate, { once: true });
        timer = window.setTimeout(() => v.removeEventListener('canplaythrough', onLate), 1000);
      }
    };
    const t0 = window.setTimeout(begin, Math.max(0, SHOTS[shot].lead - seek));
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(timer);
      // CR m4: a listener still waiting for canplaythrough must not play this shot after it's gone.
      if (late) v.removeEventListener('canplaythrough', late);
      v.pause();
    };
  }, [run, seek, shot, past]);

  return (
    <video
      ref={ref}
      className={on && run !== null && !past ? 'ob-clip is-on' : 'ob-clip'}
      src={clipUrl(shot)}
      muted
      playsInline
      preload="auto"
      disablePictureInPicture
      aria-hidden="true"
      tabIndex={-1}
      onCanPlayThrough={() => {
        ready.current = true;
      }}
      onPlaying={() => setOn(true)}
      onWaiting={() => setOn(false)}
      onError={() => {
        failed.current = true;
        setOn(false);
      }}
    />
  );
}

// ---------- The intro ----------

/** --nigi-out, for Nigi's travel and landing (D122: travel 300 ms, settle 180 ms). */
export const NIGI_OUT = 'cubic-bezier(.2, .8, .2, 1)';
export const TRAVEL_MS = 300;
export const SETTLE_MS = 180;
/** The landing: a little squash at 35%, then back. */
export const SETTLE_FRAMES: Keyframe[] = [{ transform: 'none' }, { transform: 'scale(1.035, .965)', offset: 0.35 }, { transform: 'none' }];
/** Captions exit before the next shot (D122). */
const CAPTION_EXIT_MS = 150;

export const canAnimate = () => typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';

/** Back on Goal (D122): the intro reopens on shot 5, settled and drawn; Nigi travels back from here. */
export interface IntroReturn {
  from: DOMRect | null;
}

function initialState(reduced: boolean, back: IntroReturn | null): State {
  const last = SHOTS.length - 1;
  if (back) return { shot: last, seek: shotLength(last), cap: lastCap(last), run: 0, settled: true };
  const d = devStart();
  if (reduced) return { shot: d.shot, seek: shotLength(d.shot), cap: lastCap(d.shot), run: 0, settled: true };
  return { shot: d.shot, seek: d.seek, cap: capAt(d.shot, d.seek), run: 0, settled: d.seek >= shotLength(d.shot) };
}

export function Intro({
  reduced,
  back,
  leaving,
  onFinish,
  onSkip,
}: {
  reduced: boolean;
  back: IntroReturn | null;
  /** Leaving for Goal: an inert overlay while its parts fade ('travel' keeps Nigi's spot for the move). */
  leaving: 'travel' | 'skip' | null;
  /** Next on the settled last shot, with where Nigi is drawn on screen. */
  onFinish: (from: DOMRect | null) => void;
  /** Skip intro, or Esc: to Goal (D98). */
  onSkip: () => void;
}) {
  const [state, dispatch] = useReducer(reduce, null, () => initialState(reduced, back));
  const [clips] = useState(() => !reduced && back === null && clipsAllowed());
  const [loadedUpTo, setLoadedUpTo] = useState(0);
  /** The captions are fading out before the next shot. */
  const [exiting, setExiting] = useState(false);
  const exitTimer = useRef(0);
  /** Back on Goal: Nigi's drawing travels from Goal's anchor to its place in the frame, then lands. */
  const [returning, setReturning] = useState(() => !reduced && back?.from != null && canAnimate());
  const travel = useRef<Animation | null>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const travelerRef = useRef<HTMLDivElement>(null);
  const { shot, cap, seek, run, settled } = state;
  const s = SHOTS[shot];
  const last = SHOTS.length - 1;

  // Skip intro is the first focus (D98); back from Goal, focus is on Next (D122).
  useEffect(() => {
    (back ? nextRef : skipRef).current?.focus({ preventScroll: true });
    // Once, on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The shot's clock: each caption at its time, then the shot settles. Nothing advances by itself.
  useEffect(() => {
    if (settled || leaving) return;
    const timers: number[] = [];
    SHOTS[shot].caps.forEach((_, i) => {
      const at = capTime(shot, i) - seek;
      if (at > 0) timers.push(window.setTimeout(() => dispatch({ type: 'cap', cap: i }), at));
    });
    timers.push(window.setTimeout(() => dispatch({ type: 'settled' }), Math.max(0, shotLength(shot) - seek)));
    return () => timers.forEach((x) => window.clearTimeout(x));
  }, [shot, seek, run, settled, leaving]);

  // The next clip starts loading when this shot starts.
  useEffect(() => {
    if (!clips) return;
    const id = window.setTimeout(() => setLoadedUpTo((n) => Math.max(n, shot + 1)), 0);
    return () => window.clearTimeout(id);
  }, [shot, clips]);

  useEffect(() => () => window.clearTimeout(exitTimer.current), []);

  // Back on Goal: the traveller starts on Goal's Nigi and moves (300) to the drawn Nigi's place, lands
  // (180), and the scene's own Nigi takes over. Without Web Animations, Nigi is simply there.
  useLayoutEffect(() => {
    const el = travelerRef.current;
    const scene = sceneRef.current;
    const from = back?.from;
    if (!returning || !el || !scene || !from) return;
    const to = poseRectIn(scene.getBoundingClientRect());
    el.style.left = `${to.left}px`;
    el.style.top = `${to.top}px`;
    el.style.width = `${to.width}px`;
    el.style.height = `${to.height}px`;
    const k = from.width / to.width;
    const move = el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${k})` }, { transform: 'none' }], {
      duration: TRAVEL_MS,
      easing: NIGI_OUT,
    });
    travel.current = move;
    move.onfinish = () => {
      el.style.transformOrigin = '50% 100%';
      const land = el.animate(SETTLE_FRAMES, { duration: SETTLE_MS, easing: NIGI_OUT });
      travel.current = land;
      land.onfinish = () => setReturning(false);
    };
    // The scene's own Nigi never depends on an animation's end event alone (cancellable-state-transitions).
    const fallback = window.setTimeout(() => setReturning(false), TRAVEL_MS + SETTLE_MS + 400);
    return () => {
      window.clearTimeout(fallback);
      move.onfinish = null;
      move.cancel();
      travel.current?.cancel();
    };
    // Once, on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nigiRect = useCallback(() => (sceneRef.current ? poseRectIn(sceneRef.current.getBoundingClientRect()) : null), []);

  const toNextShot = useCallback(() => {
    window.clearTimeout(exitTimer.current);
    exitTimer.current = 0;
    setExiting(false);
    dispatch({ type: 'go', shot: Math.min(last, shot + 1), still: reduced });
  }, [last, shot, reduced]);

  // Next, a frame tap, Enter, Space or →. Any input first ends what's running (D122).
  const next = useCallback(() => {
    if (leaving) return;
    if (returning) {
      travel.current?.cancel();
      setReturning(false);
    }
    if (exitTimer.current) {
      toNextShot();
      return;
    }
    if (!settled) {
      dispatch({ type: 'settle-now' });
      return;
    }
    if (shot === last) {
      onFinish(nigiRect());
      return;
    }
    if (reduced) {
      toNextShot();
      return;
    }
    setExiting(true);
    exitTimer.current = window.setTimeout(toNextShot, CAPTION_EXIT_MS);
  }, [leaving, returning, settled, shot, last, reduced, onFinish, nigiRect, toNextShot]);

  // Keys work wherever focus is (after a tap on the frame it's on the page): Esc is Skip intro, → is
  // Next, and Enter or Space are Next unless they're pressing a button (Skip intro or Next itself).
  useEffect(() => {
    if (leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      } else if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof Element && e.target.closest('button, a, input, textarea'))) {
        e.preventDefault();
        next();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [leaving, next, onSkip]);

  const spoken = s.caps
    .slice(0, cap + 1)
    .map((c) => plain(c.text))
    .join(' ');
  const page = ['ob-intro-page', `is-${s.bg}`, back ? 'is-return' : '', returning ? 'is-returning' : '', leaving ? `is-leaving is-leaving-${leaving}` : '']
    .filter(Boolean)
    .join(' ');
  const capClass = ['ob-cap', s.caps.length > 1 ? 'is-both' : '', exiting ? 'is-out' : '', reduced ? 'ob-fade' : ''].filter(Boolean).join(' ');

  return (
    <div className={page} inert={leaving ? true : undefined}>
      <div className="ob-intro-grid">
        <div className={`ob-intro is-${s.bg}${reduced ? ' is-still' : ''}`}>
          {/* The drawn scene, the clip's poster and its fallback. Re-keyed per shot and when settled at once. */}
          <div className={reduced ? 'ob-scene ob-fade' : 'ob-scene'} key={`${shot}:${run}`} ref={sceneRef} style={{ '--seek': `${seek}ms` } as CSSProperties}>
            <Scene shot={shot} still={reduced} />
          </div>
          {clips && SHOTS.map((_, i) => (i <= loadedUpTo ? <Clip key={i} shot={i} run={i === shot ? run : null} seek={seek} /> : null))}
          {/* A tap anywhere on the frame is Next. Pointer only: the Next button is its keyboard twin. */}
          <div className="ob-next-line" aria-hidden="true" onClick={next} />
          <div className="ob-storybar" aria-hidden="true">
            {SHOTS.map((_, i) => (
              <span key={i} className={i < shot ? 'is-done' : ''}>
                {i === shot && (
                  <i key={run} className={reduced ? 'is-full' : 'is-run'} style={{ '--len': `${shotLength(shot)}ms`, '--seek': `${seek}ms` } as CSSProperties} />
                )}
              </span>
            ))}
          </div>
        </div>
        <div className="ob-intro-side">
          <div className="ob-intro-top">
            <button className="ob-skip-i" type="button" ref={skipRef} onClick={onSkip}>
              Skip intro
            </button>
          </div>
          <div className="ob-intro-words">
            {/* Every line of the shot is here from the start, hidden until due, so nothing shifts. */}
            <div className={capClass} aria-hidden="true" key={`c${shot}`}>
              {s.caps.map((c, i) => (
                <Line key={i} text={c.text} shown={i <= cap} />
              ))}
            </div>
            {/* Present from each shot's first frame and never re-keyed, so focus stays on it. */}
            <button className="ob-next-btn" type="button" ref={nextRef} onClick={next}>
              Next
            </button>
          </div>
          <div className="sr-only" aria-live="polite" aria-label="Nigi's intro">
            {spoken && `Nigi says: ${spoken}`}
          </div>
        </div>
      </div>
      {returning && (
        <div className="ob-traveler" ref={travelerRef} aria-hidden="true">
          <NigiPose pose="calm" />
        </div>
      )}
    </div>
  );
}
