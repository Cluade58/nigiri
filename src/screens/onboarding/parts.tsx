// Small pieces shared by the onboarding files (Onboarding.tsx, Intro.tsx, Finale.tsx), kept apart so they don't
// import each other.
import type { Pose } from '../../components/Nigi';

export const REDUCED = '(prefers-reduced-motion: reduce)';

/** Nigi's own easing (--nigi-out in nigi.css), for moves run with element.animate. */
export const NIGI_OUT = 'cubic-bezier(.2, .8, .2, 1)';
/** D122: Nigi's travel (300 ms) and its landing (180 ms). */
export const TRAVEL_MS = 300;
export const SETTLE_MS = 180;
export const SETTLE_FRAMES: Keyframe[] = [{ transform: 'none' }, { transform: 'scale(1.035, .965)', offset: 0.35 }, { transform: 'none' }];

export const canAnimate = () => typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';

/** Where the end's Nigi is on screen (window pixels), so the next Nigi starts exactly on it. */
export interface NigiSpot {
  left: number;
  top: number;
  size: number;
}

/** A Nigi move, restarted by its key. One move at a time: a new one replaces the current one. */
export interface Move {
  name: 'hop' | 'none';
  key: number;
}

/**
 * How a step talks to the one Nigi in the shared anchor (D122). A pose change always comes with a
 * nod-hop; a change of line alone never moves Nigi.
 */
export interface NigiApi {
  say: (line: string) => void;
  /** A nod-hop (360 ms), with a new pose if given. */
  react: (pose?: Pose) => void;
}

/**
 * D179: a light tick on Android phones (8-15 ms, [12, 80, 20] on the saved fill), only after the student has
 * touched the page (Chrome's sticky activation rule). A no-op where there's no Vibration API (iPhone, laptops).
 */
export function haptic(pattern: number | number[]): void {
  try {
    const nav = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } };
    if (nav.userActivation?.hasBeenActive === false) return;
    nav.vibrate?.(pattern);
  } catch {
    // no haptics here
  }
}
