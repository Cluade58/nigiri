// Export backup, shared by Settings and the delete-deck dialog (v3 A3, D124). Builds the file, hands
// it to the browser's download, and only after that call returns records when this browser last
// exported. The record is per device, like the theme (D39d): never in the file, untouched by Restore.
// The words only claim the export happened, never that the file is safe (v3 p16).
import { format } from 'date-fns';
import { backupFileName, checkBackup, exportBackupText } from './backup';
import type { NigiriDb } from './db';
import { repairNotes } from './repair';
import { calendarDaysBetween } from './time';

export const LAST_EXPORT_KEY = 'nigiri:last-export';

/** Export's failure line, the same in Settings and the delete dialog. */
export const EXPORT_FAILED = 'Not exported. Tap Export backup again.';

/**
 * R-C1 pass 2 (D143(1)): the line when the file Export made wouldn't pass Restore's own check, even after
 * the self-repair. The likely cause is a window still on an older build writing as you go.
 */
export const EXPORT_NEEDS_FIX = 'Not exported. Nigiri needs to repair some cards first: close any other Nigiri windows, reload this one, then tap Export backup again.';

/** The file failed checkBackup: nothing was downloaded and nothing recorded. `detail` is the check's own. */
export class ExportCheckError extends Error {
  constructor(readonly detail: string) {
    super(`The backup wouldn't restore: ${detail}`);
  }
}

/** The line for an export that threw: EXPORT_NEEDS_FIX for a file that failed its check, else EXPORT_FAILED. */
export function exportFailedLine(err: unknown): string {
  return err instanceof ExportCheckError ? EXPORT_NEEDS_FIX : EXPORT_FAILED;
}

/** Hands the file to the browser's download (the anchor download works offline, with no server). */
export function downloadFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  // Some browsers read the blob after click() returns, so it's freed a little later.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Builds the backup, downloads it, then records the time. Returns the file name. Throws if the read
 * or the download throws, and then nothing is recorded.
 * R-C1 pass 2 (D143(1)): the self-repair runs first, and the file is put through Restore's own check
 * before it's handed over: a file Restore would refuse is never downloaded (ExportCheckError).
 * R-C2 §0.3 (CR-19H opt 2): a repair that throws doesn't stop the export: its transaction wrote nothing, and
 * checkBackup on the file decides (a clean database still exports; a broken one says EXPORT_NEEDS_FIX).
 */
export async function exportToFile(db: NigiriDb, now: Date = new Date(), download: (name: string, text: string) => void = downloadFile): Promise<string> {
  try {
    await repairNotes(db);
  } catch {
    // Nothing was written (one rw transaction); the check below decides.
  }
  const text = await exportBackupText(db, now);
  const checked = checkBackup(text);
  if (!checked.ok) throw new ExportCheckError(checked.detail);
  const name = backupFileName(now);
  download(name, text);
  writeLastExport(now);
  return name;
}

/** When this browser last exported, or null (never, or storage that can't be read). */
export function readLastExport(): Date | null {
  try {
    const raw = globalThis.localStorage?.getItem(LAST_EXPORT_KEY);
    if (!raw) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

function writeLastExport(at: Date): void {
  try {
    globalThis.localStorage?.setItem(LAST_EXPORT_KEY, at.toISOString());
  } catch {
    // Storage blocked (a private window): the export still happened; only the record is lost.
  }
}

/**
 * Settings' status line: "Last exported today at 4:05 PM.", "…yesterday at 9:12 AM.", "…Nov 20.", or
 * "Not exported from this browser yet." Local calendar days (D58); the time in the phone's own format.
 */
export function lastExportLine(at: Date | null, now: Date): string {
  if (!at) return 'Not exported from this browser yet.';
  const days = calendarDaysBetween(at, now);
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(at);
  if (days === 0) return `Last exported today at ${time}.`;
  if (days === 1) return `Last exported yesterday at ${time}.`;
  return `Last exported ${format(at, at.getFullYear() === now.getFullYear() ? 'MMM d' : 'MMM d, yyyy')}.`;
}
