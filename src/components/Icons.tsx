// The mockups' inline SVG icons (one stroke family). Decorative beside visible text: aria-hidden.
export function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

export function Chevron() {
  return (
    <svg className="chev" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M6 3l5 5-5 5" />
    </svg>
  );
}

export function ChevronDown() {
  return (
    <svg className="chev" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 6l4 4 4-4" />
    </svg>
  );
}

export function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

/** R-D2 (D157): BackIcon mirrored, in its stroke (the Stats readout's Later day / Later week). */
export function ForwardIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

/**
 * R-D1 (D150): the "i" of the review's (i) button, in CloseIcon's stroke. The 24px ring around it is CSS (the
 * button's .info-ring), so the press fill and the focus outline follow the ring. The button has the name.
 */
export function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 11v5.5" />
      <path d="M12 7.6v.01" />
    </svg>
  );
}

/** R-A (D135): ⋯, the review's per-card menu. Three dots in the icon stroke; the button has the name. */
export function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1" fill="currentColor" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
      <circle cx="19" cy="12" r="1" fill="currentColor" />
    </svg>
  );
}

export function CheckSmall() {
  return (
    <svg className="check" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8.5l3 3 7-7" />
    </svg>
  );
}

/** The ink check on the theme in use (mockups/settings.html). */
export function CheckTheme() {
  return (
    <svg className="ok" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

export function MinusIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5 10h10" />
    </svg>
  );
}

export function PlusSmall() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5 10h10M10 5v10" />
    </svg>
  );
}

export function CheckColour() {
  return (
    <svg className="ok" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M4 10.5l4 4 8-9" />
    </svg>
  );
}

/** Today's tab: a sun. */
export function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </svg>
  );
}

/** Decks' tab: two stacked cards. */
export function CardsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3.5" y="7.5" width="13" height="13" rx="2.5" />
      <path d="M8 4.5h10a2.5 2.5 0 0 1 2.5 2.5v10" />
    </svg>
  );
}

/** Progress's tab: three bars. */
export function BarsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 20v-6M12 20V5M19 20v-10M3 20.5h18" />
    </svg>
  );
}

/** The check on a picked deck chip (Add card). */
export function CheckChip() {
  return (
    <svg className="chip-check" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8.5l3 3 7-7" />
    </svg>
  );
}

/** The check in a done Getting started step (round 1 plan §8c): the tile's colour on an ink disc. */
export function StepCheck() {
  return (
    <svg className="gs-check" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-6.5" />
    </svg>
  );
}

/** R-B (plan §3): the format bar's glyphs, 18px in a 24 box, beside their words. */
export function BoldIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="fmt-glyph is-bold">
      <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" />
    </svg>
  );
}

export function ListIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="fmt-glyph">
      <circle cx="5" cy="6" r="1" fill="currentColor" />
      <circle cx="5" cy="12" r="1" fill="currentColor" />
      <circle cx="5" cy="18" r="1" fill="currentColor" />
      <path d="M9 6h11M9 12h11M9 18h11" />
    </svg>
  );
}

/** R-C3 (D154, §11.1): Make blank's glyph, "[…]": two brackets and three dots, in the format bar's stroke. */
export function BlankIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="fmt-glyph">
      <path d="M8 5H5v14h3M16 5h3v14h-3" />
      <circle cx="8.5" cy="12" r="1" fill="currentColor" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
      <circle cx="15.5" cy="12" r="1" fill="currentColor" />
    </svg>
  );
}

export function PreviewIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="fmt-glyph">
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M7 12h10" />
    </svg>
  );
}

/** The check in Paste a list's Add box (the picked-chip look: the check carries the state). */
export function BoxCheck() {
  return (
    <svg className="box-check" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8.5l3 3 7-7" />
    </svg>
  );
}
