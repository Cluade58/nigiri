// The finale after Start learning has saved (D109 as changed by D122 and D177, r-g-plan §3): the page fills upwards
// with the accent (Cobalt in onboarding, D106) in 600 ms while the same Nigi, drawn above the fill, travels from its
// anchor to the centre at clamp(160px, 28vmin, 280px) (300 ms from 300 ms) and cheers from 600 ms (700 ms); then
// the 250 ms fade into Today, which the App runs (`leaving`). Its own fixed layer, outside the steps, so the fill's
// rise doesn't carry Nigi. Reduced motion: the filled page and Nigi's still cheer crossfade in (150 ms) and hold
// 800 ms.
import { useLayoutEffect, useRef, useState } from 'react';
import { NigiPose, Sparkle, type Pose } from '../../components/Nigi';
import { NIGI_OUT, TRAVEL_MS, canAnimate } from './parts';

/** D109: fill 600 ms, then the cheer 700 ms. */
export const FILL_MS = 600;
export const CHEER_MS = 700;
/** Reduced motion: a 150 ms crossfade, held 800 ms. */
export const STILL_MS = 150 + 800;

export function FinaleFill({ from, pose = 'cheer', reduced, leaving = false }: { from: DOMRect | null; pose?: Pose; reduced: boolean; leaving?: boolean }) {
  const nigiRef = useRef<HTMLDivElement>(null);
  const [travels] = useState(() => !leaving && !reduced && from !== null && canAnimate());
  const [settled, setSettled] = useState(false);
  // FLIP: Nigi starts exactly where the anchor drew it (held there for 300 ms), then travels to the centre.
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
  const still = reduced || leaving;
  const swap = !still && pose !== 'cheer';
  const cls = ['ob-finale', reduced ? 'is-still' : '', leaving ? 'is-leaving' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls} data-theme="snow" aria-hidden="true">
      {/* will-change only while the fill rises. */}
      <div className={settled || still ? 'ob-fill' : 'ob-fill is-rising'} onAnimationEnd={() => setSettled(true)} />
      <div className="ob-fill-stage">
        <div className={travels || still ? 'ob-fill-nigi' : 'ob-fill-nigi is-plain'} ref={nigiRef}>
          {swap && (
            <div className="ob-fill-calm">
              <NigiPose pose={pose} />
            </div>
          )}
          <div className={swap ? 'ob-fill-cheer is-swap' : 'ob-fill-cheer'}>
            <NigiPose pose="cheer" />
          </div>
          {!still && (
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
