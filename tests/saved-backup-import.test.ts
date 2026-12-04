import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Opening the import preview for a backup that is already in the data volume.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-saved-import-'));
process.env.DATA_DIR = dir;

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/rate-limit', () => ({ tooMany: async () => false }));

type Actions = typeof import('@/app/backup-actions');
type Backup = typeof import('@/lib/backup');
let actions: Actions;
let backup: Backup;
let saved: { db: string; json: string };

const named = (name: string) => {
  const fd = new FormData();
  fd.set('name', name);
  return fd;
};

beforeAll(async () => {
  actions = await import('@/app/backup-actions');
  backup = await import('@/lib/backup');
  saved = backup.createBackupNow();
});
afterAll(() => {
  (globalThis as { __nestfundDb?: { close(): void } }).__nestfundDb?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('stageSavedBackupAction', () => {
  it('stages a saved JSON backup and redirects to its import preview', async () => {
    const error = await actions.stageSavedBackupAction(named(saved.json)).then(
      () => null,
      (e: Error) => e,
    );
    const match = /^REDIRECT \/settings\/backup\/import\?token=([0-9a-f-]{36})$/.exec(error?.message ?? '');
    expect(match).not.toBeNull();
    expect(backup.readStaged(match![1], ['json'])).toEqual({ kind: 'json', content: fs.readFileSync(path.join(dir, 'backups', saved.json), 'utf8') });
  });

  it('refuses a path outside the backups, a .db copy and a missing file', async () => {
    for (const name of ['../nestfund.db', saved.db, 'nestfund-backup-missing.json']) {
      await expect(actions.stageSavedBackupAction(named(name))).rejects.toThrow('REDIRECT /settings/backup?importError=file');
    }
  });
});
