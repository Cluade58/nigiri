// Dev only (R-D1, PLAN-19D's budget; R-D2 T10, D158 U2): window.__nigiriBench(deckId, runs) times, on the open database,
// the raw getAll of the deck's reviews (the floor) and the Stats page's whole derivation: readDeckHistory (one read
// transaction) and statsView (deckStats with the id lists, then the 90-day weeks), plus Review's lastRatings over
// the same deck. Never in the build: startup.ts imports this only under import.meta.env.DEV. tools/stats-bench.mjs
// drives it with ?seed=stats20k, with and without a 4× CPU throttle. Read-only.
import type { NigiriDb } from '../lib/db';
import type { Scheduler } from '../lib/scheduler';
import { lastRatings } from '../lib/stages';
import { readDeckHistory, statsView } from '../lib/stats';

export interface BenchRun {
  /** The raw getAll: db.reviews.where('deckId').equals(deckId).toArray(), nothing else. */
  raw: number;
  read: number;
  /** statsView: deckStats (counts, id lists, days, ranges) and the weeks. */
  aggregate: number;
  /** read + aggregate: the page's whole derivation, the budget's number (within 10% of raw desktop, ≤1 s at 4×). */
  total: number;
  lastRatings: number;
  cards: number;
  reviews: number;
  answers90: number;
  missed: number;
  weeks: number;
}

export function installBench(db: NigiriDb, scheduler: Scheduler): void {
  (window as unknown as { __nigiriBench?: (deckId: string, runs?: number) => Promise<BenchRun[]> }).__nigiriBench = async (deckId, runs = 5) => {
    const out: BenchRun[] = [];
    for (let i = 0; i < runs; i++) {
      // Alternate which goes first, so neither always reads a warmer store.
      let raw = 0;
      const timeRaw = async () => {
        const r0 = performance.now();
        await db.reviews.where('deckId').equals(deckId).toArray();
        raw = performance.now() - r0;
      };
      if (i % 2 === 0) await timeRaw();
      const t0 = performance.now();
      const history = await readDeckHistory(db, deckId);
      const t1 = performance.now();
      const view = statsView(history, new Date());
      const t2 = performance.now();
      if (i % 2 === 1) await timeRaw();
      const t3 = performance.now();
      await lastRatings(db, scheduler, { deckId });
      const t4 = performance.now();
      out.push({
        raw,
        read: t1 - t0,
        aggregate: t2 - t1,
        total: t2 - t0,
        lastRatings: t4 - t3,
        cards: history.cards.length,
        reviews: history.reviews.length,
        answers90: view.stats.ranges[90].answers,
        missed: view.stats.missed,
        weeks: view.weeks.length,
      });
    }
    return out;
  };
}
