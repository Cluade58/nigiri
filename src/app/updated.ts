// R-C1 (D140 §1, §6): a tab left on an older version. When a newer Nigiri opens the database in another
// window, IndexedDB asks this tab to let go (versionchange): Dexie closes it, and this tab must stop, since
// its code no longer matches the saved data. The app then shows the reload screen ("Nigiri was updated"),
// never D25's storage screen. It never reloads by itself (D53). Opening a database a newer version already
// upgraded lands on the same screen (startup.ts).
import { useSyncExternalStore } from 'react';

let updated = false;
const listeners = new Set<() => void>();

/** A newer version took over the database: from now on the app shows the reload screen. */
export function markUpdated(): void {
  if (updated) return;
  updated = true;
  for (const l of listeners) l();
}

export function isUpdated(): boolean {
  return updated;
}

/** True once a newer version took over the database. */
export function useUpdated(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => updated,
    () => false,
  );
}
