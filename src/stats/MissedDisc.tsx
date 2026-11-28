// R-D2 (D160(4), UI-CRIT-21A F1): Missed last time's 16px --error disc with its "!", for the Stats row and the Missed
// list's h1: one shared flag. The "!" is an SVG path in the surface colour, not a text glyph, so larger text never
// pushes it out of the disc. The review's label row and Card info keep the app's own MissedFlag (StageBadge).
// Decorative: the words "Missed last time" are always beside it.

/**
 * The disc. `heading`: beside a heading that may wrap, the disc sits on its first line (centred on that line's height),
 * not in the middle of the whole heading.
 */
export function MissedDisc({ heading = false }: { heading?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      className={`tw:block tw:shrink-0 ${heading ? 'tw:self-start tw:mt-[calc((1lh_-_16px)/2)]' : ''}`}
    >
      <circle cx="8" cy="8" r="8" style={{ fill: 'var(--error)' }} />
      <path d="M8 4.25v4.5" style={{ fill: 'none', stroke: 'var(--surface)', strokeWidth: 2, strokeLinecap: 'round' }} />
      <circle cx="8" cy="11.75" r="1.15" style={{ fill: 'var(--surface)' }} />
    </svg>
  );
}
