// Export, check and restore (spec §3, §4; D12, D54). The UI arrives in build pass B2.
// R-A (D133): cards carry suspendedAt, flaggedAt and suspendedSpans; a file without them restores with
// nothing set aside or flagged. R-B (D137): a pasted card carries origin 'paste'.
// R-C1 (D140): format 2 adds `notes` (the text, and origin); its cards carry noteId and slot and no text.
// R-C2 (D144): a note may carry answerMode 'type' and its Also accept lists; still format 2 (older files have none).
// R-C3 (D152): format 3, always written, adds Cloze notes (kind 'cloze', cards 'c1'…'c99'). Restore accepts 1, 2
// and 3 with the kinds tied to the format: 1 = basic, 2 = basic or reverse, 3 = all three. An older build refuses a
// format 3 file before it writes anything ("made by a different version"). Format 4 and up is refused here.
// A format 1 file restores through the same fromV1 as the database's version 2 upgrade, then is checked
// like a format 2 file.
// The file names the app, a format number and its scheduler; dates become ISO text.
// Restore checks every record and date before touching anything, then replaces all six stores in
// one transaction. The theme and the drafts live outside the database, so Restore never touches them.
import {
  CARD_SLOTS,
  DAILY_GOALS,
  isCardSlot,
  DECK_COLOURS,
  DEFAULT_SETTINGS,
  MAX_ACCEPT,
  NOTE_KINDS,
  SETTINGS_ID,
  getSettings,
  type Card,
  type CardV1,
  type Deck,
  type NigiriDb,
  type Note,
  type Review,
  type Settings,
  type Test,
} from './db';
import { fromV1, noteProblem } from './notes';
import type { CardSlot, NoteKind } from './db';
import { SCHEDULER_STAMP } from './scheduler';
import { MAX_MINUTES_PER_DAY, MIN_MINUTES_PER_DAY } from './testMode';
import { isDayKey, localDayKey } from './time';
import { MAX_SUBJECTS, isValidSubjectList } from './subjects';

export const BACKUP_APP = 'nigiri';
export const BACKUP_FORMAT = 3;
/** Every format Restore reads (R-C3): 1 (cards with their own text), 2 (notes), 3 (notes with Cloze). */
export const BACKUP_FORMATS = [1, 2, 3] as const;

export interface BackupData {
  decks: Deck[];
  notes: Note[];
  cards: Card[];
  reviews: Review[];
  tests: Test[];
  settings: Settings;
}

/** D60: nigiri-backup-YYYY-MM-DD.json, by the local date. */
export function backupFileName(now: Date): string {
  return `nigiri-backup-${localDayKey(now)}.json`;
}

/** Reads everything in one transaction, so the file is one consistent moment. */
export async function readAll(db: NigiriDb): Promise<BackupData> {
  return db.transaction('r', [db.decks, db.notes, db.cards, db.reviews, db.tests, db.settings], async () => {
    const [decks, notes, cards, reviews, tests, settings] = await Promise.all([
      db.decks.toArray(),
      db.notes.toArray(),
      db.cards.toArray(),
      db.reviews.toArray(),
      db.tests.toArray(),
      getSettings(db),
    ]);
    return { decks, notes, cards, reviews, tests, settings };
  });
}

/** The export file as an object (dates still Dates; JSON.stringify writes them as ISO text). */
export async function exportBackup(db: NigiriDb, now: Date) {
  const data = await readAll(db);
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt: now,
    scheduler: { ...SCHEDULER_STAMP },
    decks: data.decks,
    // R-B (D137): `origin` only when the note was pasted; a written note writes none. R-C2 (D144): the answer
    // mode and each Also accept list only when set.
    notes: data.notes.map(({ origin, answerMode, acceptBack, acceptFront, ...n }) => ({
      ...n,
      ...(origin === 'paste' ? { origin } : {}),
      ...(answerMode === 'type' ? { answerMode } : {}),
      ...(acceptBack && acceptBack.length > 0 ? { acceptBack } : {}),
      ...(acceptFront && acceptFront.length > 0 ? { acceptFront } : {}),
    })),
    // R-A (D133): every card carries its three marks; a card from before them writes none set.
    cards: data.cards.map((c) => ({
      ...c,
      suspendedAt: c.suspendedAt ?? null,
      flaggedAt: c.flaggedAt ?? null,
      suspendedSpans: c.suspendedSpans ?? [],
    })),
    reviews: data.reviews,
    tests: data.tests,
    settings: {
      minutesPerDay: data.settings.minutesPerDay,
      lastWhatsNewSeen: data.settings.lastWhatsNewSeen,
      dailyGoalXp: data.settings.dailyGoalXp,
      subjects: data.settings.subjects,
    },
  };
}

export async function exportBackupText(db: NigiriDb, now: Date): Promise<string> {
  return JSON.stringify(await exportBackup(db, now), null, 2);
}

export type CheckResult = { ok: true; data: BackupData } | { ok: false; message: string; detail: string };

class Reject extends Error {
  constructor(
    readonly plain: string,
    readonly detail: string,
  ) {
    super(plain);
  }
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function str(o: Obj, key: string, what: string): string {
  const v = o[key];
  if (typeof v !== 'string') throw new Reject(`${what} is missing some of its text.`, `${key} is not text`);
  return v;
}

function id(o: Obj, key: string, what: string): string {
  const v = str(o, key, what);
  if (!v) throw new Reject(`${what} is missing its name tag.`, `${key} is empty`);
  return v;
}

function date(o: Obj, key: string, what: string): Date {
  const v = o[key];
  if (typeof v !== 'string' || !ISO.test(v)) throw new Reject(`${what} has a date that isn't a real date.`, `${key}: ${String(v)}`);
  const d = new Date(v);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 19) !== v.slice(0, 19)) {
    throw new Reject(`${what} has a date that isn't a real date.`, `${key}: ${v}`);
  }
  return d;
}

function dateOrNull(o: Obj, key: string, what: string): Date | null {
  return o[key] === null ? null : date(o, key, what);
}

function num(o: Obj, key: string, what: string): number {
  const v = o[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Reject(`${what} has a number that can't be read.`, `${key}: ${String(v)}`);
  return v;
}

function int(o: Obj, key: string, what: string, min: number, max: number): number {
  const v = num(o, key, what);
  if (!Number.isInteger(v) || v < min || v > max) throw new Reject(`${what} has a number that can't be read.`, `${key}: ${v}`);
  return v;
}

function oneOf<T extends string>(o: Obj, key: string, what: string, allowed: readonly T[]): T {
  const v = o[key];
  if (typeof v !== 'string' || !allowed.includes(v as T)) throw new Reject(`${what} has a setting Nigiri doesn't know.`, `${key}: ${String(v)}`);
  return v as T;
}

function cardIdField(o: Obj, what: string): string {
  const v = o.cardId;
  if (typeof v === 'string' && v) return v;
  throw new Reject(`${what} is missing its name tag.`, `cardId: ${String(v)}`);
}

function list(file: Obj, key: string, plain: string): Obj[] {
  const v = file[key];
  if (!Array.isArray(v)) throw new Reject(`This backup is missing its ${plain}.`, `${key} is not a list`);
  return v.map((item, i) => {
    if (!isObj(item)) throw new Reject(`This backup has a broken record in its ${plain}.`, `${key}[${i}]`);
    return item;
  });
}

const SCHEDULE_STATUSES = ['new', 'learning', 'review'] as const;

function parseDeck(o: Obj): Deck {
  const what = 'A deck';
  return { id: id(o, 'id', what), name: str(o, 'name', what), colour: oneOf(o, 'colour', what, DECK_COLOURS), createdAt: date(o, 'createdAt', what) };
}

/** R-A (D133): an optional date that reads as null when it's missing, as in a file from before the marks. */
function optionalDate(o: Obj, key: string, what: string): Date | null {
  return o[key] === undefined ? null : dateOrNull(o, key, what);
}

/** The card's set-aside stretches: missing reads as none; otherwise a list of {from, to} dates, from ≤ to. */
function spans(o: Obj, what: string): { from: Date; to: Date }[] {
  const v = o.suspendedSpans;
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new Reject(`${what} has a date that isn't a real date.`, 'suspendedSpans is not a list');
  return v.map((item, i) => {
    if (!isObj(item)) throw new Reject(`${what} has a date that isn't a real date.`, `suspendedSpans[${i}]`);
    const from = date(item, 'from', what);
    const to = date(item, 'to', what);
    if (from.getTime() > to.getTime()) throw new Reject(`${what} has a date that isn't a real date.`, `suspendedSpans[${i}]: from after to`);
    return { from, to };
  });
}

/**
 * R-B (D137): a pasted card's origin. Missing reads as written; any value other than 'paste' is refused,
 * so a hand-edited file can't turn pasted cards into written ones (or the other way) without saying so.
 */
function origin(o: Obj, what: string): { origin?: 'paste' } {
  const v = o.origin;
  if (v === undefined) return {};
  if (v === 'paste') return { origin: 'paste' };
  throw new Reject(`${what} has a setting Nigiri doesn't know.`, `origin: ${String(v)}`);
}

/**
 * R-C2 (D144): a note's answer mode. Missing reads as Show answer; any value other than 'type' is refused, like
 * origin, so a hand-edited file can't switch a mode Nigiri doesn't have.
 */
function answerMode(o: Obj, what: string): { answerMode?: 'type' } {
  const v = o.answerMode;
  if (v === undefined) return {};
  if (v === 'type') return { answerMode: 'type' };
  throw new Reject(`${what} has a setting Nigiri doesn't know.`, `answerMode: ${String(v)}`);
}

/** R-C2 (D145): an Also accept list. Missing reads as none; otherwise a list of text, at most MAX_ACCEPT. */
function acceptList(o: Obj, key: 'acceptBack' | 'acceptFront', what: string): { acceptBack?: string[] } | { acceptFront?: string[] } {
  const v = o[key];
  if (v === undefined) return {};
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new Reject(`${what} is missing some of its text.`, `${key} is not a list of text`);
  // Builder's wording (reported): the field's own limit, "Up to 10".
  if (v.length > MAX_ACCEPT) throw new Reject(`${what} has more than ${MAX_ACCEPT} other ways to write its answer.`, `${key}: ${v.length} entries`);
  // R-D1 §0.3 (CR-19K): every entry is one line, as saving makes it (cleanAccept splits lines). An entry with a
  // line break could otherwise be restored and then refused silently by a review-mode edit sheet. Builder's wording.
  const broken = (v as string[]).findIndex((x) => /[\r\n]/.test(x));
  if (broken >= 0) throw new Reject(`${what} has another way to write its answer that takes more than one line.`, `${key}[${broken}] has a line break`);
  return { [key]: [...(v as string[])] };
}

/** The scheduling fields and marks every card carries, in either format. */
function cardCore(o: Obj, what: string) {
  return {
    suspendedAt: optionalDate(o, 'suspendedAt', what),
    flaggedAt: optionalDate(o, 'flaggedAt', what),
    suspendedSpans: spans(o, what),
    id: id(o, 'id', what),
    deckId: id(o, 'deckId', what),
    createdAt: date(o, 'createdAt', what),
    stability: num(o, 'stability', what),
    stabilityFast: num(o, 'stabilityFast', what),
    difficulty: num(o, 'difficulty', what),
    dueAt: date(o, 'dueAt', what),
    lastReviewAt: dateOrNull(o, 'lastReviewAt', what),
    state: int(o, 'state', what, 0, 3),
    scheduleStatus: oneOf(o, 'scheduleStatus', what, SCHEDULE_STATUSES),
    cardId: cardIdField(o, what),
    reps: int(o, 'reps', what, 0, Number.MAX_SAFE_INTEGER),
    lapses: int(o, 'lapses', what, 0, Number.MAX_SAFE_INTEGER),
    scheduledDays: num(o, 'scheduledDays', what),
    learningStep: int(o, 'learningStep', what, 0, Number.MAX_SAFE_INTEGER),
  };
}

/** A format 1 card: its own text and origin (it goes through fromV1, like the database upgrade). */
function parseCardV1(o: Obj): CardV1 {
  const what = 'A card';
  return { ...origin(o, what), ...cardCore(o, what), front: str(o, 'front', what), back: str(o, 'back', what) } as CardV1;
}

/** A card's slot: 'fwd' or 'rev' in format 2; in format 3 (R-C3) also a blank's 'c1' to 'c99'. */
function slotField(o: Obj, what: string, format: 2 | 3): CardSlot {
  const v = o.slot;
  if (format === 2 ? typeof v === 'string' && (CARD_SLOTS as readonly string[]).includes(v) : isCardSlot(v)) return v as CardSlot;
  throw new Reject(`${what} has a setting Nigiri doesn't know.`, `slot: ${String(v)}`);
}

/** A format 2 or 3 card: no text; which note it shows and which slot. */
function parseCard(o: Obj, format: 2 | 3): Card {
  const what = 'A card';
  return { ...cardCore(o, what), noteId: id(o, 'noteId', what), slot: slotField(o, what, format) } as Card;
}

/** The kinds each format can hold (R-C3, D152): format 2 knows no Cloze note. */
const KINDS_OF: Record<2 | 3, readonly NoteKind[]> = { 2: ['basic', 'reverse'], 3: NOTE_KINDS };

/**
 * A format 2 or 3 note: the text, its kind, origin 'paste' when pasted, and R-C2's typed-answer fields. R-C3: a
 * Cloze note never has an answer mode or Also accept lists (saves never write them), so a file with them is refused.
 */
function parseNote(o: Obj, format: 2 | 3): Note {
  const what = 'A card';
  const note: Note = {
    ...origin(o, what),
    id: id(o, 'id', what),
    deckId: id(o, 'deckId', what),
    kind: oneOf(o, 'kind', what, KINDS_OF[format]),
    front: str(o, 'front', what),
    back: str(o, 'back', what),
    createdAt: date(o, 'createdAt', what),
    ...answerMode(o, what),
    ...acceptList(o, 'acceptBack', what),
    ...acceptList(o, 'acceptFront', what),
  };
  if (note.kind === 'cloze' && (note.answerMode !== undefined || note.acceptBack !== undefined || note.acceptFront !== undefined)) {
    throw new Reject(`${what} has a setting Nigiri doesn't know.`, `note ${note.id}: a Cloze note with answerMode or an Also accept list`);
  }
  return note;
}

function parseReview(o: Obj): Review {
  const what = 'A review';
  const rating = o.rating;
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 4) {
    throw new Reject("A review has a rating Nigiri doesn't know.", `rating: ${String(rating)}`);
  }
  return {
    id: id(o, 'id', what),
    cardId: cardIdField(o, what),
    deckId: id(o, 'deckId', what),
    rating,
    reviewTime: date(o, 'reviewTime', what),
    stability: num(o, 'stability', what),
    stabilityFast: num(o, 'stabilityFast', what),
    difficulty: num(o, 'difficulty', what),
    dueAt: date(o, 'dueAt', what),
    lastReviewAt: dateOrNull(o, 'lastReviewAt', what),
    state: int(o, 'state', what, 0, 3),
    scheduleStatus: oneOf(o, 'scheduleStatus', what, SCHEDULE_STATUSES),
    scheduledDays: num(o, 'scheduledDays', what),
    learningStep: int(o, 'learningStep', what, 0, Number.MAX_SAFE_INTEGER),
  } as Review;
}

function parseTest(o: Obj): Test {
  const deckId = id(o, 'deckId', 'A test');
  const d = o.date;
  if (!isDayKey(d)) throw new Reject(`A test date isn't a real day (${String(d)}).`, `test date: ${String(d)}`);
  return { deckId, date: d };
}

function parseSettings(v: unknown): Settings {
  if (!isObj(v)) throw new Reject('This backup is missing its settings.', 'settings is not an object');
  const minutesPerDay = int(v, 'minutesPerDay', 'The minutes-a-day setting', MIN_MINUTES_PER_DAY, MAX_MINUTES_PER_DAY);
  const w = v.lastWhatsNewSeen;
  if (w !== null && typeof w !== 'string') throw new Reject('This backup has a setting Nigiri doesn\'t know.', 'lastWhatsNewSeen');
  // D91: both are optional, so an older file (without them) restores with no goal and no subjects.
  const goal = v.dailyGoalXp === undefined ? null : v.dailyGoalXp;
  if (goal !== null && !(DAILY_GOALS as readonly unknown[]).includes(goal)) {
    throw new Reject("This backup has a daily goal Nigiri doesn't know.", `dailyGoalXp: ${String(goal)}`);
  }
  const subjects = v.subjects === undefined ? [] : v.subjects;
  if (!isValidSubjectList(subjects)) {
    throw new Reject(`This backup has a subjects list Nigiri can't read (at most ${MAX_SUBJECTS}, each 1 to 40 characters).`, 'subjects');
  }
  return { id: SETTINGS_ID, minutesPerDay, lastWhatsNewSeen: w, dailyGoalXp: goal as Settings['dailyGoalXp'], subjects: [...subjects] };
}

function unique(items: { key: string }[], plain: string): void {
  const seen = new Set<string>();
  for (const { key } of items) {
    if (seen.has(key)) throw new Reject(`This backup lists the same ${plain} twice.`, `duplicate ${plain}: ${key}`);
    seen.add(key);
  }
}

/** D140's refusals in plain words. Builder's wording; "note" never appears on screen (D142). */
const NOTE_PROBLEM_LINE = {
  'unknown-note': "A card's text isn't in this backup.",
  'deck-mismatch': 'A card is in a different deck than its text.',
  'card-id': "A card's name tag doesn't match.",
  'no-cards': "This backup has a card's text without the card.",
  'duplicate-slot': 'This backup lists the same card twice.',
  'rev-alone': "A reverse card in this backup doesn't match its card.",
  // R-C3: builder's wording; "blank" and "front" are the on-screen words (D154).
  'blank-broken': "A card's blanks in this backup can't be read.",
  'blank-mismatch': "A card in this backup doesn't match the blanks in its front.",
} as const;

/** Checks a backup file's text. Nothing is written. Every rejection says what was wrong in plain words. */
export function checkBackup(text: string): CheckResult {
  try {
    let file: unknown;
    try {
      file = JSON.parse(text);
    } catch {
      throw new Reject("This file isn't a Nigiri backup.", 'not JSON');
    }
    if (!isObj(file) || file.app !== BACKUP_APP) throw new Reject("This file isn't a Nigiri backup.", `app: ${isObj(file) ? String(file.app) : typeof file}`);
    if (!(BACKUP_FORMATS as readonly unknown[]).includes(file.format)) {
      throw new Reject(`This backup was made by a different version of Nigiri (format ${String(file.format)}), so it can't be restored here.`, `format: ${String(file.format)}`);
    }
    const sched = file.scheduler;
    if (!isObj(sched) || sched.model !== SCHEDULER_STAMP.model || sched.package !== SCHEDULER_STAMP.package) {
      throw new Reject("This backup was made with a different way of scheduling cards, so it can't be restored here.", `scheduler: ${JSON.stringify(sched)}`);
    }
    if (typeof file.exportedAt !== 'string' || Number.isNaN(new Date(file.exportedAt).getTime())) {
      throw new Reject("This backup has a date that isn't a real date.", 'exportedAt');
    }
    const decks = list(file, 'decks', 'decks').map(parseDeck);
    let notes: Note[];
    let cards: Card[];
    if (file.format === 1) {
      // D140: exactly what the version 2 upgrade does to the same cards.
      const v1 = list(file, 'cards', 'cards').map(parseCardV1);
      unique(v1.map((c) => ({ key: c.id })), 'card');
      const moved = v1.map(fromV1);
      notes = moved.map((m) => m.note);
      cards = moved.map((m) => m.card);
    } else {
      const format = file.format as 2 | 3;
      notes = list(file, 'notes', 'cards').map((o) => parseNote(o, format));
      cards = list(file, 'cards', 'cards').map((o) => parseCard(o, format));
    }
    const reviews = list(file, 'reviews', 'reviews').map(parseReview);
    const tests = list(file, 'tests', 'tests').map(parseTest);
    const settings = parseSettings(file.settings);

    unique(decks.map((d) => ({ key: d.id })), 'deck');
    unique(notes.map((n) => ({ key: n.id })), 'card');
    unique(cards.map((c) => ({ key: c.id })), 'card');
    unique(reviews.map((r) => ({ key: r.id })), 'review');
    unique(tests.map((t) => ({ key: t.deckId })), 'test');

    const deckIds = new Set(decks.map((d) => d.id));
    for (const n of notes) if (!deckIds.has(n.deckId)) throw new Reject("A card belongs to a deck that isn't in this backup.", `note ${n.id} → deck ${n.deckId}`);
    /** Each card's deck: a review must be in its card's deck (LS-7). */
    const deckOfCard = new Map(cards.map((c) => [c.id, c.deckId]));
    for (const c of cards) if (!deckIds.has(c.deckId)) throw new Reject("A card belongs to a deck that isn't in this backup.", `card ${c.id} → deck ${c.deckId}`);
    // D140: every card's text exists, in its deck; each note has exactly its cards (one forward card, and a
    // reverse card only on a Both directions note; R-C3: one card per blank, the front parsing fully, through the
    // same blanksOf as Add card). The words never say "note" (D142).
    const problem = noteProblem(notes, cards);
    if (problem) throw new Reject(NOTE_PROBLEM_LINE[problem.kind], `${problem.kind}: ${'cardId' in problem ? `card ${problem.cardId}` : `note ${problem.noteId}`}`);
    for (const r of reviews) {
      const cardDeck = deckOfCard.get(r.cardId);
      if (cardDeck === undefined) throw new Reject("A review belongs to a card that isn't in this backup.", `review ${r.id} → card ${r.cardId}`);
      if (!deckIds.has(r.deckId)) throw new Reject("A review belongs to a deck that isn't in this backup.", `review ${r.id} → deck ${r.deckId}`);
      // The app never writes one (cards never change deck), but a hand-edited file could. Restored, it
      // would outlive its deck's delete and make the next export fail this check.
      if (r.deckId !== cardDeck) throw new Reject('A review belongs to a different deck than its card.', `review ${r.id} → deck ${r.deckId}, card ${r.cardId} → deck ${cardDeck}`);
    }
    for (const t of tests) if (!deckIds.has(t.deckId)) throw new Reject("A test belongs to a deck that isn't in this backup.", `test → deck ${t.deckId}`);

    return { ok: true, data: { decks, notes, cards, reviews, tests, settings } };
  } catch (e) {
    if (e instanceof Reject) return { ok: false, message: e.plain, detail: e.detail };
    return { ok: false, message: "This file isn't a Nigiri backup.", detail: String(e) };
  }
}

/** Replaces all six stores in one transaction. Call only with data from a passing checkBackup. */
export async function replaceAll(db: NigiriDb, data: BackupData): Promise<void> {
  await db.transaction('rw', [db.decks, db.notes, db.cards, db.reviews, db.tests, db.settings], async () => {
    await Promise.all([db.decks.clear(), db.notes.clear(), db.cards.clear(), db.reviews.clear(), db.tests.clear(), db.settings.clear()]);
    await db.decks.bulkAdd(data.decks);
    await db.notes.bulkAdd(data.notes);
    await db.cards.bulkAdd(data.cards);
    await db.reviews.bulkAdd(data.reviews);
    await db.tests.bulkAdd(data.tests);
    await db.settings.add({ ...DEFAULT_SETTINGS, ...data.settings, id: SETTINGS_ID });
  });
}

/**
 * Settings' line for a file that didn't pass the check (QA-1 F1): what was wrong, that nothing
 * changed, and the next tap. A reason that already says "so it can't be restored here" loses that
 * part, since the line starts with "Not restored."
 */
export function restoreRejectLine(message: string): string {
  if (message === "This file isn't a Nigiri backup.") {
    return "Not restored. That file isn't a Nigiri backup, so nothing changed. Tap Restore a backup to pick another.";
  }
  const reason = message.replace(/, so it can't be restored here\.$/, '').replace(/\.$/, '');
  return `Not restored. ${reason}, so nothing changed. Tap Restore a backup to pick another.`;
}

/** Check, then restore. If the check fails, nothing changes and the result says what was wrong. */
export async function restoreBackup(db: NigiriDb, text: string): Promise<CheckResult> {
  const checked = checkBackup(text);
  if (checked.ok) await replaceAll(db, checked.data);
  return checked;
}
