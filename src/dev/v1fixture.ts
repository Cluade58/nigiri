// A real version 1 database, for checking the version 2 upgrade (R-C1 §8 RC1-1). Dev and tests only: the
// build never imports this (startup.ts loads it only under import.meta.env.DEV, for ?seed=v1).
// buildV1Fixture makes version 1's records with the real pinned scheduler: 3 decks, 30 cards (some pasted,
// set aside or flagged, one front "  x " with its spaces), 120 reviews, a test and a daily goal. writeRawV1
// writes them with plain IndexedDB at version 10 (Dexie's version 1), with exactly the stores and indexes
// version 1 declared, so the app's next open runs the real upgrade.
// writeRawV1 is self-contained (no imports, no outside names), so Playwright can hand it to a page.
import { Rating } from 'ts-fsrs';
import type { CardV1, Deck, Review, Settings, Test } from '../lib/db';
import { DEFAULT_SETTINGS, V1_STORES } from '../lib/db';
import { newCardFields, reviewCard, type Grade, type Scheduler } from '../lib/scheduler';
import { addDaysToKey, localDayKey } from '../lib/time';

export interface V1Records {
  decks: Deck[];
  cards: CardV1[];
  reviews: Review[];
  tests: Test[];
  settings: Settings[];
}

const D = 86_400_000;
const GRADES: Grade[] = [Rating.Good, Rating.Good, Rating.Hard, Rating.Good, Rating.Again, Rating.Easy];

/** The fixture at `now` (ms). Deterministic for a given `now`: fixed ids, fixed times. */
export function buildV1Fixture(s: Scheduler, now: number): V1Records {
  const decks: Deck[] = [
    { id: 'v1-bio', name: 'Biology', colour: 'green', createdAt: new Date(now - 60 * D) },
    { id: 'v1-hist', name: 'US History', colour: 'purple', createdAt: new Date(now - 50 * D) },
    { id: 'v1-chem', name: 'Chemistry', colour: 'yellow', createdAt: new Date(now - 45 * D) },
  ];
  const cards: CardV1[] = [];
  const reviews: Review[] = [];
  let r = 0;
  for (let i = 0; i < 30; i++) {
    const deck = i < 12 ? decks[0] : i < 24 ? decks[1] : decks[2];
    const id = `v1-c${String(i + 1).padStart(2, '0')}`;
    const createdAt = new Date(now - 44 * D + i * 60_000);
    const front = i === 0 ? '  x ' : i === 1 ? 'What does **ATP synthase** do?' : `Term ${i + 1}`;
    const back = i === 1 ? '- Makes ATP\n- As H+ flows back' : `Meaning ${i + 1}`;
    let card: CardV1 = { ...newCardFields(s, id, createdAt), id, deckId: deck.id, front, back, createdAt };
    // Cards 1–20 have 6 reviews each (120 in all); 21–30 stay new.
    if (i < 20) {
      // The last review's day varies, so some cards are due now and some later.
      const days = [40, 33, 26, 18, 10, 1 + (i % 9)];
      for (const [k, ago] of days.entries()) {
        const grade = GRADES[(i + k) % GRADES.length];
        const res = reviewCard(s, card, grade, new Date(now - ago * D - (i % 5) * 3_600_000));
        reviews.push({ ...res.revlog, id: `v1-r${String(++r).padStart(3, '0')}`, cardId: id, deckId: deck.id });
        card = { ...card, ...res.card };
      }
    }
    // Marks and origin, as R-A and R-B wrote them; some cards from before the marks have none at all.
    if (i >= 14 && i < 20) card = { ...card, origin: 'paste' };
    if (i >= 26) card = { ...card, origin: 'paste' };
    if (i === 3) card = { ...card, suspendedAt: new Date(now - 2 * D), flaggedAt: null, suspendedSpans: [{ from: new Date(now - 9 * D), to: new Date(now - 7 * D) }] };
    if (i === 22) card = { ...card, suspendedAt: new Date(now - 1 * D), flaggedAt: null, suspendedSpans: [] };
    if (i === 5 || i === 25) card = { ...card, suspendedAt: null, flaggedAt: new Date(now - 3 * D), suspendedSpans: [] };
    cards.push(card);
  }
  const tests: Test[] = [{ deckId: 'v1-bio', date: addDaysToKey(localDayKey(new Date(now)), 5) }];
  const settings: Settings[] = [{ ...DEFAULT_SETTINGS, minutesPerDay: 25, dailyGoalXp: 100, subjects: ['Biology'] }];
  return { decks, cards, reviews, tests, settings };
}

/** The records as JSON-safe values: every Date becomes {"$d": ISO text}, which writeRawV1 turns back into a Date. */
export function toWire(records: V1Records): unknown {
  return JSON.parse(JSON.stringify(records, function (this: Record<string, unknown>, key: string, value: unknown) {
    const raw = this[key];
    return raw instanceof Date ? { $d: raw.toISOString() } : value;
  }));
}

/** Version 1's stores, for writeRawV1 (it can't import them itself). */
export const V1_STORE_SPECS = V1_STORES;

/**
 * Deletes the database `name` and writes `wire` (from toWire) into a fresh version 10 database with version
 * 1's stores and indexes, inside its upgrade transaction, then closes it. Self-contained for page.evaluate.
 */
export function writeRawV1(arg: { name: string; wire: unknown; stores: Record<string, string> }): Promise<void> {
  const revive = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(revive);
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (typeof o.$d === 'string' && Object.keys(o).length === 1) return new Date(o.$d);
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(o)) out[k] = revive(o[k]);
      return out;
    }
    return v;
  };
  const data = revive(arg.wire) as Record<string, Record<string, unknown>[]>;
  return new Promise<void>((resolve, reject) => {
    const del = indexedDB.deleteDatabase(arg.name);
    del.onerror = () => reject(del.error);
    del.onsuccess = () => {
      const req = indexedDB.open(arg.name, 10);
      req.onerror = () => reject(req.error);
      req.onupgradeneeded = () => {
        const db = req.result;
        const tx = req.transaction!;
        for (const [store, spec] of Object.entries(arg.stores)) {
          const [key, ...indexes] = spec.split(',').map((x) => x.trim());
          const os = db.createObjectStore(store, { keyPath: key });
          for (const index of indexes) os.createIndex(index, index);
          for (const rec of data[store] ?? []) os.add(rec);
        }
        tx.onerror = () => reject(tx.error);
      };
      req.onsuccess = () => {
        req.result.close();
        resolve();
      };
    };
  });
}
