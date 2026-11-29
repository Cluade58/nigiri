// The drawn story (r-f-plan §1, §7): each shot drawn in its clip's own frame, in either set's composition, so it
// is the clip's exact poster and the fallback when a clip can't play (missing, slow, offline, Save-Data, ?clips=0).
// Every move is CSS on transform and opacity, timed in the clip's seconds after the shot's lead and started from
// --seek (ms into the shot), so a scene can start mid-shot. Nothing loops: the rain is bounded.
// `still` is reduced motion's end pose: no keyframes at all.
import type { CSSProperties, ReactNode } from 'react';
import { BEATS, COMPS, LEAD_MS, type Box, type CardAt, type Comp, type Move, type SetName } from './story';

const t = (ms: number) => ({ '--at': `${ms}ms` }) as CSSProperties;
/** A move at `sec` clip seconds into `shot`, after its lead. */
const at = (shot: number, sec: number) => t(LEAD_MS[shot] + Math.round(sec * 1000));
/** A move's start and its length (`--len`), in `shot`. */
const move = (shot: number, m: Move) => ({ ...at(shot, m.at), '--len': `${Math.round(m.len * 1000)}ms` }) as CSSProperties;

function Pose({ box, pose, className, style }: { box: Box; pose: string; className?: string; style?: CSSProperties }) {
  return (
    <g className={className} style={style}>
      <svg x={box.x} y={box.y} width={box.size} height={box.size} viewBox="0 0 64 64">
        <use href={`#ng-a-${pose}`} />
      </svg>
    </g>
  );
}

const cardH = (c: CardAt) => (c.w * 24) / 34;

function Card({ c, className, style }: { c: CardAt; className?: string; style?: CSSProperties }) {
  const h = cardH(c);
  return (
    <g className={className} style={style}>
      <g transform={`rotate(${c.r} ${c.x + c.w / 2} ${c.y + h / 2})`}>
        <use href="#ng-card-plain" x={c.x} y={c.y} width={c.w} height={h} />
      </g>
    </g>
  );
}

const Bulb = ({ comp, box = comp.bulb, className, style }: { comp: Comp; box?: Comp['bulb']; className?: string; style?: CSSProperties }) => (
  <g className={className} style={style}>
    <use href="#ng-bulb" x={box.x} y={box.y} width={box.w} height={box.h} />
  </g>
);

// Where the cloud's puffs fly when it bursts at the bulb pop, from the cloud's middle (fractions of its box).
const PUFFS = [
  { dx: -250, dy: 10, r: 46 },
  { dx: 230, dy: -20, r: 40 },
  { dx: -130, dy: -80, r: 34 },
  { dx: 120, dy: -90, r: 38 },
  { dx: 270, dy: 110, r: 30 },
  { dx: -280, dy: 130, r: 28 },
];

/** The rain cloud. Each drop falls `cycles` times from `rainAt` ms into the shot and ends clear (bounded). */
function Cloud({ comp, rain, rainAt = 0, cycles = 0, burstAt }: { comp: Comp; rain: boolean; rainAt?: number; cycles?: number; burstAt?: number }) {
  const c = comp.cloud;
  const mid = { x: c.x + c.w / 2, y: c.y + c.h * 0.48 };
  const burst = burstAt !== undefined;
  return (
    <g>
      <g className={burst ? 'ob-a ob-cloud-burst' : undefined} style={burst ? t(burstAt) : undefined}>
        <use href="#ng-cloud" x={c.x} y={c.y} width={c.w} height={c.h} />
      </g>
      {burst &&
        PUFFS.map((p, i) => (
          <g key={i} className="ob-a ob-puff" style={{ '--at': `${burstAt + 40 * i}ms`, '--dx': `${p.dx}px`, '--dy': `${p.dy}px` } as CSSProperties}>
            <circle cx={mid.x} cy={mid.y} r={p.r} fill="#FFFFFF" stroke="#FFFFFF" strokeWidth={14} />
            <circle cx={mid.x} cy={mid.y} r={p.r} fill="#D5D9E2" stroke="#2B2530" strokeWidth={6} />
          </g>
        ))}
      {rain && (
        <g className={burst ? 'ob-a ob-rain-stop' : undefined} style={burst ? t(burstAt) : undefined}>
          {comp.drops.map(([x, y], i) => (
            <g key={i} className="ob-drop" style={{ '--d': `${(i * 137) % 700}ms`, '--at': `${rainAt}ms`, '--n': cycles } as CSSProperties}>
              <use href="#ng-drop" x={x} y={y} width={36} height={54} />
            </g>
          ))}
        </g>
      )}
    </g>
  );
}

function Frame({ comp, children }: { comp: Comp; children: ReactNode }) {
  return (
    <svg className="ob-scene-svg" viewBox={`0 0 ${comp.w} ${comp.h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

/**
 * One shot, drawn. `still`: its end pose (reduced motion, and a shot that's over). `nigi={false}` leaves Nigi out of
 * the still: the hand-off to the questions, where the anchor's Nigi takes its place (r-g-plan §3).
 */
export function Scene({ shot, set, still, nigi = true }: { shot: number; set: SetName; still: boolean; nigi?: boolean }) {
  const comp = COMPS[set];
  const b = BEATS[set];
  const n = comp.nigi;
  if (shot === 0) {
    // Forgetting (D178): Nigi stands calm; three blank cards rise from behind its head into an arc and hover, Nigi
    // looks up at them, and they fade one by one (left to right), leaving Nigi looking up at the empty space. No hop,
    // no wave. Each card: rise (out of the head, scaling and fading in), hover (a slow drift up), fade (with a small
    // drift up). The cards are drawn before Nigi, so they come out from behind it.
    return (
      <Frame comp={comp}>
        {still ? (
          <Pose box={n} pose="lookup" />
        ) : (
          <>
            {comp.float.map((c, i) => {
              const up = b.cardsUp[i];
              const fade = b.fades[i];
              const settled = up.at + up.len;
              const dx = comp.riseFrom.x - (c.x + c.w / 2);
              const dy = comp.riseFrom.y - (c.y + cardH(c) / 2);
              return (
                <g key={i} className="ob-a ob-float-up" style={{ ...move(0, up), '--dx': `${dx}px`, '--dy': `${dy}px` } as CSSProperties}>
                  <g
                    className="ob-a ob-float-hover"
                    style={{ ...move(0, { at: settled, len: fade.at + fade.len - settled }), '--hx': `${comp.hoverX[i]}px`, '--hy': `${-comp.hover[i]}px` } as CSSProperties}
                  >
                    <Card c={c} className="ob-a ob-float-fade" style={move(0, fade)} />
                  </g>
                </g>
              );
            })}
            <Pose box={n} pose="calm" className="ob-a ob-off" style={at(0, b.lookUp)} />
            <Pose box={n} pose="lookup" className="ob-a ob-on" style={at(0, b.lookUp)} />
          </>
        )}
      </Frame>
    );
  }
  if (shot === 1) {
    // Forgetting: the rain is there from the first frame, the two cards fall away, Nigi slumps. Wide: they fade
    // out before they reach the captions.
    const fall = set === 'wide' ? 'ob-fall-w' : 'ob-fall';
    return (
      <Frame comp={comp}>
        {still ? (
          <>
            <Cloud comp={comp} rain={false} />
            <Pose box={n} pose="sad" />
          </>
        ) : (
          <>
            <Card c={comp.fall[0]} className={`ob-a ${fall}`} style={at(1, b.fall[0])} />
            <Card c={comp.fall[1]} className={`ob-a ${fall}`} style={at(1, b.fall[1])} />
            <Cloud comp={comp} rain rainAt={0} cycles={b.rain2} />
            <Pose box={n} pose="lookup" className="ob-a ob-off" style={at(1, b.sad)} />
            <g className="ob-a ob-on" style={at(1, b.sad)}>
              <Pose box={n} pose="sad" className="ob-a ob-sigh" style={at(1, b.sad + 0.4)} />
            </g>
          </>
        )}
      </Frame>
    );
  }
  if (shot === 2) {
    // The idea: still raining; Nigi perks up, then the bulb pops, the cloud bursts and the rain stops.
    const pop = LEAD_MS[2] + Math.round(b.pop * 1000);
    return (
      <Frame comp={comp}>
        {still ? (
          <>
            <Bulb comp={comp} />
            <Pose box={n} pose="idea" />
          </>
        ) : (
          <>
            <Cloud comp={comp} rain cycles={b.rain3} burstAt={pop} />
            <Bulb comp={comp} className="ob-a ob-pop" style={t(pop)} />
            <Pose box={n} pose="sad" className="ob-a ob-off" style={at(2, b.perk)} />
            <g className="ob-a ob-on" style={at(2, b.perk)}>
              <Pose box={n} pose="lookup" className="ob-a ob-off" style={t(pop)} />
            </g>
            <g className="ob-a ob-on" style={t(pop)}>
              <Pose box={n} pose="idea" className="ob-a ob-perk" style={t(pop)} />
            </g>
          </>
        )}
      </Frame>
    );
  }
  if (shot === 3) {
    // Spaced repetition: each card flies out of Nigi on its own arc and comes back to rest beside it, each
    // flight longer than the last (widening gaps); Nigi hops as each lands, then cheers.
    return (
      <Frame comp={comp}>
        {still ? (
          <>
            {comp.rest.map((c, i) => (
              <Card key={i} c={c} />
            ))}
            <Pose box={n} pose="cheer" />
          </>
        ) : (
          <>
            <Bulb comp={comp} className="ob-a ob-fade-out" style={move(3, b.bulbOut)} />
            {comp.rest.map((c, i) => {
              const f = move(3, b.flights[i]);
              const dx = comp.launch[i].x - (c.x + c.w / 2);
              const dy = comp.launch[i].y - (c.y + cardH(c) / 2);
              const top = comp.arcTop[i] - c.y;
              // An arc whose top isn't above the rest would stop at its top: that card rises straight into place.
              const y = top < 0 ? 'ob-arc-y' : 'ob-arc-rise';
              return (
                <g key={i} className="ob-a ob-arc-x" style={{ ...f, '--dx': `${dx}px` } as CSSProperties}>
                  <g className={`ob-a ${y}`} style={{ ...f, '--dy': `${dy}px`, '--top': `${top}px` } as CSSProperties}>
                    <Card c={c} className="ob-a ob-arc-in" style={f} />
                  </g>
                </g>
              );
            })}
            <Pose box={n} pose="idea" className="ob-a ob-off" style={at(3, b.calm4)} />
            <g className="ob-a ob-on" style={at(3, b.calm4)}>
              <Pose box={n} pose="calm" className="ob-a ob-off" style={at(3, b.cheer4)} />
              <g className="ob-a ob-hop" style={at(3, b.flights[0].at + b.flights[0].len)}>
                <g className="ob-a ob-hop2" style={at(3, b.flights[1].at + b.flights[1].len)}>
                  <g className="ob-a ob-hop3" style={at(3, b.flights[2].at + b.flights[2].len)}>
                    <Pose box={n} pose="cheer" className="ob-a ob-on" style={at(3, b.cheer4)} />
                  </g>
                </g>
              </g>
            </g>
          </>
        )}
      </Frame>
    );
  }
  // Shot 5: the three cards stack beside Nigi, each carrying its angle from where it rested (`stackFrom`, bottom card
  // first); Nigi hops if the clip does, and settles calm.
  const poses = (
    <>
      <g className="ob-a ob-cheer" style={at(4, 0.1)}>
        <Pose box={n} pose="cheer" className="ob-a ob-off" style={at(4, b.calm5)} />
      </g>
      <Pose box={n} pose="calm" className="ob-a ob-on" style={at(4, b.calm5)} />
    </>
  );
  return (
    <Frame comp={comp}>
      {still ? (
        <>
          {comp.stack.map((c, i) => (
            <Card key={i} c={c} />
          ))}
          {nigi && <Pose box={n} pose="calm" />}
        </>
      ) : (
        <>
          {comp.stack.map((c, i) => {
            const from = comp.rest[comp.stackFrom[i]];
            const dx = from.x + from.w / 2 - (c.x + c.w / 2);
            const dy = from.y + cardH(from) / 2 - (c.y + cardH(c) / 2);
            return (
              <Card
                key={i}
                c={c}
                className="ob-a ob-stack"
                style={{ ...move(4, b.stack[i]), '--dx': `${dx}px`, '--dy': `${dy}px`, '--dr': `${from.r - c.r}deg`, '--ds': from.w / c.w } as CSSProperties}
              />
            );
          })}
          {b.hop5 === null ? (
            poses
          ) : (
            <g className="ob-a ob-hop" style={at(4, b.hop5)}>
              {poses}
            </g>
          )}
        </>
      )}
    </Frame>
  );
}

/**
 * What the lights layer draws above its disk (r-f-plan §7): the outgoing shot's last pose, in that shot's
 * composition, so it sits on the clip's Nigi. Lights out: shot 1's lookup (D178), on the clip's own last-frame Nigi
 * when shot 1 played as a clip (`outNigi`). Lights on: shot 3's idea and bulb, on the clip's own last-frame Nigi and
 * bulb when shot 3 played as a clip (`onNigi`, `onBulb`). The layer is opaque from its first frame, so this is the
 * only Nigi on screen (D180).
 */
export function LightsArt({ kind, set, clip = false }: { kind: 'out' | 'on'; set: SetName; clip?: boolean }) {
  const comp = COMPS[set];
  const nigi = clip ? (kind === 'out' ? comp.outNigi : comp.onNigi) : comp.nigi;
  return (
    <Frame comp={comp}>
      {kind === 'on' && <Bulb comp={comp} box={clip ? comp.onBulb : comp.bulb} />}
      <Pose box={nigi} pose={kind === 'out' ? 'lookup' : 'idea'} />
    </Frame>
  );
}
