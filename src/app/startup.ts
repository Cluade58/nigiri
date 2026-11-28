// Opening storage and creating the one scheduler, once per launch (spec §7: await it before the first review).
// R-C1 (D140): opening runs the version 2 upgrade on a version 1 database (db.ts). A database a newer version
// of Nigiri already upgraded, or a newer version taking it over later (versionchange), shows the reload
// screen (updated.ts), never D25's storage screen. Then the self-repair (repair.ts) runs once.
import { DB_VERSION, createDb, type NigiriDb } from '../lib/db';
import { repairNotes } from '../lib/repair';
import { createScheduler } from '../lib/scheduler';
import type { AppServices } from './context';
import { markUpdated } from './updated';

/**
 * Which part failed decides the screen (D61(2)): storage that won't open gets D25's screen; a
 * scheduler that won't load gets the crash screen, because the cards themselves are fine; a database from a
 * newer version ('newer') gets the reload screen.
 */
export class StartupError extends Error {
  constructor(
    readonly part: 'storage' | 'scheduler' | 'newer',
    readonly cause: unknown,
  ) {
    super(`Nigiri couldn't start: ${part}`);
  }
}

let starting: Promise<AppServices> | null = null;

/**
 * Storage that never answers counts as storage that won't open (CR-1 hypothesis): after 10 seconds
 * D25's screen shows, and Try again starts over. A blocked or stuck IndexedDB can leave `open()`
 * pending for good, which would leave the page blank with no way out.
 */
export const OPEN_TIMEOUT_MS = 10_000;

export class OpenTimeoutError extends Error {
  constructor() {
    super('Storage did not open in time.');
  }
}

/** Resolves or rejects with `p`, or rejects with OpenTimeoutError after `ms`, whichever comes first. */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new OpenTimeoutError()), ms);
    p.then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(id);
        reject(e);
      },
    );
  });
}

/** Dev-only fixtures (?fail=...): the branch is dropped from the build with the rest of import.meta.env.DEV. */
function devFail(): string | null {
  return import.meta.env.DEV ? new URLSearchParams(location.search).get('fail') : null;
}

/** Dev only (?fail=writes): every save fails, for screenshots of the "Not saved" lines. Reads still work. */
function failWrites(db: NigiriDb): void {
  const original = db.transaction.bind(db) as (...args: unknown[]) => Promise<unknown>;
  (db as unknown as { transaction: (...args: unknown[]) => Promise<unknown> }).transaction = (...args: unknown[]) =>
    typeof args[0] === 'string' && args[0].startsWith('rw') ? Promise.reject(new Error('dev: writes made to fail')) : original(...args);
}

/** Dev only (?fail=slow-writes): every save waits 1.5 s first, to check what typing during a save does (QA-1 F2). */
function slowWrites(db: NigiriDb): void {
  const original = db.transaction.bind(db) as (...args: unknown[]) => Promise<unknown>;
  (db as unknown as { transaction: (...args: unknown[]) => Promise<unknown> }).transaction = (...args: unknown[]) =>
    typeof args[0] === 'string' && args[0].startsWith('rw')
      ? new Promise((r) => setTimeout(r, 1500)).then(() => original(...args))
      : original(...args);
}

/**
 * IndexedDB's version for a database this build can't read: the next schema (R-C3, D152: this build is Dexie
 * version 3, 30, so 40). Dexie opens a newer database anyway (it retries a VersionError without a version), so this
 * is checked after the open. Dexie's own schema patching only adds 1 to the version (31, 32), which stays below this.
 * A build from before R-C3 has the same check at 30, so it shows its reload screen on this build's database.
 */
const NEWER_NATIVE_VERSION = (DB_VERSION + 1) * 10;

/** A VersionError, from IndexedDB directly or wrapped by Dexie. */
function isVersionError(e: unknown): boolean {
  const err = e as { name?: string; inner?: { name?: string } } | null;
  return err?.name === 'VersionError' || err?.inner?.name === 'VersionError';
}

async function start(): Promise<AppServices> {
  const fail = devFail();
  if (fail === 'storage') throw new StartupError('storage', new Error('dev: storage made to fail'));
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('seed') === 'v1') {
    // Dev only (?seed=v1): a real version 1 database, written with plain IndexedDB before the open below,
    // so the open runs the real upgrade (src/dev/v1fixture.ts).
    const { seedV1 } = await import('../dev/seed');
    await seedV1();
  }
  const db = createDb();
  try {
    // Dev only (?fail=open-hang): an open that never settles, to check the timeout.
    const opening = import.meta.env.DEV && fail === 'open-hang' ? new Promise<never>(() => {}) : db.open();
    await withTimeout(opening, OPEN_TIMEOUT_MS);
  } catch (e) {
    db.close();
    throw new StartupError(isVersionError(e) ? 'newer' : 'storage', e);
  }
  const native = db.backendDB()?.version ?? 0;
  if (native >= NEWER_NATIVE_VERSION) {
    db.close();
    throw new StartupError('newer', new Error(`database version ${native}`));
  }
  // A newer version opening the database in another window: Dexie closes this connection (its own handler);
  // this one keeps it closed (no reopening at the newer version with this version's code) and this tab shows
  // the reload screen. Only a newer schema (40 and up, D143(7), D152): Dexie's own patching (31, 32) and a delete
  // (null) aren't one.
  db.on('versionchange', (ev) => {
    if (ev.newVersion === null || ev.newVersion < NEWER_NATIVE_VERSION) return;
    db.close({ disableAutoOpen: true });
    markUpdated();
  });
  // R-C1 pass 2 (D143(1)): put right what a window still on an older build wrote since (repair.ts), before
  // the first snapshot. Clean data writes nothing. A failed repair doesn't stop the app: loadSnapshot and
  // Export run it again.
  try {
    await repairNotes(db);
  } catch {
    // the cards still open; the next snapshot or Export tries again
  }
  let scheduler;
  try {
    if (fail === 'scheduler') throw new Error('dev: scheduler made to fail');
    scheduler = await createScheduler();
  } catch (e) {
    db.close();
    throw new StartupError('scheduler', e);
  }
  if (import.meta.env.DEV) {
    // Dev-only fixtures for screenshots (?seed=...). This branch and its module are left out of the build.
    const { goalFromUrl, seedFromUrl, themeFromUrl } = await import('../dev/seed');
    themeFromUrl();
    await seedFromUrl(db, scheduler);
    await goalFromUrl(db);
    // R-D1: window.__nigiriBench for the stats reader's budget (src/dev/bench.ts).
    (await import('../dev/bench')).installBench(db, scheduler);
    if (fail === 'writes') failWrites(db);
    if (fail === 'slow-writes') slowWrites(db);
  }
  return { db, scheduler };
}

/** Starts once; after a failure, the next call (Try again) starts over. */
export function startServices(): Promise<AppServices> {
  starting ??= start().catch((e: unknown) => {
    starting = null;
    throw e;
  });
  return starting;
}
