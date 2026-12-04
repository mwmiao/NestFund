import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MIGRATIONS, SCHEMA } from '@/lib/schema';

// Restoring a database copy on a throwaway database: everything comes back, or nothing changes.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-restore-'));
process.env.DATA_DIR = dir;

type Db = typeof import('@/lib/db');
type Repo = typeof import('@/lib/repo');
type Uploads = typeof import('@/lib/uploads');
type Restore = typeof import('@/lib/db-restore');
let db: Db;
let repo: Repo;
let uploads: Uploads;
let restore: Restore;

const receipt = () => path.join(db.UPLOADS_DIR, 'receipt.pdf');
const dump = () =>
  Object.fromEntries(
    restore.RESTORE_TABLES.map((t) => {
      const rows = db.getDb().prepare(`SELECT * FROM ${t} ORDER BY 1`).all() as Record<string, unknown>[];
      return [t, rows.filter((r) => r.key !== 't212_lock')];
    }),
  );

function seed() {
  const d = db.getDb();
  const category = Number(d.prepare("INSERT INTO categories (name, color, kind, sort) VALUES ('Custom', '#123456', 'expense', 99)").run().lastInsertRowid);
  const tx = d.prepare(
    "INSERT INTO transactions (date, amount, type, description, category_id, account, payment_method, recurring, recurrence, parent_id) VALUES (?, ?, 'expense', ?, ?, 'ctt', 'card', ?, ?, ?)",
  );
  tx.run('2026-11-02', 1250, 'Coffee beans', category, 0, null, null);
  // The occurrence gets the lower id, so it is inserted before the series it points to.
  d.prepare("INSERT INTO transactions (id, date, amount, type, description, account, payment_method) VALUES (500, '2026-12-01', 999, 'expense', 'Gym', 'ctt', 'card')").run();
  const parent = Number(tx.run('2026-11-01', 999, 'Gym', null, 1, 'monthly', null).lastInsertRowid);
  d.prepare('UPDATE transactions SET id = 900 WHERE id = ?').run(parent);
  d.prepare('UPDATE transactions SET parent_id = 900 WHERE id = 500').run();
  d.prepare("INSERT INTO snapshots (date, account, value, invested, created_at) VALUES ('2026-11-30', 'ctt', 100000, 100000, '2026-11-30 10:00:00')").run();
  d.prepare("INSERT INTO goals (kind, name, target, color) VALUES ('custom', 'Trip', 50000, '#abcdef')").run();
  d.prepare("INSERT INTO category_rules (match_text, category_id) VALUES ('beans', ?)").run(category);
  db.setSetting('hidden_accounts', ['revolut']);
  db.setSetting('t212_lock', { until: 1 });
  fs.writeFileSync(receipt(), 'receipt');
}

/** What "Delete all data" does: a safety copy, then the receipts moved next to it. */
function reset(): string {
  const safety = repo.resetData();
  uploads.moveUploadsTo(safety.replace(/\.db$/, '-uploads'));
  return path.basename(safety);
}

/** A copy of the current database under `name`, optionally altered. */
function copyAs(name: string, alter?: (copy: Database.Database) => void): string {
  const file = path.join(db.BACKUP_DIR, name);
  fs.mkdirSync(db.BACKUP_DIR, { recursive: true });
  fs.rmSync(file, { force: true });
  db.getDb().prepare('VACUUM INTO ?').run(file);
  if (alter) {
    const copy = new Database(file);
    alter(copy);
    copy.close();
  }
  return name;
}

const tempFiles = () => fs.readdirSync(path.join(dir, 'imports')).filter((n) => n.startsWith('restore-'));

beforeAll(async () => {
  db = await import('@/lib/db');
  repo = await import('@/lib/repo');
  uploads = await import('@/lib/uploads');
  restore = await import('@/lib/db-restore');
});
afterAll(() => {
  (globalThis as { __nestfundDb?: { close(): void } }).__nestfundDb?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  repo.resetData();
  db.getDb().exec("DELETE FROM settings WHERE key IN ('hidden_accounts', 't212_lock')");
  fs.rmSync(db.BACKUP_DIR, { recursive: true, force: true });
  fs.rmSync(receipt(), { force: true });
});

describe('restoreCopy', () => {
  it('brings back every row and the receipts after a reset', () => {
    seed();
    const before = dump();
    const copy = reset();
    expect(dump()).not.toEqual(before);
    expect(fs.existsSync(receipt())).toBe(false);
    expect(repo.listTransactions()).toEqual([]);

    expect(restore.restoreCopy(copy)).toMatchObject({ ok: true });
    expect(dump()).toEqual(before);
    expect(fs.readFileSync(receipt(), 'utf8')).toBe('receipt');
    expect(db.getSetting('t212_lock')).toBeNull();
    // the cached reads see the restored rows
    expect(repo.listTransactions()).toHaveLength(3);
  });

  it('saves the current state first, and restoring that safety copy goes back to it', () => {
    seed();
    const full = dump();
    const copy = reset();
    const empty = dump();
    const first = restore.restoreCopy(copy);
    if (!first.ok) throw new Error(first.error);
    expect(first.safety).toMatch(/^nestfund-before-restore-.+\.db$/);
    expect(fs.existsSync(path.join(db.BACKUP_DIR, first.safety))).toBe(true);

    const second = restore.restoreCopy(first.safety);
    if (!second.ok) throw new Error(second.error);
    expect(dump()).toEqual(empty);
    // the safety copy of the second restore holds the full state again, receipts included
    expect(fs.existsSync(path.join(db.BACKUP_DIR, second.safety.replace(/\.db$/, '-uploads'), 'receipt.pdf'))).toBe(true);
    expect(restore.restoreCopy(second.safety)).toMatchObject({ ok: true });
    expect(dump()).toEqual(full);
  });

  it('covers every table of the schema', () => {
    const fresh = new Database(':memory:');
    fresh.exec(SCHEMA);
    const tables = fresh.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").pluck().all() as string[];
    fresh.close();
    expect([...restore.RESTORE_TABLES].sort()).toEqual(tables.sort());
  });

  it('refuses a file that is not a database', () => {
    seed();
    const before = dump();
    fs.mkdirSync(db.BACKUP_DIR, { recursive: true });
    fs.writeFileSync(path.join(db.BACKUP_DIR, 'nestfund-bad.db'), 'just some text, not a database');
    expect(restore.restoreCopy('nestfund-bad.db')).toEqual({ ok: false, error: 'unreadable' });
    expect(restore.inspectCopy('nestfund-bad.db')).toEqual({ ok: false, error: 'unreadable' });
    expect(dump()).toEqual(before);
  });

  it('refuses a copy from a newer version', () => {
    seed();
    const copy = copyAs('nestfund-newer.db', (c) => c.pragma(`user_version = ${MIGRATIONS.length + 5}`));
    const before = dump();
    expect(restore.restoreCopy(copy)).toEqual({ ok: false, error: 'newer' });
    expect(dump()).toEqual(before);
  });

  it('upgrades a copy of an older shape before restoring it, leaving the copy as it was', () => {
    seed();
    const before = dump();
    const copy = copyAs('nestfund-old.db', (c) => {
      c.exec('DROP TABLE interest_credits');
      c.pragma('user_version = 2');
    });
    reset();
    expect(restore.restoreCopy(copy)).toMatchObject({ ok: true });
    expect(dump().transactions).toEqual(before.transactions);
    expect(dump().interest_credits).toEqual([]);
    const untouched = new Database(path.join(db.BACKUP_DIR, copy), { readonly: true });
    expect(untouched.pragma('user_version', { simple: true })).toBe(2);
    untouched.close();
  });

  it('rolls everything back when the copy breaks a reference', () => {
    seed();
    const copy = copyAs('nestfund-broken.db', (c) => {
      c.pragma('foreign_keys = OFF');
      c.prepare("INSERT INTO transactions (date, amount, type, description, category_id, account, payment_method) VALUES ('2026-11-05', 1, 'expense', 'Orphan', 999, 'ctt', 'card')").run();
    });
    db.getDb().prepare("UPDATE transactions SET description = 'Changed after the copy' WHERE id = 900").run();
    const before = dump();
    expect(restore.restoreCopy(copy)).toEqual({ ok: false, error: 'unreadable' });
    expect(dump()).toEqual(before);
    expect(db.getDb().inTransaction).toBe(false);
    expect((db.getDb().pragma('database_list') as { name: string }[]).map((r) => r.name)).not.toContain('src');
    expect(tempFiles()).toEqual([]);
    // references are enforced again afterwards
    expect(db.getDb().pragma('foreign_keys', { simple: true })).toBe(1);
    expect(db.getDb().pragma('defer_foreign_keys', { simple: true })).toBe(0);
  });

  it('only accepts the name of an existing copy', () => {
    expect(restore.restoreCopy('../x.db')).toEqual({ ok: false, error: 'missing' });
    expect(restore.restoreCopy('nestfund-none.db')).toEqual({ ok: false, error: 'missing' });
  });

  it('leaves no temporary file behind', () => {
    seed();
    const copy = reset();
    expect(restore.restoreCopy(copy)).toMatchObject({ ok: true });
    expect(tempFiles()).toEqual([]);
  });
});

describe('inspectCopy', () => {
  it('compares a copy with the current data without changing anything', () => {
    seed();
    db.setSetting('t212', { env: 'demo' });
    const copy = reset();
    const before = dump();
    const seen = restore.inspectCopy(copy);
    expect(seen).toMatchObject({ ok: true, t212: true, receipts: 1, copy: { transactions: 3, snapshots: 1, goals: 1 }, current: { transactions: 0, snapshots: 0, goals: 0 } });
    expect(dump()).toEqual(before);
    expect(fs.readdirSync(db.BACKUP_DIR).filter((n) => n.includes('before-restore'))).toEqual([]);
    expect(tempFiles()).toEqual([]);
  });

  it('links to the preview only for the name of a database copy', () => {
    expect(restore.restoreHref('nestfund-before-reset-x.db')).toBe('/settings/backup/restore?name=nestfund-before-reset-x.db');
    for (const bad of [undefined, '', '../x.db', 'nestfund-x.json', 'https://example.com/nestfund-x.db']) expect(restore.restoreHref(bad)).toBeNull();
  });
});
