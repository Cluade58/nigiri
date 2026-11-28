// Storage (spec §3, §4). Drafts and the theme live in localStorage, never here.
// R-C1 (D140): version 2 adds the notes store. A note holds a card's text; its cards hold the schedule.
// Version 1's cards carried their own text; the one upgrade (fromV1, src/lib/notes.ts) turns each into a
// Basic note with the card's own id, in one upgrade transaction, so a throw leaves version 1 as it was.
// R-C3 (D152): version 3 has exactly version 2's stores and no upgrade function: no record changes. It exists so a
// build from before Cloze cards meets the reload screen (its own check: a native version of 30 or more) instead
// of Cloze notes it would misread.
import { Dexie, type EntityTable, type Transaction } from 'dexie';
import { isClozeSlot, type ClozeSlot } from './cloze';
import { fromV1 } from './notes';
import type { Revlog, SchedFields } from './scheduler';

export const DECK_COLOURS = ['green', 'blue', 'pink', 'orange', 'yellow', 'purple'] as const;
export type DeckColour = (typeof DECK_COLOURS)[number];

export interface Deck {
  id: string;
  name: string;
  colour: DeckColour;
  createdAt: Date;
}

/** One stretch of time a card was set aside (D133): from Set card aside to Bring card back. */
export interface SuspendSpan {
  from: Date;
  to: Date;
}

/** The marks a card can carry (R-A, D133). Never indexed and never scheduling fields (not in SCHED_KEYS). */
export interface CardMarks {
  /** Set card aside: when it was set aside, or null. While set, the card never comes up in reviews. */
  suspendedAt?: Date | null;
  /** Flag for later: when it was flagged, or null. A mark only. */
  flaggedAt?: Date | null;
  /** Earlier set-aside stretches, closed by Bring card back (for the XP bonus, D73 R3). */
  suspendedSpans?: SuspendSpan[];
}

/**
 * R-C1 (D140): 'basic' makes one card; 'reverse' (Both directions) makes the forward and the reverse card. R-C3
 * (D152): 'cloze' makes one card per blank in its front ({{c<n>::words}}; its back is the optional Extra).
 */
export type NoteKind = 'basic' | 'reverse' | 'cloze';
export const NOTE_KINDS: readonly NoteKind[] = ['basic', 'reverse', 'cloze'];

/**
 * Which card of its note: 'fwd' asks the front, 'rev' (the reverse card) asks the back, 'c<n>' (R-C3) asks blank n
 * of a Cloze note's front (1 to 99, no leading zero). The slot is the blank's address; the card's id is its identity.
 */
export type CardSlot = 'fwd' | 'rev' | ClozeSlot;
export const CARD_SLOTS: readonly ('fwd' | 'rev')[] = ['fwd', 'rev'];

/** A slot Nigiri knows: 'fwd', 'rev' or 'c1' to 'c99'. */
export function isCardSlot(v: unknown): v is CardSlot {
  return v === 'fwd' || v === 'rev' || (typeof v === 'string' && isClozeSlot(v));
}

/**
 * R-C1 (D140): the text a student wrote, once. Its cards show it through faceOf(note, slot) (src/lib/notes.ts);
 * derived text is never stored. On screen it's always "card": the word "note" never appears.
 */
export interface Note {
  id: string;
  deckId: string;
  kind: NoteKind;
  front: string;
  back: string;
  createdAt: Date;
  /**
   * R-B (D137): 'paste' for a note made from Paste a list. Missing = written on Add card. Only writing XP
   * reads it (pasted notes earn none); never indexed, and nothing ever changes it after the note is made.
   */
  origin?: CardOrigin;
  /**
   * R-C2 (D144): 'type' when the card is answered by typing first (Type the answer). Missing = Show answer.
   * An answer mode only: scheduling never reads it. No index and no Dexie version bump.
   */
  answerMode?: AnswerMode;
  /**
   * R-C2 (D144, D145): other ways to write the back (the forward card's answer) and the front (the reverse
   * card's answer), each a non-empty trimmed line, at most MAX_ACCEPT. Missing = none. Kept when Type the
   * answer is turned off, so nothing typed is lost.
   */
  acceptBack?: string[];
  acceptFront?: string[];
}

/** R-C2 (D144): the one answer mode a note can carry. */
export type AnswerMode = 'type';
/** R-C2 (D145): at most this many Also accept lines per side. */
export const MAX_ACCEPT = 10;

/**
 * A card: which note and slot it shows, plus the scheduling fields exactly as ts-fsrs returns them and the
 * marks (R-A, D133): a rating, an undo and a text edit never touch the marks. A card without them reads as
 * not set aside, not flagged and never set aside before. R-C1: cards carry no text.
 */
export type Card = SchedFields &
  CardMarks & {
    id: string;
    deckId: string;
    noteId: string;
    slot: CardSlot;
    createdAt: Date;
  };

/** A card as version 1 stored it, with its own text (and origin), before R-C1's notes. */
export type CardV1 = SchedFields &
  CardMarks & {
    id: string;
    deckId: string;
    front: string;
    back: string;
    createdAt: Date;
    origin?: CardOrigin;
  };

/** The one origin a note can carry (D137). Missing means written. */
export type CardOrigin = 'paste';

/** A review: its own id, the card and deck, plus the revlog as ts-fsrs returns it. Never edited. */
export type Review = Revlog & {
  id: string;
  cardId: string;
  deckId: string;
};

/** One test per deck. The date is a calendar day kept as text (D31). */
export interface Test {
  deckId: string;
  date: string;
}

export const SETTINGS_ID = 'settings';
export interface Settings {
  id: typeof SETTINGS_ID;
  /** D59: starts at 15, from 5 to 120. */
  minutesPerDay: number;
  /** Step 5's What's new note; null until one is shown. */
  lastWhatsNewSeen: string | null;
  /** D89, D91: 50, 100, 200 or 300 XP a day, or null for no goal. Read-only against XP (D73). */
  dailyGoalXp: DailyGoal | null;
  /** D90, D91: name ideas for decks, at most 12, each 1 to 40 characters, unique ignoring case. */
  subjects: string[];
}

export const DAILY_GOALS = [50, 100, 200, 300] as const;
export type DailyGoal = (typeof DAILY_GOALS)[number];

export const DEFAULT_SETTINGS: Settings = { id: SETTINGS_ID, minutesPerDay: 15, lastWhatsNewSeen: null, dailyGoalXp: null, subjects: [] };

export type NigiriDb = Dexie & {
  decks: EntityTable<Deck, 'id'>;
  notes: EntityTable<Note, 'id'>;
  cards: EntityTable<Card, 'id'>;
  reviews: EntityTable<Review, 'id'>;
  tests: EntityTable<Test, 'deckId'>;
  settings: EntityTable<Settings, 'id'>;
};

export const DB_NAME = 'nigiri';

/** Dexie stores version N as IndexedDB version N × 10: version 3 is 30 (version 2 was 20, version 1 was 10). */
export const DB_VERSION = 3;

/** Version 1's stores, exactly as the first schema declared them (kept so a version 1 database upgrades). */
export const V1_STORES = {
  decks: 'id, createdAt',
  cards: 'id, deckId, dueAt, createdAt',
  reviews: 'id, cardId, deckId, reviewTime',
  tests: 'deckId',
  settings: 'id',
} as const;

export const V2_STORES = {
  decks: 'id, createdAt',
  notes: 'id, deckId, createdAt',
  cards: 'id, deckId, dueAt, createdAt, noteId',
  reviews: 'id, cardId, deckId, reviewTime',
  tests: 'deckId',
  settings: 'id',
} as const;

/**
 * The version 2 upgrade: every version 1 card through `migrate` (fromV1), its note added and the card
 * replaced by its text-free self, inside Dexie's one upgrade transaction. It reads and writes only cards and
 * notes: reviews, decks, tests, settings and localStorage are never touched. If anything throws, Dexie
 * aborts the upgrade and the database stays at version 1, unchanged.
 */
export async function upgradeToV2(tx: Transaction, migrate: typeof fromV1 = fromV1): Promise<void> {
  const old = (await tx.table('cards').toArray()) as CardV1[];
  if (old.length === 0) return;
  const notes: Note[] = [];
  const cards: Card[] = [];
  for (const c of old) {
    const out = migrate(c);
    notes.push(out.note);
    cards.push(out.card);
  }
  await tx.table('notes').bulkAdd(notes);
  await tx.table('cards').bulkPut(cards);
}

export interface CreateDbOptions {
  /** Tests only: the per-card migration (to make the upgrade throw). Defaults to fromV1. */
  migrate?: typeof fromV1;
}

export function createDb(name: string = DB_NAME, options: CreateDbOptions = {}): NigiriDb {
  const db = new Dexie(name) as NigiriDb;
  db.version(1).stores(V1_STORES);
  db.version(2)
    .stores(V2_STORES)
    .upgrade((tx) => upgradeToV2(tx, options.migrate));
  // R-C3 (D152): the same stores, no upgrade function. A version 2 database opens at 30 with every record as it was.
  db.version(DB_VERSION).stores(V2_STORES);
  db.on('populate', (tx) => {
    tx.table('settings').add({ ...DEFAULT_SETTINGS });
  });
  return db;
}

/** A settings record from before the goal and subjects (D91) reads as no goal and no subjects. */
export async function getSettings(db: NigiriDb): Promise<Settings> {
  const stored = await db.settings.get(SETTINGS_ID);
  return { ...DEFAULT_SETTINGS, ...stored, subjects: [...(stored?.subjects ?? [])] };
}
