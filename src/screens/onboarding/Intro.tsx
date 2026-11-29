// Nigi's intro as one full-screen story that plays by itself (D166-D168, mockups/r-f-plan.md), ending on one
// question and one button, "I want to learn", which leads into the questions (D177, mockups/r-g-plan.md).
//
// One clock per shot: while a clip plays the story follows its currentTime (rate 1); during a lead (lights out
// or on), a hold, or a drawn shot, the wall clock, which starts on the first frame the browser draws. Captions,
// the progress bar, lights and the end all read it. Each shot plays its clip when the clip can play through at
// its turn (the next one preloads once a shot's lead is over); otherwise the same shot is drawn in code
// (Scene.tsx) with the same captions while the clip is asked to play anyway (a phone may load a clip only once
// it's played), and the clip joins if it is really playing (data to go on, its time moving) within the shot's
// first second and its first frame shown is no more than 200 ms behind the story (canJoin, joinTooLate). At a
// hard cut (2 to 3, 4 to 5) the next clip starts under the last frame of the one before, which goes once the
// new one shows its first frame (the two frames are the same). A clip that stalls, or stops without being
// asked to, gives way to the drawing. Pause freezes the clip, the drawing, the captions and the bar; a hidden
// tab pauses and resumes by itself. Skip intro is the first focus and Esc skips everywhere. Reduced motion: no
// video, one still per shot with all its lines, held for its reading time plus 1 s, with 150 ms crossfades.
//
// Leaving (r-g-plan §3): "I want to learn" hands Nigi to the questions. On the press frame the shot's end is drawn
// still without its Nigi over the clip (`handoff`), so the anchor's Nigi, drawn opaque exactly where the clip's was,
// is the only Nigi; the story then fades out (150 ms from 60 ms) under it, before the questions' text comes in
// (a fade-through, D180). Skip intro and Esc fade it out (150 ms). The Music pill (D179) sits in the top-right
// corner, after Skip intro, and stays on the end screen while Pause and Skip intro fade; on the press frame the
// questions' own pill, in the same box above the story, takes over (D180).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { MusicPill } from './MusicPill';
import type { MusicView } from './music';
import { haptic, type NigiSpot } from './parts';
import { LightsArt, Scene } from './Scene';
import {
  BUTTON_AFTER_MS,
  CLIP_S,
  COMPS,
  END_BUTTON,
  END_LINE,
  FADE_MS,
  GROUPS,
  JOIN_BEHIND_MS,
  LEAD_KIND,
  LEAD_MS,
  LINES,
  SHOT_BG,
  SHOT_COUNT,
  buildStillStory,
  buildStory,
  canJoin,
  joinTooLate,
  placeIn,
  plain,
  setFor,
  snapshot,
  snapshotKey,
  type SetName,
  type Snapshot,
  type Story,
} from './story';

/** A clip that becomes ready this soon after its shot's clip starts joins in; later, the shot stays drawn. */
const JOIN_MS = 1000;
/** A clip that stalls this long mid-shot gives way to the drawing from that moment. */
const STALL_MS = 1000;
/** The lights layer fades out into the next shot's first frame (r-f-plan §7). */
const LIGHTS_OUT_AT = { out: 650, on: 600 } as const;

interface Options {
  clips: boolean;
  set: SetName | null;
  start: number | null;
  end: boolean;
}

/**
 * The clips are left out for ?clips=0, Save-Data, prefers-reduced-data and offline: the story is drawn.
 * ?set=tall|wide picks the set, ?t=<s> starts at a story time and ?end=1 on the question (QA, the e2e).
 */
function readOptions(): Options {
  const q = new URLSearchParams(location.search);
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  const clips =
    q.get('clips') !== '0' && !conn?.saveData && !window.matchMedia?.('(prefers-reduced-data: reduce)').matches && navigator.onLine !== false;
  const set = q.get('set');
  const t = Number(q.get('t'));
  return { clips, set: set === 'wide' || set === 'tall' ? set : null, start: Number.isFinite(t) && t > 0 ? t * 1000 : null, end: q.get('end') === '1' };
}

const clipUrl = (key: string) => {
  const [set, shot] = key.split(':');
  return `${import.meta.env.BASE_URL}nigi/${set}/shot-${Number(shot) + 1}.mp4`;
};
const clipKey = (set: SetName, shot: number) => `${set}:${shot}`;

/** What a shot is showing. */
interface Run {
  shot: number;
  set: SetName;
  source: 'clip' | 'drawn';
  /** ms into the shot when its drawing was started (a drawn scene starts there). */
  seek: number;
  /** Re-keys the drawing when it must start again from `seek`. */
  run: number;
  /** Its clip has shown a frame of its own. */
  presented: boolean;
  /** A clip is about to take over from the drawing (fading in). */
  joining: boolean;
  /** Its clip took over from the drawing mid-shot (it fades in over it). */
  joined: boolean;
}

interface Lights {
  /** The shot whose lead it is. */
  shot: number;
  /** Mounted ahead, during the shot before, hidden and still, so the lead's first frame only starts it. */
  armed: boolean;
  kind: 'out' | 'on';
  /** The outgoing shot's set: the art sits on that shot's last frame. */
  set: SetName;
  /** The outgoing shot played as a clip: the art sits on the clip's own last-frame Nigi. */
  clip: boolean;
  /** The disk's middle and diameter, in px of the story's box. */
  x: number;
  y: number;
  d: number;
  /** ms into the lead when the layer was drawn. */
  seek: number;
}

interface View {
  cur: Run;
  /** The outgoing shot, kept under a fading-in lights layer, a crossfading still, or a clip about to show. */
  prev: Run | null;
  sets: SetName[];
  /** The clips in the page: this shot's, the next one's, and an outgoing one still showing. */
  loads: string[];
  lights: Lights | null;
}

interface Engine {
  story: Story;
  view: View;
  /** The wall clock: story time t0 at performance.now() w0. */
  t0: number;
  w0: number;
  last: number;
  running: boolean;
  /** While set, the story follows this clip's currentTime from clipStart. */
  video: HTMLVideoElement | null;
  clipStart: number;
  /** This shot's clip has been started (or joined). */
  started: boolean;
  waitSince: number;
  joinUntil: number;
  /** A clip asked to play: it shows once its time moves past `from` (or its first frame is presented). */
  pending: { run: number; video: HTMLVideoElement; from: number } | null;
  /**
   * A drawn shot's clip asked to play out of sight (it wasn't ready at its turn): `framed` once it has shown a
   * frame; it may join once it is really playing too (canJoin).
   */
  kick: { run: number; video: HTMLVideoElement; from: number; framed: boolean } | null;
  /** The wall clock starts again on the next frame drawn (the first one, and after a pause). */
  fresh: boolean;
  key: string;
  raf: number;
  runs: number;
  clips: boolean;
  forced: SetName | null;
  failed: Set<string>;
}

/** The clips in the page: this shot's, and the next one's unless this shot's lead is still running. */
function loadKeys(sets: readonly SetName[], shot: number, extra: string[] = [], next = true): string[] {
  const keys = [...extra, clipKey(sets[shot], shot)];
  if (next && shot + 1 < SHOT_COUNT) keys.push(clipKey(sets[shot + 1], shot + 1));
  return [...new Set(keys)];
}

/** The lights layer for shot `i`'s lead, sitting on the outgoing shot (set `set`) in the story's box `r`. */
function lightsFor(i: number, set: SetName, r: DOMRect, seek: number, armed: boolean, clip = false): Lights | null {
  const kind = LEAD_KIND[i];
  if (!kind) return null;
  const box = boxIn(r, set);
  const [fx, fy] = kind === 'out' ? COMPS[set].lightsOut : COMPS[set].lightsOn;
  const x = box.left - r.left + fx * box.width;
  const y = fy * r.height;
  const d = 2 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
  return { shot: i, armed, kind, set, clip, x, y, d, seek };
}

function opening(reduced: boolean, o: Options) {
  const set = o.set ?? setFor(window.innerWidth, window.innerHeight);
  const sets = Array.from({ length: SHOT_COUNT }, () => set);
  const story = reduced ? buildStillStory(sets) : buildStory(sets);
  const last = story.endAt + (story.still ? 0 : BUTTON_AFTER_MS);
  const t = o.end ? last : Math.min(o.start ?? 0, last);
  const snap = snapshot(story, t);
  const shotT = story.shots[snap.shot];
  const cur: Run = { shot: snap.shot, set, source: 'drawn', seek: t - shotT.start, run: 0, presented: false, joining: false, joined: false };
  const clips = o.clips && !reduced;
  // The root covers the window. In a lead (?t=), its lights; otherwise the next lead's, mounted ahead.
  const r = new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  const lights = reduced
    ? null
    : snap.lights
      ? lightsFor(snap.shot, set, r, t - shotT.start, false)
      : snap.shot + 1 < SHOT_COUNT
        ? lightsFor(snap.shot + 1, set, r, 0, true)
        : null;
  const view: View = { cur, prev: null, sets, loads: clips ? loadKeys(sets, snap.shot, [], t >= shotT.clipStart) : [], lights };
  return { story, t, snap, view, clips };
}

/** The story's box for a set: as tall as the window, centred (r-f-plan §1). */
function boxIn(r: DOMRect, set: SetName) {
  const width = r.height * (set === 'wide' ? 16 / 9 : 9 / 16);
  return { left: r.left + (r.width - width) / 2, top: r.top, width, height: r.height };
}

/**
 * One caption line, fading in whole when it's due; it keeps its space until then. Bold words in Cobalt. A line in
 * sentence blocks (5a) is one block per sentence, stacked like a group's lines and fading in together.
 */
function Line({ text, shown }: { text: string; shown: boolean }) {
  return (
    <>
      {text.split('\n').map((block, b) => {
        const out: ReactNode[] = [];
        block.split(/(\*\*[^*]+\*\*)/).forEach((part, i) => {
          if (!part) return;
          if (part.startsWith('**')) out.push(<b key={i} className="ob-w">{part.slice(2, -2)}</b>);
          else out.push(part);
        });
        return (
          <p key={b} className={shown ? 'ob-line is-in' : 'ob-line'}>
            {out}
          </p>
        );
      })}
    </>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <rect x="4.5" y="3.5" width="3.6" height="13" rx="1.2" />
      <rect x="11.9" y="3.5" width="3.6" height="13" rx="1.2" />
    </svg>
  );
}
function PlayIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M6 3.9v12.2a1 1 0 0 0 1.5.86l10-6.1a1 1 0 0 0 0-1.72l-10-6.1A1 1 0 0 0 6 3.9Z" />
    </svg>
  );
}

export function Intro({
  reduced,
  leaving,
  onSkip,
  onLearn,
  music,
  musicSlot,
  onMusic,
  onPaused,
}: {
  reduced: boolean;
  /** The story is fading away into the questions: by Nigi's travel, or after Skip intro or Esc. It holds still. */
  leaving: 'travel' | 'skip' | null;
  onSkip: () => void;
  /** "I want to learn", with where the end's Nigi is on screen (null: no layout to measure). */
  onLearn: (nigi: NigiSpot | null) => void;
  music: MusicView;
  /** This visit may have music: the Music pill's corner is kept from the start, so Skip intro never moves. */
  musicSlot: boolean;
  onMusic: () => void;
  /** The student paused or played the story (the music follows, D179). */
  onPaused: (paused: boolean) => void;
}) {
  const stopped = leaving !== null;
  const [opts] = useState(readOptions);
  const [init] = useState(() => opening(reduced, opts));
  const [snap, setSnap] = useState<Snapshot>(init.snap);
  const [view, setView] = useState<View>(init.view);
  const [story, setStory] = useState<Story>(init.story);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(() => document.visibilityState === 'hidden');
  const [pressed, setPressed] = useState(false);
  const engRef = useRef<Engine | null>(null);
  const videosRef = useRef(new Map<string, HTMLVideoElement>());
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const learnRef = useRef<HTMLButtonElement>(null);
  const pressedRef = useRef(false);

  // The engine lives outside React's state: one object, changed by the clock and by the clips' events, which
  // hands React a new view only when something on screen changes.
  useLayoutEffect(() => {
    engRef.current ??= {
      story: init.story,
      view: init.view,
      t0: init.t,
      w0: performance.now(),
      last: init.t,
      running: false,
      video: null,
      clipStart: 0,
      started: false,
      waitSince: 0,
      joinUntil: init.story.shots[init.snap.shot].clipStart + JOIN_MS + Math.max(0, init.t - init.story.shots[init.snap.shot].clipStart),
      pending: null,
      kick: null,
      fresh: true,
      key: snapshotKey(init.snap),
      raf: 0,
      runs: 0,
      clips: init.clips,
      forced: opts.set,
      failed: new Set(),
    };
  }, [init, opts]);

  // Skip intro is the first focus (D98, D168).
  useEffect(() => {
    skipRef.current?.focus({ preventScroll: true });
  }, []);

  // The button gets focus as it appears.
  useEffect(() => {
    if (snap.button) learnRef.current?.focus({ preventScroll: true });
  }, [snap.button]);

  // A hidden tab pauses the story; it carries on when the tab is back, unless the student paused it.
  useEffect(() => {
    const onVis = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const commit = useCallback((e: Engine, storyChanged = false) => {
    setView(e.view);
    if (storyChanged) setStory(e.story);
  }, []);

  /** Clip-driven while a clip plays, the wall clock otherwise; never runs backwards. */
  const readT = useCallback((e: Engine, now: number) => {
    let t = e.video ? e.clipStart + e.video.currentTime * 1000 : e.t0 + (e.running ? now - e.w0 : 0);
    if (t < e.last) t = e.last;
    e.last = t;
    return t;
  }, []);

  const toWall = useCallback((e: Engine, t: number, now: number) => {
    e.video = null;
    e.t0 = t;
    e.w0 = now;
  }, []);

  /** The current shot carries on drawn from `t` (its clip failed, stalled or can't join). */
  const toDrawn = useCallback(
    (e: Engine, t: number, now: number) => {
      const cur = e.view.cur;
      const v = videosRef.current.get(clipKey(cur.set, cur.shot));
      v?.pause();
      e.failed.add(clipKey(cur.set, cur.shot));
      toWall(e, t, now);
      e.started = false;
      e.waitSince = 0;
      e.pending = null;
      e.kick = null;
      e.runs += 1;
      const prev = e.view.prev && LEAD_MS[cur.shot] === 0 && !e.story.still ? null : e.view.prev;
      e.view = { ...e.view, prev, cur: { ...cur, source: 'drawn', seek: t - e.story.shots[cur.shot].start, run: e.runs, presented: false, joining: false, joined: false } };
      commit(e);
    },
    [commit, toWall],
  );

  /** The clip shows its own frames now: an outgoing clip at a hard cut can go, a joining clip takes over. */
  const presented = useCallback(
    (e: Engine, run: number) => {
      const p = e.pending;
      if (!p || p.run !== run || e.view.cur.run !== run) return;
      e.pending = null;
      e.kick = null;
      const cur = e.view.cur;
      if (cur.joining) {
        // Its seek or its data came late: its frame is a moment the drawing has already passed. The clip goes and
        // the drawing carries on, so the picture never goes back and the clock never waits for it.
        if (joinTooLate(e.last, e.story.shots[cur.shot].clipStart, p.video.currentTime)) {
          p.video.pause();
          e.failed.add(clipKey(cur.set, cur.shot));
          e.view = { ...e.view, cur: { ...cur, joining: false } };
          commit(e);
          return;
        }
        e.video = p.video;
        e.clipStart = e.story.shots[cur.shot].clipStart;
        e.started = true;
      }
      const prev = LEAD_MS[cur.shot] === 0 ? null : e.view.prev;
      const shot = e.story.shots[cur.shot];
      const loads = loadKeys(e.view.sets, cur.shot, [], e.last >= shot.clipStart);
      e.view = { ...e.view, prev, cur: { ...cur, source: 'clip', presented: true, joining: false, joined: cur.joining }, loads };
      commit(e);
    },
    [commit],
  );

  /** The clip shows once a frame at or after `from` (its time when asked) is up: never one from before a seek. */
  const watch = useCallback(
    (e: Engine, v: HTMLVideoElement, run: number) => {
      const from = v.currentTime;
      e.pending = { run, video: v, from };
      if (!('requestVideoFrameCallback' in v)) return;
      const onFrame = (_now: number, meta: VideoFrameCallbackMetadata) => {
        if (e.pending?.video !== v || e.pending.run !== run) return;
        if (meta.mediaTime + 0.05 < from) v.requestVideoFrameCallback(onFrame);
        else presented(e, run);
      };
      v.requestVideoFrameCallback(onFrame);
    },
    [presented],
  );

  /**
   * A drawn shot's clip is asked to play out of sight from the story's time (a phone may load a clip's data only
   * once it is played). It may join once it is playing and has shown a frame. A refusal (Low Power Mode, no
   * autoplay) keeps every later shot drawn too.
   */
  const kick = useCallback((e: Engine, v: HTMLVideoElement, t: number) => {
    const cur = e.view.cur;
    const key = clipKey(cur.set, cur.shot);
    try {
      v.currentTime = Math.max(0, (t - e.story.shots[cur.shot].clipStart) / 1000);
    } catch {
      // before its metadata a seek can throw; it plays from the start
    }
    const k = { run: cur.run, video: v, from: v.currentTime, framed: false };
    e.kick = k;
    v.playbackRate = 1;
    v.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === 'AbortError') return; // paused by us (Pause, hidden tab)
      e.failed.add(key);
      if (err instanceof DOMException && err.name === 'NotAllowedError') e.clips = false;
      if (e.kick === k) e.kick = null;
    });
    if ('requestVideoFrameCallback' in v) {
      v.requestVideoFrameCallback(() => {
        k.framed = true;
      });
    }
  }, []);

  const startClip = useCallback(
    (e: Engine, t: number) => {
      const cur = e.view.cur;
      const key = clipKey(cur.set, cur.shot);
      const v = videosRef.current.get(key);
      if (!v) {
        toDrawn(e, t, performance.now());
        return;
      }
      const shot = e.story.shots[cur.shot];
      e.started = true;
      e.video = v;
      e.clipStart = shot.clipStart;
      const into = Math.max(0, (t - shot.clipStart) / 1000);
      try {
        if (Math.abs(v.currentTime - into) > 0.05) v.currentTime = into;
      } catch {
        // seeking before metadata can throw; it plays from the start
      }
      v.playbackRate = 1;
      v.play().catch((err: unknown) => {
        // Refused or failed (Low Power Mode, a decode error): drawn from here. A pause of ours is no failure.
        if (err instanceof DOMException && err.name === 'AbortError' && !e.running) return;
        if (err instanceof DOMException && err.name === 'NotAllowedError') e.clips = false;
        if (e.view.cur.run === cur.run && e.view.cur.source === 'clip') toDrawn(e, readT(e, performance.now()), performance.now());
      });
      if (!cur.presented) watch(e, v, cur.run);
    },
    [readT, toDrawn, watch],
  );

  /** A new shot: its set (from the window now), its source, and what stays on screen from the last one. */
  const beginShot = useCallback(
    (e: Engine, i: number, t: number, now: number) => {
      const set = e.forced ?? setFor(window.innerWidth, window.innerHeight);
      let sets = e.view.sets;
      let storyChanged = false;
      if (sets[i] !== set) {
        sets = sets.map((s, j) => (j >= i ? set : s));
        e.story = e.story.still ? buildStillStory(sets) : buildStory(sets);
        storyChanged = true;
      }
      const key = clipKey(set, i);
      const v = videosRef.current.get(key);
      // Ready to play through: it is the shot from its first frame. Otherwise drawn, and it is asked to play anyway.
      const ready = e.clips && !!v && !e.failed.has(key) && v.readyState >= 4;
      const old = e.view.cur;
      // Kept under a fading-in lights layer, a crossfading still, or (at a hard cut) until the next clip shows.
      const keep = e.story.still || LEAD_MS[i] > 0 || (ready && old.source === 'clip');
      if (e.video) toWall(e, t, now);
      e.kick?.video.pause();
      e.started = false;
      e.waitSince = 0;
      e.pending = null;
      e.kick = null;
      e.runs += 1;
      const start = e.story.shots[i].start;
      const cur: Run = { shot: i, set, source: ready ? 'clip' : 'drawn', seek: t - start, run: e.runs, presented: false, joining: false, joined: false };
      e.joinUntil = e.story.shots[i].clipStart + JOIN_MS;
      // This lead's lights were mounted ahead (armed): they start now, re-measured. With no lead, the next
      // shot's lights are mounted now, hidden, so its lead's first frame only starts them.
      let lights: Lights | null = null;
      const root = rootRef.current;
      if (!e.story.still && root) {
        const r = root.getBoundingClientRect();
        if (LEAD_KIND[i]) lights = lightsFor(i, old.set, r, t - start, false, old.source === 'clip');
        else if (i + 1 < SHOT_COUNT && LEAD_KIND[i + 1]) lights = lightsFor(i + 1, set, r, 0, true);
      }
      const outgoing = keep && old.source === 'clip' ? [clipKey(old.set, old.shot)] : [];
      // The shot after this one preloads once the lead is over (a new video in the lead's first frame was a long one).
      e.view = { cur, prev: keep ? old : null, sets, loads: e.clips ? loadKeys(sets, i, outgoing, LEAD_MS[i] === 0) : [], lights };
      commit(e, storyChanged);
      if (ready && LEAD_MS[i] === 0) startClip(e, t);
    },
    [commit, startClip, toWall],
  );

  /**
   * A drawn shot, in its join window: its clip is asked to play (out of sight), and once it is really playing it
   * is moved to the story's time and fades in over the drawing, if that frame isn't too late (presented). Past
   * the window it stops.
   */
  const maybeJoin = useCallback(
    (e: Engine, t: number, s: Snapshot) => {
      const cur = e.view.cur;
      if (cur.source !== 'drawn' || cur.joining) return;
      if (!e.clips || s.phase !== 'clip' || t > e.joinUntil) {
        if (e.kick) {
          e.kick.video.pause();
          e.kick = null;
        }
        return;
      }
      const key = clipKey(cur.set, cur.shot);
      const v = videosRef.current.get(key);
      if (!v || e.failed.has(key)) return;
      if (e.kick?.video !== v || e.kick.run !== cur.run) {
        kick(e, v, t);
        return;
      }
      const k = e.kick;
      // requestVideoFrameCallback's backstop: playing, and its time has moved since it was asked.
      if (!k.framed && !v.paused && v.readyState >= 2 && v.currentTime > k.from + 0.03) k.framed = true;
      // A first frame or a seek's frame alone isn't playing: a clip still loading shows one and then waits.
      if (!canJoin(v, k)) return;
      const shot = e.story.shots[cur.shot];
      // Playing at most 0.2 s behind the story (it started late): it joins as it is, and the clock holds until it
      // catches up. Further off, it moves a little ahead of the story, for the time the seek and its frame take.
      const lag = (t - shot.clipStart) / 1000 - v.currentTime;
      if (lag < -0.05 || lag > JOIN_BEHIND_MS / 1000) {
        const into = (t - shot.clipStart) / 1000 + 0.12;
        if (into > CLIP_S[cur.set][cur.shot] - 0.3) return;
        try {
          v.currentTime = into;
        } catch {
          return;
        }
      }
      e.view = { ...e.view, cur: { ...cur, joining: true } };
      commit(e);
      v.playbackRate = 1;
      v.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError' && !e.running) return;
        e.failed.add(key);
        if (e.view.cur.run === cur.run) {
          e.pending = null;
          e.kick = null;
          e.view = { ...e.view, cur: { ...e.view.cur, joining: false } };
          commit(e);
        }
      });
      watch(e, v, cur.run);
    },
    [commit, kick, watch],
  );

  /** One frame of the story clock. */
  const step = useCallback(() => {
    const e = engRef.current;
    if (!e) return;
    const now = performance.now();
    // The wall clock starts on the first frame drawn, not at mount (reduced motion's first still was 0.1 s short).
    if (e.fresh) {
      e.fresh = false;
      e.w0 = now;
    }
    let t = readT(e, now);
    // A clip that has played out holds its last frame while the story clock goes on.
    if (e.video?.ended) {
      t = Math.max(t, e.clipStart + e.video.duration * 1000);
      toWall(e, t, now);
    }
    let s = snapshot(e.story, t);
    if (s.shot !== e.view.cur.shot) {
      beginShot(e, s.shot, t, now);
      s = snapshot(e.story, t);
    }
    const cur = e.view.cur;
    const shot = e.story.shots[cur.shot];
    if (cur.source === 'clip' && !e.started && t >= shot.clipStart) startClip(e, t);
    // The lights layer is opaque (or the new still has faded in): the outgoing shot goes.
    if (e.view.prev && (e.story.still ? t - shot.start >= FADE_MS : LEAD_MS[cur.shot] > 0 && !s.leadIn)) {
      e.view = { ...e.view, prev: null, loads: e.clips ? loadKeys(e.view.sets, cur.shot, [], t >= shot.clipStart) : [] };
      commit(e);
    }
    // The lead is over: the next shot's clip preloads now.
    if (e.clips && t >= shot.clipStart && cur.shot + 1 < SHOT_COUNT) {
      const next = clipKey(e.view.sets[cur.shot + 1], cur.shot + 1);
      if (!e.view.loads.includes(next)) {
        e.view = { ...e.view, loads: [...e.view.loads, next] };
        commit(e);
      }
    }
    // requestVideoFrameCallback's backstop: the clip's time has moved, so a frame of its own is up.
    const p = e.pending;
    if (p && !p.video.paused && p.video.currentTime > p.from + 0.03) presented(e, p.run);
    if (cur.source === 'drawn') maybeJoin(e, t, s);
    // A clip that stopped without being asked (no `waiting`: the browser paused it) is a stall: asked once to
    // carry on, and drawn from here if it refuses or hasn't moved within STALL_MS.
    const v = e.video;
    if (cur.source === 'clip' && e.started && v && v.paused && !v.ended && !e.waitSince) {
      e.waitSince = now;
      v.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError' && !e.running) return;
        if (e.video === v && e.view.cur.source === 'clip') toDrawn(e, readT(e, performance.now()), performance.now());
      });
    }
    if (cur.source === 'clip' && e.started && e.waitSince && now - e.waitSince > STALL_MS) toDrawn(e, t, now);
    const bar = barRef.current;
    if (bar) bar.style.transform = `scaleX(${Math.min(1, (e.story.still ? e.story.shots[s.shot].start : t) / e.story.endAt)})`;
    const key = snapshotKey(s);
    if (key !== e.key) {
      e.key = key;
      setSnap(s);
    }
    // Past the button nothing more happens; a clip still playing its last moments carries on by itself.
    if (s.button && !(e.video && !e.video.ended)) e.running = false;
  }, [beginShot, commit, maybeJoin, presented, readT, startClip, toDrawn, toWall]);

  // The music follows Pause and Play (a hidden tab is the music's own business).
  useEffect(() => {
    onPaused(paused);
  }, [paused, onPaused]);

  // The clock runs while the story plays: not paused, not in a hidden tab, not over.
  const running = !paused && !hidden && !stopped;
  useEffect(() => {
    const e = engRef.current;
    if (!e || !running) return;
    e.w0 = performance.now();
    e.fresh = true;
    e.running = true;
    const v = e.video;
    if (v && !v.ended) {
      // A refused resume (the browser won't play it now) carries on drawn from the same story time.
      v.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError' && !e.running) return;
        if (e.video === v && e.view.cur.source === 'clip') toDrawn(e, readT(e, performance.now()), performance.now());
      });
    } else if (e.view.cur.joining) e.pending?.video.play().catch(() => {});
    else if (e.kick) e.kick.video.play().catch(() => {});
    const loop = () => {
      step();
      if (e.running) e.raf = requestAnimationFrame(loop);
    };
    e.raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(e.raf);
      e.t0 = readT(e, performance.now());
      e.running = false;
      e.video?.pause();
      if (e.view.cur.joining) e.pending?.video.pause();
      e.kick?.video.pause();
    };
  }, [running, step, readT, toDrawn]);

  // Every clip leaves the page paused.
  useEffect(() => {
    const videos = videosRef.current;
    return () => videos.forEach((v) => v.pause());
  }, []);

  // Keys: Esc skips everywhere; Space pauses or plays unless focus is on a control (it presses that instead).
  useEffect(() => {
    if (stopped) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onSkip();
      } else if (ev.key === ' ' && !snap.ended && !(ev.target instanceof Element && ev.target.closest('button, a, input, textarea, select'))) {
        ev.preventDefault();
        setPaused((p) => !p);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [stopped, snap.ended, onSkip]);

  const attachVideo = useCallback((el: HTMLVideoElement | null) => {
    if (!el) return;
    const key = el.dataset.clip ?? '';
    el.muted = true;
    el.defaultMuted = true;
    el.playbackRate = 1;
    videosRef.current.set(key, el);
    return () => {
      el.pause();
      if (videosRef.current.get(key) === el) videosRef.current.delete(key);
    };
  }, []);

  const onClipError = useCallback(
    (key: string) => {
      const e = engRef.current;
      if (!e) return;
      e.failed.add(key);
      const cur = e.view.cur;
      if (clipKey(cur.set, cur.shot) === key && (cur.source === 'clip' || cur.joining)) {
        if (cur.source === 'clip') toDrawn(e, readT(e, performance.now()), performance.now());
        else {
          e.pending = null;
          e.view = { ...e.view, cur: { ...cur, joining: false } };
          commit(e);
        }
      }
    },
    [commit, readT, toDrawn],
  );

  const onWaiting = useCallback((key: string, waiting: boolean) => {
    const e = engRef.current;
    if (!e || clipKey(e.view.cur.set, e.view.cur.shot) !== key) return;
    e.waitSince = waiting ? performance.now() : 0;
  }, []);

  function learn() {
    if (pressedRef.current) return;
    pressedRef.current = true;
    setPressed(true);
    haptic(15);
    const root = rootRef.current;
    const cur = view.cur;
    const comp = COMPS[cur.set];
    onLearn(root ? placeIn(boxIn(root.getBoundingClientRect(), cur.set), comp, cur.source === 'clip' ? comp.endNigi : comp.nigi) : null);
  }

  const cur = view.cur;
  const prev = view.prev;
  const still = story.still;
  // The page colour: the outgoing shot's while a lights layer fades in over it, then the shot's own.
  const pageBg = snap.leadIn && prev ? SHOT_BG[prev.shot] : SHOT_BG[snap.shot];

  // Drawings on screen: the outgoing one (at its end) and this shot's, which under a clip is its poster, held
  // still. Keyed by run, so a drawing moving from "this shot" to "outgoing" stays the same node.
  const scenes: { r: Run; role: 'cur' | 'prev' }[] = [];
  if (prev && prev.source === 'drawn') scenes.push({ r: prev, role: 'prev' });
  scenes.push({ r: cur, role: 'cur' });

  const spoken = (() => {
    if (snap.shown === 0) return '';
    const newest = snap.shown - 1;
    const idx = still ? GROUPS[LINES[newest].group] : [newest];
    const text = idx.map((k) => plain(LINES[k].text)).join(' ');
    return idx.includes(0) ? `Nigi says: ${text}` : text;
  })();

  const rootClass = [
    'ob-story',
    `is-${pageBg}`,
    still ? 'is-still' : '',
    paused || hidden ? 'is-paused' : '',
    snap.ended ? 'is-ended' : '',
    leaving ? `is-out-${leaving}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={rootClass} ref={rootRef} inert={stopped || undefined}>
      {!snap.ended && <h1 className="sr-only">Nigi's intro</h1>}

      <div className="ob-stage" aria-hidden="true">
        {scenes.map(({ r, role }) => {
          const shotT = story.shots[r.shot];
          // The outgoing drawing shows its last frame; a poster under a clip holds still.
          const seek = role === 'prev' ? shotT.end - shotT.start : r.seek;
          const cls = ['ob-layer', `is-${SHOT_BG[r.shot]}`, role === 'prev' ? 'is-prev' : 'is-cur', still && role === 'cur' && prev ? 'ob-fade' : '', r.source === 'clip' ? 'is-held' : '']
            .filter(Boolean)
            .join(' ');
          return (
            <div key={`s${r.shot}:${r.run}`} className={cls} style={{ '--seek': `${seek}ms` } as CSSProperties}>
              <div className={`ob-box is-${r.set}`}>
                <Scene shot={r.shot} set={r.set} still={still} />
              </div>
            </div>
          );
        })}
        {view.loads.map((key) => {
          const [set, n] = key.split(':') as [SetName, string];
          const shot = Number(n);
          const isCur = shot === cur.shot && set === cur.set;
          const isPrev = !!prev && prev.source === 'clip' && shot === prev.shot && set === prev.set;
          const on = (isCur && cur.source === 'clip') || isPrev;
          const cls = ['ob-clipbox', `is-${set}`, on ? 'is-on' : '', isPrev ? 'is-prev' : '', isCur && cur.joined ? 'is-join' : '']
            .filter(Boolean)
            .join(' ');
          return (
            <div key={key} className={cls}>
              <video
                ref={attachVideo}
                data-clip={key}
                className="ob-clip"
                src={clipUrl(key)}
                muted
                playsInline
                preload="auto"
                disablePictureInPicture
                tabIndex={-1}
                onError={() => onClipError(key)}
                onWaiting={() => onWaiting(key, true)}
                onPlaying={() => onWaiting(key, false)}
              />
            </div>
          );
        })}
        {/* The hand-off: the last shot's end, drawn still without its Nigi, over the clip or the drawing. */}
        {leaving === 'travel' && !still && (
          <div className="ob-layer is-snow is-handoff">
            <div className={`ob-box is-${cur.set}`}>
              <Scene shot={cur.shot} set={cur.set} still nigi={false} />
            </div>
          </div>
        )}
        {view.lights && (view.lights.armed || (snap.lights && view.lights.shot === snap.shot)) && (
          <div
            key={`l${view.lights.shot}`}
            className={`ob-lights is-${view.lights.kind}${view.lights.armed ? ' is-armed' : ''}`}
            style={{ '--seek': `${view.lights.seek}ms`, '--out-at': `${LIGHTS_OUT_AT[view.lights.kind]}ms` } as CSSProperties}
          >
            <div className="ob-lights-fade">
              <div className="ob-disk" style={{ left: view.lights.x, top: view.lights.y, width: view.lights.d, height: view.lights.d }} />
              <div className={`ob-box is-${view.lights.set}`}>
                <LightsArt kind={view.lights.kind} set={view.lights.set} clip={view.lights.clip} />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="ob-caps" aria-hidden="true">
        {snap.groups.map((g) => {
          const shot = LINES[GROUPS[g][0]].shot;
          const out = snap.leaving.includes(g);
          const cls = ['ob-group', `is-${view.sets[shot]}`, `is-${SHOT_BG[shot]}`, out ? 'is-out' : '', still ? 'ob-fade' : ''].filter(Boolean).join(' ');
          return (
            <div key={g} className={cls}>
              {GROUPS[g].map((k) => (
                <Line key={k} text={LINES[k].text} shown={k < snap.shown} />
              ))}
            </div>
          );
        })}
      </div>

      {snap.ended && (
        <div className={`ob-end is-${cur.set}`}>
          <h1 id="ob-end-q" className="ob-end-q">
            {END_LINE}
          </h1>
          {snap.button && (
            <button ref={learnRef} className="btn btn-primary ob-learn" type="button" aria-describedby="ob-end-q" disabled={pressed} onClick={learn}>
              {END_BUTTON}
            </button>
          )}
        </div>
      )}

      {/* Once the story has ended Skip intro, Pause and the bar fade out, and can't be reached while they do (Esc
          still skips); with the button they're gone. Music stays: it still plays on the end screen (WCAG 1.4.2).
          One row: [Pause] ... [Skip intro][Music], Music in the top-right corner (D180). In the page Skip intro comes
          first (the first focus), then Pause, then Music: the Tab order. */}
      <div className="ob-pills">
        {!snap.button && (
          <button ref={skipRef} className="ob-pill ob-skip" type="button" onClick={onSkip} inert={snap.ended || undefined}>
            Skip intro
          </button>
        )}
        {/* Kept in place (hidden) once gone. Its width is the wider label's, so it never changes with Play. */}
        <button
          className={snap.button ? 'ob-pill ob-pause is-gone' : 'ob-pill ob-pause'}
          type="button"
          onClick={() => setPaused((p) => !p)}
          inert={snap.ended || undefined}
          aria-hidden={snap.button || undefined}
          tabIndex={snap.button ? -1 : undefined}
        >
          {paused ? <PlayIcon /> : <PauseIcon />}
          <span className="ob-pause-txt">
            <span>{paused ? 'Play' : 'Pause'}</span>
            <span aria-hidden="true">Pause</span>
          </span>
        </button>
        <MusicPill music={music} onToggle={onMusic} reserve={musicSlot} />
      </div>
      {!snap.button && (
        <div className="ob-bar" aria-hidden="true">
          <i ref={barRef} />
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {spoken}
      </p>
    </div>
  );
}
