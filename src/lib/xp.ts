// XP (D73) and levels and the ten sushi ranks (D79). Everything is counted from saved
// reviews and cards, like the streak: nothing new is stored, so Export and Restore carry it all, and
// the number can go down when a card (and its reviews) is deleted. XP never depends on the rating.
// Days are the phone's local calendar days (D58). Pure: no function reads the clock.
import { NBSP } from './copy';
import type { Card, Note, Review } from './db';
import { cardsPerDay, totalsOf } from './progress';
import { localDayKey, startOfLocalDayOffset } from './time';

export const XP_PER_REVIEW = 10;
export const XP_PER_CARD = 15;
export const XP_BONUS = 20;

/** What XP is counted from: each review's own id, card and time, plus the revlog's before-review dueAt. */
export type XpReview = Pick<Review, 'id' | 'cardId' | 'reviewTime' | 'dueAt'>;
/**
 * R-A (D133): the set-aside marks are optional; a card without them was never set aside.
 * R-C1 (D141): `noteId`, so the bonus can tell a card's sibling (the other direction of the same note).
 */
export type XpCard = Pick<Card, 'id' | 'noteId' | 'dueAt' | 'suspendedAt' | 'suspendedSpans'>;
/** R-C1 (D140): writing XP is counted per note. R-B (D137): a note without `origin` was written. */
export type XpNote = Pick<Note, 'id' | 'origin'>;

/** D137: written on Add card, not pasted. Only written notes earn writing XP (R2; D140: per note). */
export function isWritten(note: Pick<Note, 'origin'>): boolean {
  return note.origin !== 'paste';
}

/**
 * D133 (LS-19A): whether a card was set aside at moment `t`. An open suspendedAt runs forever; a closed
 * span counts from its start up to, not including, its end. Pure: no clock.
 */
export function setAsideAt(card: Pick<XpCard, 'suspendedAt' | 'suspendedSpans'>, t: number): boolean {
  if (card.suspendedAt != null && card.suspendedAt.getTime() <= t) return true;
  return (card.suspendedSpans ?? []).some((s) => s.from.getTime() <= t && t < s.to.getTime());
}

export interface XpParts {
  /** R1: 10 × the different cards reviewed on each local day, added over every day. */
  review: number;
  /** R2: 15 × the written notes that exist (D137: pasted ones earn none; D140: a Reverse note earns 15 once). */
  writing: number;
  /** R3: 20 for each local day that earned the bonus. */
  bonus: number;
  total: number;
}

const byTimeThenId = (a: XpReview, b: XpReview) => a.reviewTime.getTime() - b.reviewTime.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The first index whose reviewTime is at or after `t` (the list is sorted). */
function firstAtOrAfter(list: readonly XpReview[], t: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].reviewTime.getTime() < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * R3: the local days that earned the bonus. For a day, F is its earliest review. S is the cards with
 * a review before F whose due time at F is at or before F; that due time is the dueAt of the card's
 * first review at or after F (a revlog holds the card as it was before the review, H5), or the stored
 * card's dueAt if it has none. The day earns it when every card in S has a review from F to the end
 * of that local day. S empty: the day's review earns it. A review whose card is gone can't exist
 * (deleting a card deletes its reviews), and is skipped if it does.
 * R-A (D133): a card set aside at the day's end (the start of the next local day) isn't in that day's
 * S, judged by its spans, so bringing it back later never takes back a past day's bonus.
 * R-C1 (D141): nor is a card whose sibling (another card of its note) has a review that day: only one
 * card of a note comes up each day, so the other was resting, not waiting.
 */
export function bonusDays(cards: readonly XpCard[], reviews: readonly XpReview[]): Set<string> {
  const index = indexReviews(cards, reviews);
  const firstOfDay = new Map<string, number>();
  for (const list of index.perCard.values()) {
    for (const r of list) {
      const key = localDayKey(r.reviewTime);
      const t = r.reviewTime.getTime();
      const f = firstOfDay.get(key);
      if (f === undefined || t < f) firstOfDay.set(key, t);
    }
  }
  const earned = new Set<string>();
  for (const [key, f] of firstOfDay) {
    const end = startOfLocalDayOffset(new Date(f), 1).getTime();
    const ok = waiting(index, f, end).every(({ next }) => next !== null && next.reviewTime.getTime() < end);
    if (ok) earned.add(key);
  }
  return earned;
}

interface ReviewIndex {
  stored: Map<string, number>;
  /** Each existing card, for its set-aside marks. */
  byId: Map<string, XpCard>;
  /** Each existing card's reviews, by time, ties by review id. */
  perCard: Map<string, XpReview[]>;
  /** Each note's cards (D141's siblings). */
  byNote: Map<string, string[]>;
}

function indexReviews(cards: readonly XpCard[], reviews: readonly XpReview[]): ReviewIndex {
  const stored = new Map(cards.map((c) => [c.id, c.dueAt.getTime()]));
  const byId = new Map(cards.map((c) => [c.id, c]));
  const byNote = new Map<string, string[]>();
  for (const c of cards) {
    const list = byNote.get(c.noteId);
    if (list) list.push(c.id);
    else byNote.set(c.noteId, [c.id]);
  }
  const perCard = new Map<string, XpReview[]>();
  for (const r of reviews) {
    if (!stored.has(r.cardId)) continue;
    let list = perCard.get(r.cardId);
    if (!list) perCard.set(r.cardId, (list = []));
    list.push(r);
  }
  for (const list of perCard.values()) list.sort(byTimeThenId);
  return { stored, byId, perCard, byNote };
}

/** D141: another card of this card's note has a review from `f` to `dayEnd` (that day, from its first review). */
function siblingReviewed(index: ReviewIndex, cardId: string, f: number, dayEnd: number): boolean {
  const card = index.byId.get(cardId);
  if (!card) return false;
  for (const other of index.byNote.get(card.noteId) ?? []) {
    if (other === cardId) continue;
    const list = index.perCard.get(other);
    if (!list) continue;
    const i = firstAtOrAfter(list, f);
    if (i < list.length && list[i].reviewTime.getTime() < dayEnd) return true;
  }
  return false;
}

/**
 * S at moment `f`, each card with its first review at or after `f` (null if none). A card set aside at
 * `dayEnd` (D133) is left out.
 */
function waiting(index: ReviewIndex, f: number, dayEnd: number): { cardId: string; next: XpReview | null }[] {
  const out: { cardId: string; next: XpReview | null }[] = [];
  for (const [cardId, list] of index.perCard) {
    const i = firstAtOrAfter(list, f);
    if (i === 0) continue; // no review before F: not in S
    const next = i < list.length ? list[i] : null;
    const dueAtF = next ? next.dueAt.getTime() : index.stored.get(cardId)!;
    if (dueAtF > f) continue; // came due after F: not required
    if (setAsideAt(index.byId.get(cardId)!, dayEnd)) continue; // set aside when the day ended: not required
    if (siblingReviewed(index, cardId, f, dayEnd)) continue; // its sibling came up that day: it was resting
    out.push({ cardId, next });
  }
  return out;
}

/** S for a day whose first review is at `f`: the ids of the studied cards that were waiting then. */
export function waitingAt(cards: readonly XpCard[], reviews: readonly XpReview[], f: Date): string[] {
  return waiting(indexReviews(cards, reviews), f.getTime(), startOfLocalDayOffset(f, 1).getTime()).map((w) => w.cardId);
}

/** D73's XP. The total is the sum of the three parts. R-C1 (D140): writing XP counts `notes`. */
export function xpOf(cards: readonly XpCard[], reviews: readonly XpReview[], notes: readonly XpNote[]): XpParts {
  const kept = new Set(cards.map((c) => c.id));
  const live = reviews.filter((r) => kept.has(r.cardId));
  const review = XP_PER_REVIEW * totalsOf(cardsPerDay(live), cards).cardsReviewed;
  const writing = XP_PER_CARD * notes.filter(isWritten).length;
  const bonus = XP_BONUS * bonusDays(cards, live).size;
  return { review, writing, bonus, total: review + writing + bonus };
}

/** One local day's review XP and bonus (writing XP belongs to no day). */
export function xpOfDay(cards: readonly XpCard[], reviews: readonly XpReview[], dayKey: string): { review: number; bonus: number } {
  const kept = new Set(cards.map((c) => c.id));
  const live = reviews.filter((r) => kept.has(r.cardId));
  const n = cardsPerDay(live).get(dayKey) ?? 0;
  return { review: XP_PER_REVIEW * n, bonus: bonusDays(cards, live).has(dayKey) ? XP_BONUS : 0 };
}

// ---------- Levels and ranks ----------

/** D79: ten sushi ranks, Rice Grain to Omakase (mockups/rank-badges-plan.md). */
export const RANKS = ['Rice Grain', 'Cucumber Roll', 'Tamago', 'Sweet Shrimp', 'Salmon', 'Yellowtail', 'Ikura', 'Chutoro', 'Otoro', 'Omakase'] as const;
export type Rank = (typeof RANKS)[number];

/** The level each rank starts at, in RANKS order (D79). Omakase is 38 and up. */
export const RANK_STARTS: readonly number[] = [1, 3, 6, 9, 12, 16, 20, 25, 31, 38];

/** The rank-up line under each rank's name (the plan's table). */
export const RANK_FLAVOUR: Record<Rank, string> = {
  'Rice Grain': 'Every chef starts with one grain.',
  'Cucumber Roll': 'Small, crisp, and rolled tight.',
  Tamago: "You've earned your first nori belt.",
  'Sweet Shrimp': "Tail up. You're getting the hang of it.",
  Salmon: 'The one everybody orders.',
  Yellowtail: 'Smooth, cool, a little fancy.',
  Ikura: 'Every card a little jewel.',
  Chutoro: 'Marbled. Halfway to legend.',
  Otoro: 'Melts in your mouth. Rare air.',
  Omakase: 'The chef trusts you with anything.',
};

/** XP level L needs to reach level L + 1 (D79): 100 + 40 × (L − 1). */
export function needFor(level: number): number {
  return 100 + 40 * (Math.max(1, level) - 1);
}

/** Total XP at which level L starts (level 1 starts at 0): 100(L−1) + 20(L−1)(L−2). */
export function xpToReach(level: number): number {
  const n = Math.max(1, Math.floor(level)) - 1;
  return 100 * n + 20 * n * (n - 1);
}

/** Where `rank` sits in RANKS (0 for Rice Grain), for comparing two ranks. */
export const rankIndex = (rank: Rank): number => RANKS.indexOf(rank);

/** The level a rank starts at: Salmon is 12. */
export const rankStart = (rank: Rank): number => RANK_STARTS[rankIndex(rank)];

/** The last rank whose start level is at or below `level` (D79): Rice Grain 1–2, … Omakase 38 and up. */
export function rankOf(level: number): Rank {
  const l = Math.max(1, level);
  let i = 0;
  while (i + 1 < RANK_STARTS.length && RANK_STARTS[i + 1] <= l) i += 1;
  return RANKS[i];
}

export interface LevelInfo {
  level: number;
  rank: Rank;
  xp: number;
  /** XP earned inside this level. */
  into: number;
  /** XP this level needs in all. */
  need: number;
  /** XP still to go to the next level. */
  toNext: number;
  /** The rank the next level starts, when it starts a new one. */
  nextRank: Rank | null;
}

export function levelOf(xp: number): LevelInfo {
  const total = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  let level = 1;
  let start = 0;
  while (start + needFor(level) <= total) {
    start += needFor(level);
    level += 1;
  }
  const need = needFor(level);
  const rank = rankOf(level);
  const next = rankOf(level + 1);
  return { level, rank, xp: total, into: total - start, need, toNext: start + need - total, nextRank: next !== rank ? next : null };
}

/** "140 XP to level 4", or "140 XP to Cucumber Roll" when the next level starts a rank. */
export function nextLine(info: LevelInfo): string {
  const n = info.toNext.toLocaleString();
  return info.nextRank ? `${n}${NBSP}XP to ${info.nextRank}` : `${n}${NBSP}XP to level ${info.level + 1}`;
}

/** "Level 5, 1,240 XP". */
export function levelLine(info: LevelInfo): string {
  return `Level ${info.level}, ${info.xp.toLocaleString()}${NBSP}XP`;
}

// The deck bar's stages moved to src/lib/stages.ts in R-D1 (D148, D150): D74's 14-day Solid is retired.
