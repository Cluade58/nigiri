// R-D2 §C6 (D159): the four answer buttons' fills, in one place for the chart's SVG (style.fill) and the HTML swatches
// and bars (background). Ordinal ink steps, darkest at the baseline, never the accent or red: Again is the ink, Hard
// and Good mix the ink toward the tile (70% / 35%; Midnight 60% / 30%, stats.css), Easy is the tile itself. Every mark
// also has an inset 1.5px ink edge, so Easy and Good stay visible on the tile (hand-computed: Again ≥14:1, Hard
// 5.4–6.4, Good about 2–2.6 plus the edge, Easy's edge ≥14:1).
export type GradeKey = 'again' | 'hard' | 'good' | 'easy';

/** Bottom to top in a column, and the readout's and table's order. */
export const GRADES: readonly GradeKey[] = ['again', 'hard', 'good', 'easy'];

export const GRADE_WORD: Record<GradeKey, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' };

export const GRADE_FILL: Record<GradeKey, string> = {
  again: 'var(--ink)',
  hard: 'color-mix(in srgb, var(--ink) var(--grade-hard), var(--tile-bg))',
  good: 'color-mix(in srgb, var(--ink) var(--grade-good), var(--tile-bg))',
  easy: 'var(--tile-bg)',
};

/** The 1.5px ink edge every mark carries. */
export const GRADE_EDGE = 'var(--ink)';
