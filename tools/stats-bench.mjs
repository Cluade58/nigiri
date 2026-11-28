// R-D1 (PLAN-19D): the stats reader's budget, measured in a real Chrome. Seeds ?seed=stats20k (400 cards, 20,000
// reviews) on the dev server, then times window.__nigiriBench (src/dev/bench.ts: the raw getAll of the deck's reviews,
// the Stats page's whole derivation readDeckHistory + statsView, and Review's lastRatings) without a throttle and with
// a 4× CPU throttle (CDP Emulation.setCPUThrottlingRate).
// Budget (R-D2 T10, D158 U2, R-D1's revised one): the derivation's median within 10% of the raw getAll's median on
// desktop, and its worst run ≤ 1 s at 4× throttle.
//
// Usage: start the dev server (npx vite --port 5180), then
//   node tools/stats-bench.mjs [base-url] [runs] [settle-ms]
// Default base-url http://localhost:5180/nigiri/, 7 runs, 10 s for the seed's writes to settle before the page is
// opened again; the first run of each set is a warm-up and is dropped.
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:5180/nigiri/';
const runs = Number(process.argv[3] ?? 7);
const settle = Number(process.argv[4] ?? 10_000);

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const fmt = (x) => `${x.toFixed(0)} ms`;

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
  const page = await context.newPage();
  await page.goto(`${base}?seed=stats20k#/deck/big`);
  await page.waitForFunction(() => typeof window.__nigiriBench === 'function' && !location.search.includes('seed'), null, { timeout: 120_000 });
  await page.getByRole('heading', { name: 'Spanish verbs' }).waitFor({ timeout: 60_000 });
  // The data at rest, as a student's would be: let the browser finish writing the seed, then open the app again.
  await page.waitForTimeout(settle);
  await page.reload();
  await page.waitForFunction(() => typeof window.__nigiriBench === 'function', null, { timeout: 60_000 });
  await page.getByRole('heading', { name: 'Spanish verbs' }).waitFor({ timeout: 60_000 });
  const cdp = await context.newCDPSession(page);
  const results = {};
  for (const rate of [1, 4]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const out = await page.evaluate((n) => window.__nigiriBench('big', n), runs + 1);
    const kept = out.slice(1);
    results[rate] = {
      reviews: kept[0].reviews,
      cards: kept[0].cards,
      weeks: kept[0].weeks,
      raw: median(kept.map((r) => r.raw)),
      read: median(kept.map((r) => r.read)),
      aggregate: median(kept.map((r) => r.aggregate)),
      total: median(kept.map((r) => r.total)),
      worst: Math.max(...kept.map((r) => r.total)),
      lastRatings: median(kept.map((r) => r.lastRatings)),
    };
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  for (const [rate, r] of Object.entries(results)) {
    const over = r.total / r.raw - 1;
    const verdict = rate === '1' ? `${over <= 0.1 ? 'within' : 'OVER'} 10% of raw (${(over * 100).toFixed(1)}%)` : `worst ${fmt(r.worst)} vs 1000 ms: ${r.worst <= 1000 ? 'within' : 'OVER'}`;
    console.log(
      `${rate === '1' ? 'desktop      ' : '4x throttle  '} ${r.reviews} reviews, ${r.cards} cards, ${r.weeks} weeks: raw getAll ${fmt(r.raw)}; readDeckHistory ${fmt(r.read)} + statsView ${fmt(r.aggregate)} = ${fmt(r.total)} median (worst ${fmt(r.worst)}); ${verdict}; lastRatings ${fmt(r.lastRatings)}`,
    );
  }
} finally {
  await browser.close();
}
