// The phone keyboard (D138): iOS Safari and Android Chrome don't shrink the page for the on-screen
// keyboard, they shrink only the visual viewport, so a zone stuck to the page's bottom would sit behind
// the keyboard. Add card's and Paste a list's sticky zones read --kb-offset (the keyboard's height over
// the page) as their `bottom`, so the format bar and Save card stay above it. Only those two zones: no
// change to index.html's viewport line, so every other screen behaves as before.
// R-C2 (D145): Review joins it while a typed card is at its question (`enabled`): the session's height and the
// card's top space read --kb-offset, so the field and Check answer sit above the keyboard.
import { useEffect, type RefObject } from 'react';

/** How far the visual viewport's bottom sits above the page's: innerHeight − height − offsetTop, never below 0. */
export function keyboardOffset(innerHeight: number, vv: { height: number; offsetTop: number }): number {
  const d = innerHeight - vv.height - vv.offsetTop;
  return d > 1 ? Math.round(d) : 0;
}

/**
 * CR-19F H1: a visual-viewport resize reveals the focused field only at no pinch zoom (scale 1). Zooming in
 * resizes the visual viewport too, and pulling the page back to the field then would fight the pinch.
 */
export function resizeReveals(scale: number | undefined): boolean {
  return Math.abs((scale ?? 1) - 1) < 0.01;
}

/** A field the keyboard types into: a textarea, or a text-like input (not a chip's radio or a row's checkbox). */
const TEXT_FIELD = 'textarea, input:not([type]), input[type="text"], input[type="search"]';

/**
 * Keeps --kb-offset on `ref`'s element, and on the root (the screen's scroll padding and bottom room read it
 * there), up to date while it's on screen. UI-CRIT-19D 1 (focus-not-obscured): when the keyboard's height
 * changes, and when a field is focused while it's up, the focused text field in the screen's form (.compose)
 * is scrolled clear of the zone.
 */
export function useKeyboardOffset(ref: RefObject<HTMLElement | null>, enabled = true): void {
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const el = ref.current;
    if (!enabled || !vv || !el) return;
    const root = document.documentElement;
    const scope = el.parentElement;
    let frame = 0;
    let focusFrame = 0;
    let last = -1;
    let reveal = false;
    const revealFocused = () => {
      const a = document.activeElement;
      const form = scope?.querySelector('.compose');
      if (a instanceof HTMLElement && form?.contains(a) && a.matches(TEXT_FIELD)) a.scrollIntoView({ block: 'nearest' });
    };
    // `resize` is the keyboard opening, closing or changing height; `scroll` (the visual viewport panning)
    // only moves the zone, so a scroll by hand isn't pulled back to the field.
    const update = (fromResize: boolean) => {
      reveal ||= fromResize;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const px = keyboardOffset(window.innerHeight, vv);
        const show = reveal && last !== -1;
        reveal = false;
        if (px === last) return;
        last = px;
        el.style.setProperty('--kb-offset', `${px}px`);
        root.style.setProperty('--kb-offset', `${px}px`);
        if (show) revealFocused();
      });
    };
    // A field tapped, or reached with Tab or Next, while the keyboard is up.
    const onFocusIn = () => {
      if (last <= 0) return;
      cancelAnimationFrame(focusFrame);
      focusFrame = requestAnimationFrame(revealFocused);
    };
    const onResize = () => update(resizeReveals(vv.scale));
    const onScroll = () => update(false);
    update(false);
    vv.addEventListener('resize', onResize);
    vv.addEventListener('scroll', onScroll);
    scope?.addEventListener('focusin', onFocusIn);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(focusFrame);
      vv.removeEventListener('resize', onResize);
      vv.removeEventListener('scroll', onScroll);
      scope?.removeEventListener('focusin', onFocusIn);
      el.style.removeProperty('--kb-offset');
      root.style.removeProperty('--kb-offset');
    };
  }, [ref, enabled]);
}
