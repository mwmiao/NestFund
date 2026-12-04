import 'server-only';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { backupDbPath } from './backup';
import { BACKUP_DIR, DATA_DIR, UPLOADS_DIR, getDb } from './db';
import { MIGRATIONS, SCHEMA, migrate } from './schema';
import { snapshotUploadsTo } from './uploads';

/**
 * Brings a database copy from the data volume back. The live database file is never closed or overwritten: the copy is
 * upgraded in a temporary file, attached to the live connection, and its rows replace the current ones in one transaction.
 */

/** Every table of SCHEMA, parents before the tables that reference them. */
export const RESTORE_TABLES = [
  'settings',
  'categories',
  'budget_items',
  'month_budgets',
  'transactions',
  'goals',
  'snapshots',
  'category_rules',
  'interest_credits',
  'month_income',
  't212_history',
] as const;

export const RESTORE_ERRORS = ['missing', 'unreadable', 'newer'] as const;
export type RestoreError = (typeof RESTORE_ERRORS)[number];

/** The tables whose row counts the preview compares. */
export const PREVIEW_TABLES = ['transactions', 'snapshots', 'categories', 'goals', 'budget_items'] as const;
export type PreviewCounts = Record<(typeof PREVIEW_TABLES)[number], number>;

const TEMP_DIR = path.join(DATA_DIR, 'imports');
const receiptsFolder = (dbFile: string) => dbFile.replace(/\.db$/, '-uploads');

/** Address of the preview that restores this copy, or null when the value is not the name of a database copy. */
export function restoreHref(name: string | undefined): string | null {
  return name && /^nestfund-[A-Za-z0-9._-]+\.db$/.test(name) ? `/settings/backup/restore?name=${encodeURIComponent(name)}` : null;
}

function discard(tmp: string) {
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${tmp}${suffix}`, { force: true });
}

type Prepared = { ok: true; tmp: string; original: string } | { ok: false; error: RestoreError };

/** A temporary copy of the backup, checked and upgraded to the current schema. The backup itself is only read. */
function prepareCopy(name: string): Prepared {
  const original = backupDbPath(name);
  if (!original) return { ok: false, error: 'missing' };
  const tmp = path.join(TEMP_DIR, `restore-${crypto.randomUUID()}.db`);
  let copy: Database.Database | undefined;
  let error: RestoreError | null = null;
  try {
    fs.mkdirSync(TEMP_DIR, { recursive: true, mode: 0o700 });
    fs.copyFileSync(original, tmp);
    copy = new Database(tmp);
    const required = copy.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('settings', 'categories', 'transactions')");
    if (copy.pragma('quick_check', { simple: true }) !== 'ok' || (required.get() as { n: number }).n !== 3) error = 'unreadable';
    else if ((copy.pragma('user_version', { simple: true }) as number) > MIGRATIONS.length + 1) error = 'newer';
    else {
      copy.exec(SCHEMA);
      migrate(copy);
    }
  } catch {
    error = 'unreadable';
  } finally {
    copy?.close();
  }
  if (error) {
    discard(tmp);
    return { ok: false, error };
  }
  return { ok: true, tmp, original };
}

const countRows = (db: Database.Database) =>
  Object.fromEntries(PREVIEW_TABLES.map((t) => [t, (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n])) as PreviewCounts;

export type Inspection = { ok: true; copy: PreviewCounts; current: PreviewCounts; t212: boolean; receipts: number } | { ok: false; error: RestoreError };

/** What a copy holds compared with the current data. Changes nothing. */
export function inspectCopy(name: string): Inspection {
  const prepared = prepareCopy(name);
  if (!prepared.ok) return prepared;
  let copy: Database.Database | undefined;
  try {
    copy = new Database(prepared.tmp, { readonly: true });
    const folder = receiptsFolder(prepared.original);
    return {
      ok: true,
      copy: countRows(copy),
      current: countRows(getDb()),
      t212: !!copy.prepare("SELECT 1 FROM settings WHERE key = 't212'").get(),
      receipts: fs.existsSync(folder) ? fs.readdirSync(folder, { withFileTypes: true }).filter((d) => d.isFile()).length : 0,
    };
  } finally {
    copy?.close();
    discard(prepared.tmp);
  }
}

/** Deletes every row of every table and inserts the rows of the attached database `src`, all or nothing. */
function replaceRows(db: Database.Database) {
  const columns = db.prepare('SELECT name FROM pragma_table_info(?, ?)').pluck();
  db.transaction(() => {
    // Rows are inserted table by table, so references (a recurring occurrence before its series) are checked at commit.
    db.pragma('defer_foreign_keys = ON');
    for (const table of [...RESTORE_TABLES].reverse()) db.prepare(`DELETE FROM main.${table}`).run();
    for (const table of RESTORE_TABLES) {
      const inCopy = new Set(columns.all(table, 'src') as string[]);
      const shared = (columns.all(table, 'main') as string[]).filter((c) => inCopy.has(c)).map((c) => `"${c}"`).join(', ');
      // A sync lock belongs to the moment the copy was taken, never to the restored state.
      const filter = table === 'settings' ? " WHERE key != 't212_lock'" : '';
      db.prepare(`INSERT INTO main.${table} (${shared}) SELECT ${shared} FROM src.${table}${filter}`).run();
    }
  })();
}

export type RestoreResult = { ok: true; safety: string } | { ok: false; error: RestoreError };

/** Replaces the current data with a copy, after saving the current state as another copy (`safety`). */
export function restoreCopy(name: string): RestoreResult {
  const prepared = prepareCopy(name);
  if (!prepared.ok) return prepared;
  const db = getDb();
  let attached = false;
  try {
    // The current state is saved before anything is touched; if this fails, nothing is restored.
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const safety = `nestfund-before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
    const safetyPath = path.join(BACKUP_DIR, safety);
    db.prepare('VACUUM INTO ?').run(safetyPath);
    fs.chmodSync(safetyPath, 0o600);
    snapshotUploadsTo(receiptsFolder(safetyPath));
    // Receipts saved with the copy come back next to the current ones; none is deleted or replaced.
    const receipts = receiptsFolder(prepared.original);
    if (fs.existsSync(receipts)) snapshotUploadsTo(UPLOADS_DIR, receipts);
    try {
      db.prepare('ATTACH DATABASE ? AS src').run(prepared.tmp);
      attached = true;
      replaceRows(db);
    } catch {
      return { ok: false, error: 'unreadable' };
    }
    return { ok: true, safety };
  } finally {
    if (attached) db.prepare('DETACH DATABASE src').run();
    discard(prepared.tmp);
  }
}
