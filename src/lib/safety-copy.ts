// Full copies of the database inside the data volume: how they are named, made and recognised.
// Takes the folder as an argument, so schema.ts can use it before the live connection exists.
import type Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const BACKUP_NAME = /^nestfund-[A-Za-z0-9._-]+\.(db|json)$/;

export type BackupExtension = 'db' | 'json';

/** True for the name (never a path) of a backup file, optionally of one extension. */
export const isBackupName = (name: string, ext?: BackupExtension) => BACKUP_NAME.test(name) && (!ext || name.endsWith(`.${ext}`));

/** The receipts folder that belongs to a database copy. */
export const receiptsFolder = (dbFile: string) => dbFile.replace(/\.db$/, '-uploads');

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

/**
 * Copies the whole database to `dir/nestfund-<label>-<time>.db` and returns the file name. Folder and file are
 * owner-only: a copy holds everything, including the encrypted Trading 212 key.
 */
export function saveSafetyCopy(db: Database.Database, dir: string, label: string): string {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const name = `nestfund-${label}-${stamp()}.db`;
  const file = path.join(dir, name);
  db.prepare('VACUUM INTO ?').run(file);
  fs.chmodSync(file, 0o600);
  return name;
}
