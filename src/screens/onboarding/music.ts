// Onboarding's light background music (D176, D179; mockups/r-g-plan.md §5). Web Audio with one gain node, no
// package: iPhone ignores a media element's volume, so only a gain node gives a low level and fades there, and iOS
// plays Web Audio as "ambient" (it mixes with the student's own music and stays silent with the silent switch on).
//
// The track (public/nigi/music.m4a, about 60 s, never precached) is fetched only while onboarding shows, 1 s after
// the story's first frame, at low priority; never with ?music=0, Save-Data, prefers-reduced-data or offline, and
// with a stored "off" only once Music is pressed. A missing file, or a fetch or decode that fails, means no music
// and no Music control, silently: the story never waits for it.
//
// It plays if the browser lets an AudioContext run without a gesture; otherwise from the first tap or click inside
// onboarding (resume() inside that handler), never on bare keys and never on a step's Skip. One constant gain
// (the track's loudness brought to about -24 LUFS, at most 0.5), and every change is a ramp on it: in 2.0 s at the
// start; story Pause 200 ms out then suspend, Play 400 ms in; Music off 300 ms out then suspend, on 1.0 s in; a
// hidden tab drops it to silence and suspends, and coming back brings it in from silence over 400 ms; leaving fades
// it out, then the context closes. A track that ends starts again from 0 with the 2 s fade-in. One rule decides:
// audible = on, started, not paused, visible and not leaving. A later tap while it should be heard and the context
// isn't running (a first click the browser didn't count as a gesture, say) asks it to resume again.

export type MusicState = 'none' | 'loading' | 'ready' | 'playing' | 'paused' | 'off';

/** What the Music pill shows: whether it's there, and pressed ("music on"). */
export interface MusicView {
  state: MusicState;
  shown: boolean;
  pressed: boolean;
}

export const MUSIC_VIEW_NONE: MusicView = { state: 'none', shown: false, pressed: false };

/** localStorage, this device only, like the theme: never exported, and Restore leaves it alone. */
export const MUSIC_KEY = 'nigiri-music';

/** The track's integrated loudness (mockups/nigi-audio/README.md: -17.5 LUFS) and where it should sit. */
export const TRACK_LUFS = -17.5;
export const TARGET_LUFS = -24;
export const MAX_GAIN = 0.5;

/** One constant gain bringing a track at `lufs` to about TARGET_LUFS: 0.3 without a measure, never over 0.5. */
export function gainFor(lufs: number | null): number {
  if (lufs === null || !Number.isFinite(lufs)) return 0.3;
  return Math.min(MAX_GAIN, 10 ** ((TARGET_LUFS - lufs) / 20));
}

/** Fades, in ms (r-g-plan §5). */
export const FADE = {
  start: 2000,
  pauseOut: 200,
  playIn: 400,
  offOut: 300,
  onIn: 1000,
  backIn: 400,
  skipOut: 250,
  fillOut: 1300,
  fillOutReduced: 950,
} as const;

/** Whether this visit may fetch the track at all. */
export function musicAllowed(i: { search: string; saveData: boolean; reducedData: boolean; online: boolean; audio: boolean }): boolean {
  return i.audio && new URLSearchParams(i.search).get('music') !== '0' && !i.saveData && !i.reducedData && i.online;
}

export interface MusicFlags {
  on: boolean;
  started: boolean;
  paused: boolean;
  visible: boolean;
  leaving: boolean;
  loaded: boolean;
}

/** The one rule: the music is heard only when all of these hold. */
export const audible = (f: MusicFlags): boolean => f.on && f.started && !f.paused && f.visible && !f.leaving && f.loaded;

/** The state the page reports (data-music) for these flags. */
export function musicState(f: MusicFlags & { allowed: boolean; failed: boolean }): MusicState {
  if (!f.allowed || f.failed) return 'none';
  if (!f.on) return 'off';
  if (!f.loaded) return 'loading';
  if (!f.started) return 'ready';
  return f.paused || !f.visible ? 'paused' : 'playing';
}

function readStored(): 'on' | 'off' | null {
  try {
    const v = globalThis.localStorage?.getItem(MUSIC_KEY);
    return v === 'on' || v === 'off' ? v : null;
  } catch {
    return null;
  }
}

function store(v: 'on' | 'off'): void {
  try {
    globalThis.localStorage?.setItem(MUSIC_KEY, v);
  } catch {
    // a private window: it holds until the app closes
  }
}

type AudioCtor = typeof AudioContext;

function audioCtor(): AudioCtor | null {
  const w = globalThis as typeof globalThis & { webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** Whether this visit may fetch the track, read from the page. */
export function musicAllowedHere(): boolean {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return musicAllowed({
    search: location.search,
    saveData: !!conn?.saveData,
    reducedData: !!window.matchMedia?.('(prefers-reduced-data: reduce)').matches,
    online: navigator.onLine !== false,
    audio: audioCtor() !== null,
  });
}

/** Holds an AudioParam at its current value from `t`, so a new ramp starts where the sound is now. */
function hold(p: AudioParam, t: number): void {
  if (typeof p.cancelAndHoldAtTime === 'function') {
    p.cancelAndHoldAtTime(t);
    return;
  }
  const v = p.value;
  p.cancelScheduledValues(t);
  p.setValueAtTime(v, t);
}

export class MusicEngine {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private src: AudioBufferSourceNode | null = null;
  private on = true;
  private started = false;
  private paused = false;
  private visible = true;
  private leaving = false;
  /** Closed until open(), and again after close(): every call is then a no-op. */
  private closed = true;
  private failed = false;
  private requested = false;
  /** It has been heard once: turning it back on fades in over 1 s instead of 2 s. */
  private heard = false;
  /** A stored "off" shows the (unpressed) Music pill from the start, so it can be turned back on. */
  private offAtStart = false;
  /** This visit may have music at all (fixed for the visit): the Music pill's corner is kept for it. */
  readonly allowed: boolean;
  private readonly level: number;
  private loadTimer = 0;
  private suspendTimer = 0;
  private closeTimer = 0;
  private abort: AbortController | null = null;
  private listeners = new Set<() => void>();
  private view: MusicView;

  constructor(
    private readonly url: string,
    opts: { allowed: boolean; level: number },
  ) {
    this.allowed = opts.allowed;
    this.level = opts.level;
    this.on = readStored() !== 'off';
    this.offAtStart = !this.on;
    this.view = this.makeView();
  }

  /** Onboarding shows: a fresh start (React may open it again after a close, in development). */
  open(): void {
    if (!this.closed) return;
    this.closed = false;
    this.ctx = null;
    this.gain = null;
    this.buffer = null;
    this.src = null;
    this.started = false;
    this.paused = false;
    this.leaving = false;
    this.failed = false;
    this.requested = false;
    this.heard = false;
    this.on = readStored() !== 'off';
    this.offAtStart = !this.on;
    this.visible = document.visibilityState !== 'hidden';
    document.addEventListener('visibilitychange', this.onVisibility);
    this.emit();
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getView = (): MusicView => this.view;

  /** Fetches the track after `delayMs` (unless Music is off, or the visit doesn't allow it). */
  load(delayMs: number): void {
    if (!this.allowed || !this.on || this.requested || this.closed) return;
    window.clearTimeout(this.loadTimer);
    this.loadTimer = window.setTimeout(() => void this.fetchNow(), delayMs);
  }

  /**
   * A tap or click inside onboarding: the first one starts the music (call it inside the event handler). Each later one
   * asks a context that isn't running to resume while the music should be heard (CR M2): a first click the browser
   * didn't count as a gesture left it suspended, and iPhone only lets it run from inside a real tap.
   */
  gesture(): void {
    if (!this.allowed || this.closed || this.leaving) return;
    if (!this.started) {
      this.started = true;
      if (this.on) this.wake();
      this.apply(FADE.start);
    } else if (audible(this.flags()) && this.ctx && this.ctx.state !== 'running') this.wake();
  }

  /** The Music pill. Before the first gesture it starts the music; then it turns it off and on (remembered). */
  toggle(): void {
    if (!this.allowed || this.closed || this.leaving) return;
    const first = !this.started;
    if (first) {
      this.started = true;
      this.on = true;
    } else {
      this.on = !this.on;
    }
    store(this.on ? 'on' : 'off');
    if (this.on) {
      this.wake();
      if (!this.requested) void this.fetchNow();
    }
    this.apply(this.on ? (this.heard ? FADE.onIn : FADE.start) : FADE.offOut);
  }

  /** The story's Pause and Play. */
  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.apply(paused ? FADE.pauseOut : FADE.playIn);
  }

  /** Leaving onboarding: a fade out over `ms`, then the context closes. */
  leave(ms: number): void {
    if (this.closed || this.leaving) return;
    this.leaving = true;
    this.apply(ms);
    this.closeTimer = window.setTimeout(() => this.close(), ms + 50);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    window.clearTimeout(this.loadTimer);
    window.clearTimeout(this.suspendTimer);
    window.clearTimeout(this.closeTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.abort?.abort();
    try {
      this.src?.stop();
    } catch {
      // never started
    }
    this.src = null;
    void this.ctx?.close().catch(() => {});
    this.emit();
  }

  private onVisibility = (): void => {
    this.visible = document.visibilityState !== 'hidden';
    if (!this.visible) {
      // Hidden: no fade (timers are slowed in a hidden tab). It drops to silence and stops, so coming back fades in
      // from 0 over 400 ms (CR L1) instead of starting at full level.
      window.clearTimeout(this.suspendTimer);
      if (this.ctx && this.gain) {
        const g = this.gain.gain;
        hold(g, this.ctx.currentTime);
        g.setValueAtTime(0, this.ctx.currentTime);
      }
      if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => {});
      this.emit();
      return;
    }
    this.apply(FADE.backIn);
  };

  private flags(): MusicFlags {
    return { on: this.on, started: this.started, paused: this.paused, visible: this.visible, leaving: this.leaving, loaded: this.buffer !== null };
  }

  private makeView(): MusicView {
    const state = musicState({ ...this.flags(), allowed: this.allowed, failed: this.failed });
    const shown = state !== 'none' && (this.buffer !== null || this.offAtStart);
    return { state, shown, pressed: shown && this.on && this.started };
  }

  private emit(): void {
    const next = this.makeView();
    const v = this.view;
    if (next.state === v.state && next.shown === v.shown && next.pressed === v.pressed) return;
    this.view = next;
    this.listeners.forEach((fn) => fn());
  }

  /** The context, made on first need; iOS is told this is ambient sound, never 'playback'. */
  private context(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = audioCtor();
    if (!Ctor) return null;
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'ambient';
    } catch {
      // no Audio Session API here
    }
    try {
      const ctx = new Ctor({ latencyHint: 'playback' });
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
      this.ctx = ctx;
      this.gain = gain;
      return ctx;
    } catch {
      return null;
    }
  }

  /** Inside a gesture: the context starts running (or is made running). */
  private wake(): void {
    const ctx = this.context();
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
  }

  private async fetchNow(): Promise<void> {
    if (this.closed || this.requested) return;
    this.requested = true;
    window.clearTimeout(this.loadTimer);
    try {
      const ctx = this.context();
      if (!ctx) throw new Error('no Web Audio');
      this.abort = new AbortController();
      const res = await fetch(this.url, { signal: this.abort.signal, priority: 'low' } as RequestInit);
      if (!res.ok) throw new Error(`music ${res.status}`);
      const data = await res.arrayBuffer();
      if (this.closed) return;
      this.buffer = await ctx.decodeAudioData(data);
    } catch {
      if (this.closed) return;
      this.failed = true;
      this.close();
      return;
    }
    if (this.closed) return;
    // The browser lets it play without a gesture: it starts with the story.
    if (this.ctx?.state === 'running') this.started = true;
    this.apply(FADE.start);
  }

  private startSource(): void {
    const ctx = this.ctx;
    const buffer = this.buffer;
    const gain = this.gain;
    if (!ctx || !buffer || !gain) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);
    src.onended = () => {
      if (this.src !== src || this.closed || this.leaving) return;
      this.src = null;
      // The track ended while onboarding still shows: it starts again from 0 with the 2 s fade-in.
      if (audible(this.flags())) {
        const g = gain.gain;
        hold(g, ctx.currentTime);
        g.setValueAtTime(0, ctx.currentTime);
        this.apply(FADE.start);
      }
    };
    src.start();
    this.src = src;
  }

  /** Brings the sound to what the flags say, over `ms`. */
  private apply(ms: number): void {
    this.emit();
    const ctx = this.ctx;
    const gain = this.gain;
    if (!ctx || !gain || this.closed || !this.buffer) return;
    window.clearTimeout(this.suspendTimer);
    const t = ctx.currentTime;
    const g = gain.gain;
    if (audible(this.flags())) {
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      if (!this.src) {
        hold(g, t);
        g.setValueAtTime(0, t);
        this.startSource();
      } else {
        hold(g, t);
      }
      g.linearRampToValueAtTime(this.level, t + ms / 1000);
      this.heard = true;
      return;
    }
    hold(g, t);
    g.linearRampToValueAtTime(0, t + ms / 1000);
    if (ctx.state !== 'running' || this.leaving) return;
    this.suspendTimer = window.setTimeout(() => {
      if (!this.closed && !audible(this.flags())) void ctx.suspend().catch(() => {});
    }, ms + 30);
  }
}
