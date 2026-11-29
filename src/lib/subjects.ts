// Subjects (D90, D91): name ideas for decks, picked on onboarding's Subjects step (back in R-G, D177) and offered as
// chips on New deck. They never make a deck. At most 12, each trimmed and 1 to 40 characters, unique ignoring case.

export const MAX_SUBJECTS = 12;
export const MAX_SUBJECT_LENGTH = 40;

/** The twelve chips on onboarding's subjects step, in this order. */
export const SUBJECT_CHIPS = [
  'Biology',
  'Chemistry',
  'Physics',
  'Maths',
  'History',
  'Geography',
  'English',
  'Spanish',
  'French',
  'Psychology',
  'Economics',
  'Computer science',
] as const;

/** Trims and folds inner runs of spaces, the way a typed subject is kept. */
export const cleanSubject = (text: string): string => text.trim().replace(/\s+/g, ' ');

const fold = (s: string) => s.toLocaleLowerCase('en');

export function sameSubject(a: string, b: string): boolean {
  return fold(a) === fold(b);
}

export function isValidSubject(v: unknown): v is string {
  return typeof v === 'string' && v.length >= 1 && v.length <= MAX_SUBJECT_LENGTH && v === v.trim();
}

/** D91: the whole list or nothing. A bad list refuses the backup file. */
export function isValidSubjectList(v: unknown): v is string[] {
  if (!Array.isArray(v) || v.length > MAX_SUBJECTS) return false;
  const seen = new Set<string>();
  for (const s of v) {
    if (!isValidSubject(s)) return false;
    const k = fold(s);
    if (seen.has(k)) return false;
    seen.add(k);
  }
  return true;
}

/** D90: the subjects that don't have a deck with that name yet (ignoring case and outer spaces). */
export function subjectsWithoutDeck(subjects: readonly string[], deckNames: readonly string[]): string[] {
  const taken = new Set(deckNames.map((n) => fold(n.trim())));
  return subjects.filter((s) => !taken.has(fold(s)));
}

// ---------- Nigi's lines for subjects (plan, "Nigi's lines for subjects") ----------

const LINES: { names: string[]; line: string }[] = [
  { names: ['biology', 'bio'], line: 'Biology. Cells, genes, you. Good pick.' },
  { names: ['chemistry', 'chem'], line: "Chemistry. Let's make the reactions stick." },
  { names: ['physics'], line: 'Physics. Big ideas in small cards.' },
  { names: ['maths', 'math', 'mathematics'], line: 'Maths. Rules and definitions stick well on cards.' },
  { names: ['history'], line: 'History. Names and dates love flashcards.' },
  { names: ['geography', 'geo'], line: 'Geography. Capitals, rivers, the whole map.' },
  { names: ['english', 'english lit', 'literature'], line: 'English. Quotes and themes fit cards well.' },
  { names: ['spanish', 'español'], line: 'Spanish. Vocabulary is what cards do best.' },
  { names: ['french', 'français'], line: 'French. Très bien.' },
  { names: ['psychology', 'psych'], line: 'Psychology is interesting. Brains studying brains.' },
  { names: ['economics', 'econ'], line: 'Economics. Supply, demand, and you.' },
  { names: ['computer science', 'cs', 'comp sci', 'computing'], line: 'Computer science. Terms and ideas, sorted.' },
  { names: ['german'], line: 'German. Long words, short cards.' },
  { names: ['art'], line: 'Art. Names, styles and movements.' },
  { names: ['music'], line: 'Music. Theory terms are great on cards.' },
];

/** Typed subjects with no line of their own rotate through these, and never echo the typed text. */
export const OTHER_LINES = ["Love that. Let's get writing.", "Nice. I'm in.", 'Ooh, good one.'] as const;
export const MANY_LINE = 'Lots to write about. Nice.';

export function subjectLine(subject: string): string | null {
  const k = fold(cleanSubject(subject));
  return LINES.find((l) => l.names.includes(k))?.line ?? null;
}
