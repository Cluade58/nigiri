// Small pieces shared by the onboarding screens (Onboarding.tsx and Finale.tsx), kept apart so the
// two files don't import each other.
import type { Pose } from '../../components/Nigi';

export const REDUCED = '(prefers-reduced-motion: reduce)';

/** A Nigi move, restarted by its key. One move at a time: a new one replaces the current one. */
export interface Move {
  name: 'hop' | 'cheer' | 'none';
  key: number;
}

/**
 * How a step talks to the one Nigi in the shared anchor (D122). A pose change always comes with a
 * nod-hop; a change of line alone never moves Nigi.
 */
export interface NigiApi {
  say: (line: string) => void;
  /** A nod-hop (360 ms), with a new pose if given, and sparkles if asked. */
  react: (pose?: Pose, sparks?: boolean) => void;
  /** The hold's slow crouch while the ring fills. */
  crouch: (on: boolean) => void;
  /** Show or hide the bubble (it fades out as the question card morphs in). */
  bubble: (on: boolean) => void;
}
