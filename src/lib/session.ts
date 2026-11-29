// The review session in progress (R-A, D133), so a phone that locks or reloads mid-session can pick up
// where it was: Today's "Continue Biology". One record in localStorage on this device, never in the
// database, never exported. It never holds a rating: the session's saved ratings are the reviews at or
// after `startedAt` whose card is in scope, read from the reviews store, so nothing unsaved is ever
// replayed and resuming can't duplicate a rating. Every read and write survives storage that's missing
// or blocked (a private window): then there's simply no record. Supersedes D42 ("no resume state").
import type { Card, Review } from './db';
import type { GoalDay } from './onboarding';
import { activeCards, computeDue, leftCount, returningSoon } from './queue';
import { notesTodayOf, type Snapshot } from './snapshot';
import { localDayKey } from './time';
import type { XpParts } from './xp';

export const SESSION_KEY = 'nigiri:session';
/** The scope of a session from Today: every deck. A deck's own session uses its id. */
export const ALL_DECKS = 'all';

/** The card on screen when the record was written, to tell if it's still the same card on resume. */
export interface SessionCurrent {
  cardId: string;
  reps: number;
  lastReviewAtMs: number | null;
}

export interface SessionRecord {
  v: 1;
  /** A deck id, or 'all' for a session from Today. */
  scope: string;
  /** D63's study ahead (the deck page's "Study N cards early"). Today's Continue never resumes it. */
  early: boolean;
  /** When the session began (ms). Its ratings are the in-scope reviews at or after this. */
  startedAt: number;
  /** The local day it began on: a record from another day is discarded. */
  dayKey: string;
  current: SessionCurrent | null;
  /** Cards skipped for this session (Skip for this session). */
  skipped: string[];
  /** What Done compares with: XP, the goal and today's first review when the session began. */
  startXp: XpParts | null;
  startGoal: GoalDay | null;
  hadToday: boolean;
  /** D45: each deck's unstudied count when the session began, for the milestone. */
  startUnstudied: [string, number][];
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function isXpParts(v: unknown): v is XpParts {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return isNum(o.review) && isNum(o.writing) && isNum(o.bonus) && isNum(o.total);
}

function isGoalDay(v: unknown): v is GoalDay {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (o.goal === null || isNum(o.goal)) && isNum(o.xp) && isStr(o.day);
}

function isCurrent(v: unknown): v is SessionCurrent {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return isStr(o.cardId) && isNum(o.reps) && (o.lastReviewAtMs === null || isNum(o.lastReviewAtMs));
}

/** The record as stored, if it has the right shape. Says nothing about whether it's still valid. */
export function parseSession(raw: string | null): SessionRecord | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  if (o.v !== 1 || !isStr(o.scope) || !o.scope || typeof o.early !== 'boolean' || !isNum(o.startedAt) || !isStr(o.dayKey)) return null;
  if (!(o.current === null || isCurrent(o.current))) return null;
  if (!Array.isArray(o.skipped) || !o.skipped.every(isStr)) return null;
  if (!(o.startXp === null || isXpParts(o.startXp)) || !(o.startGoal === null || isGoalDay(o.startGoal))) return null;
  if (typeof o.hadToday !== 'boolean') return null;
  if (!Array.isArray(o.startUnstudied) || !o.startUnstudied.every((e) => Array.isArray(e) && e.length === 2 && isStr(e[0]) && isNum(e[1]))) return null;
  return o as unknown as SessionRecord;
}

/** D133: valid only if it began at or before `now`, on the same local day. */
export function sessionValid(rec: SessionRecord, now: Date): boolean {
  return rec.startedAt <= now.getTime() && localDayKey(now) === rec.dayKey;
}

/** The stored record, valid or not, if it can be read. Reads only. */
export function peekSession(): SessionRecord | null {
  try {
    return parseSession(storage()?.getItem(SESSION_KEY) ?? null);
  } catch {
    return null;
  }
}

/** The stored record if it's still valid at `now`, else null. Reads only: it never removes anything. */
export function readSession(now: Date): SessionRecord | null {
  const rec = peekSession();
  return rec && sessionValid(rec, now) ? rec : null;
}

export function writeSession(rec: SessionRecord): void {
  try {
    storage()?.setItem(SESSION_KEY, JSON.stringify(rec));
  } catch {
    // Storage full or blocked: the session carries on; only Continue is lost.
  }
}

/** Done, Restore, or a record that can't be continued. */
export function clearSession(): void {
  try {
    storage()?.removeItem(SESSION_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Delete deck: the record goes only if it's that deck's session. */
export function clearSessionFor(deckId: string): void {
  try {
    const rec = parseSession(storage()?.getItem(SESSION_KEY) ?? null);
    if (rec && rec.scope === deckId) storage()?.removeItem(SESSION_KEY);
  } catch {
    // Nothing to clear.
  }
}

/**
 * Resume and Undo (D133): the card to show at its question, if `current` is still that card, unchanged
 * (same reps and lastReviewAt), and in the due list (which already leaves out skipped and set-aside
 * cards). Otherwise undefined, and the normal pick runs. Reveal is never stored, so it's always the question.
 */
export function preferredCard<C extends Pick<Card, 'id' | 'reps' | 'lastReviewAt'>>(due: readonly C[], current: SessionCurrent | null | undefined): C | undefined {
  if (!current) return undefined;
  return due.find((c) => c.id === current.cardId && c.reps === current.reps && (c.lastReviewAt ? c.lastReviewAt.getTime() : null) === current.lastReviewAtMs);
}

export const inScope = (scope: string) => (x: { deckId: string }) => scope === ALL_DECKS || x.deckId === scope;

/** The session's saved ratings: in-scope reviews at or after `startedAt` (D133). */
export function sessionReviews<R extends Pick<Review, 'deckId' | 'reviewTime'>>(reviews: readonly R[], scope: string, startedAt: number): R[] {
  const ok = inScope(scope);
  return reviews.filter((r) => r.reviewTime.getTime() >= startedAt && ok(r));
}

export interface ContinueInfo {
  scope: string;
  /** The deck, for "Continue Biology"; null for a session from Today ("Continue review"). */
  deckName: string | null;
  /** Cards rated so far (D136: different cards, as Done's "cards reviewed" counts them, not ratings). */
  reviewed: number;
  /** What Review's header says on arrival ("12 left"), counted with study-ahead off. */
  left: number;
  /** R-H §5.2: how many of `left` come back within 90 s but aren't due yet (Today's "with a short wait"). Display only. */
  waiting: number;
}

/**
 * Today's Continue (D133): only for a valid record with at least one saved rating and at least one card
 * left, counted with study-ahead off (D63), exactly as Review counts "N left" on arrival. Null otherwise
 * (and Today then discards the record).
 */
export function continueOf(rec: SessionRecord | null, snap: Pick<Snapshot, 'decks' | 'cards' | 'tests' | 'firstReviewAt' | 'recentReviews'>, now: Date): ContinueInfo | null {
  if (!rec || !sessionValid(rec, now)) return null;
  const deck = rec.scope === ALL_DECKS ? null : snap.decks.find((d) => d.id === rec.scope);
  if (deck === undefined) return null;
  const reviews = sessionReviews(snap.recentReviews, rec.scope, rec.startedAt);
  if (reviews.length === 0) return null;
  const scoped: Card[] = activeCards(snap.cards.filter(inScope(rec.scope)));
  const { due } = computeDue({ cards: scoped, tests: snap.tests, firstReviewAt: snap.firstReviewAt, notesToday: notesTodayOf(snap, now), now });
  const rated = new Set(reviews.map((r) => r.cardId));
  const skipped = new Set(rec.skipped);
  const left = leftCount(due, scoped, rated, now, skipped);
  if (left === 0) return null;
  // D136: a card rated Again and then Good is one card reviewed, as on Done.
  return { scope: rec.scope, deckName: deck ? deck.name : null, reviewed: rated.size, left, waiting: returningSoon(scoped, rated, now, skipped).length };
}
