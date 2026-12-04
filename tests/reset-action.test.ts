import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// The real reset action on a throwaway database: every refusal says why and deletes nothing.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-reset-'));
process.env.DATA_DIR = dir;

const { tooMany } = vi.hoisted(() => ({ tooMany: vi.fn<() => Promise<boolean>>() }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/rate-limit', () => ({ tooMany }));

type Actions = typeof import('@/app/actions');
type Db = typeof import('@/lib/db');
let actions: Actions;
let db: Db;

const rows = () => (db.getDb().prepare('SELECT COUNT(*) AS n FROM transactions').get() as { n: number }).n;
const confirmed = () => {
  const fd = new FormData();
  fd.set('confirm', '1');
  return fd;
};

beforeAll(async () => {
  actions = await import('@/app/actions');
  db = await import('@/lib/db');
});
afterAll(() => {
  (globalThis as { __nestfundDb?: { close(): void } }).__nestfundDb?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  tooMany.mockReset();
  db.getDb().exec('DELETE FROM transactions');
  db.getDb()
    .prepare("INSERT INTO transactions (date, amount, type, description, account, payment_method) VALUES ('2026-11-03', 1000, 'expense', 'Row', 'ctt', 'transfer')")
    .run();
});

describe('resetDataAction', () => {
  it('says the box must be ticked, deletes nothing and uses up no attempt', async () => {
    await expect(actions.resetDataAction(new FormData())).rejects.toThrow('REDIRECT /setup?resetError=confirm#reset');
    expect(rows()).toBe(1);
    expect(tooMany).not.toHaveBeenCalled();
  });

  it('says there were too many resets and deletes nothing', async () => {
    tooMany.mockResolvedValue(true);
    await expect(actions.resetDataAction(confirmed())).rejects.toThrow('REDIRECT /setup?resetError=rate#reset');
    expect(rows()).toBe(1);
  });

  it('deletes the data when confirmed and under the limit', async () => {
    tooMany.mockResolvedValue(false);
    await expect(actions.resetDataAction(confirmed())).rejects.toThrow('REDIRECT /setup?reset=1&copy=nestfund-before-reset-');
    expect(rows()).toBe(0);
  });
});
