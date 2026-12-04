import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Importing an invented bank statement into a throwaway database.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-bank-import-'));
process.env.DATA_DIR = dir;

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/rate-limit', () => ({ tooMany: async () => false }));

let actions: typeof import('@/app/bank-import-actions');
let backup: typeof import('@/lib/backup');
let db: typeof import('@/lib/db');
let repo: typeof import('@/lib/repo');
let rules: typeof import('@/lib/rules-repo');

const HEADER = 'Data Mov.;Descrição;Montante;Saldo\n';
const TWO = `${HEADER}03-11-2026;Mercearia exemplo;-12,50;987,50\n04-11-2026;Ordenado exemplo;1.500,00;2.487,50\n`;
const MAPPING = { header: '0', date: '0', description: '1', amount: '2', debit: '', credit: '', flip: '' };

const redirectOf = (run: Promise<unknown>) =>
  run.then(
    () => {
      throw new Error('expected a redirect');
    },
    (e: Error) => e.message.replace(/^REDIRECT /, ''),
  );

async function stage(text: string, name = 'extrato.csv'): Promise<string> {
  const fd = new FormData();
  fd.set('account', 'ctt');
  fd.set('file', new File([text], name));
  const url = await redirectOf(actions.stageBankAction(fd));
  const match = /^\/transactions\/import\?token=([0-9a-f-]{36})&account=ctt$/.exec(url);
  expect(match).not.toBeNull();
  return match![1];
}

function confirm(token: string, include: number[], extra: Record<string, string> = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ token, account: 'ctt', ...MAPPING, hints: '', ...extra })) fd.set(k, v);
  for (const n of include) fd.append('include', String(n));
  return redirectOf(actions.confirmBankImportAction(fd));
}

const TABLES = ['settings', 'categories', 'budget_items', 'month_budgets', 'goals', 'snapshots', 'category_rules', 'interest_credits', 'month_income', 't212_history'];
const others = () => TABLES.map((name) => db.getDb().prepare(`SELECT * FROM ${name}`).all());
const categoryId = (key: string) => repo.listCategories().find((c) => c.key === key)!.id;
const byDescription = () => Object.fromEntries(repo.listTransactions().map((t) => [t.description, t]));
const copies = () => (fs.existsSync(db.BACKUP_DIR) ? fs.readdirSync(db.BACKUP_DIR).filter((n) => n.startsWith('nestfund-before-import-')) : []);

beforeAll(async () => {
  actions = await import('@/app/bank-import-actions');
  backup = await import('@/lib/backup');
  db = await import('@/lib/db');
  repo = await import('@/lib/repo');
  rules = await import('@/lib/rules-repo');
  db.getDb();
});
beforeEach(() => {
  db.getDb().exec('DELETE FROM transactions; DELETE FROM snapshots; DELETE FROM category_rules;');
  fs.rmSync(db.BACKUP_DIR, { recursive: true, force: true });
});
afterAll(() => {
  (globalThis as { __nestfundDb?: { close(): void } }).__nestfundDb?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('bank statement import', () => {
  it('creates a purchase and an income after saving a copy, and removes the staged file', async () => {
    const token = await stage(TWO);
    const before = others();
    const url = await confirm(token, [2, 3]);
    expect(copies()).toHaveLength(1);
    expect(url).toBe(`/settings/backup?imported=2-0&copy=${copies()[0]}`);
    expect(repo.listTransactions().map((t) => [t.date, t.type, t.amount, t.account, t.paymentMethod, t.createdAt])).toEqual([
      ['2026-11-04', 'income', 1500, 'ctt', 'other', '2026-11-04 00:00:00'],
      ['2026-11-03', 'purchase', 12.5, 'ctt', 'other', '2026-11-03 00:00:00'],
    ]);
    expect(others()).toEqual(before);
    expect(backup.readStaged(token)).toBeNull();
  });

  it('does not change a balance recorded on the same day', async () => {
    repo.addSnapshot({ date: '2026-11-03', account: 'ctt', value: 800, invested: 0, notes: null });
    const before = repo.accountBalances().ctt.balance;
    const token = await stage(`${HEADER}03-11-2026;Mercearia exemplo;-12,50;987,50\n03-11-2026;Reembolso exemplo;5,00;992,50\n`);
    await confirm(token, [2, 3]);
    expect(repo.listTransactions()).toHaveLength(2);
    expect(repo.accountBalances().ctt.balance).toBe(before);
    expect(before).toBe(800);
  });

  it('creates only the ticked rows, keeping two identical ones', async () => {
    const line = '03-11-2026;Cafe exemplo;-1,20;10,00\n';
    const token = await stage(`${HEADER}${line}${line}04-11-2026;Nao marcada;-9,00;1,00\n`);
    await confirm(token, [2, 3]);
    expect(repo.listTransactions().map((t) => t.description)).toEqual(['Cafe exemplo', 'Cafe exemplo']);
  });

  it('creates a ticked row even when it is already recorded', async () => {
    await confirm(await stage(TWO), [2]);
    fs.rmSync(db.BACKUP_DIR, { recursive: true, force: true });
    await confirm(await stage(TWO), [2]);
    expect(repo.listTransactions()).toHaveLength(2);
  });

  it('returns to the preview when nothing is ticked, writing nothing', async () => {
    const token = await stage(TWO);
    const url = await confirm(token, []);
    expect(url).toContain(`/transactions/import?token=${token}`);
    expect(url).toContain('error=none');
    expect(repo.listTransactions()).toHaveLength(0);
    expect(copies()).toHaveLength(0);
    expect(backup.readStaged(token)?.kind).toBe('bank');
  });

  it('applies the rules, and known names only when hints are on', async () => {
    rules.saveRule({ text: 'mercearia', account: null, categoryId: categoryId('health') });
    const text = `${HEADER}03-11-2026;Mercearia exemplo;-12,50;1,00\n04-11-2026;Lidl exemplo;-7,00;1,00\n`;

    await confirm(await stage(text), [2, 3]);
    expect(byDescription()['Mercearia exemplo'].categoryId).toBe(categoryId('health'));
    expect(byDescription()['Lidl exemplo'].categoryId).toBeNull();

    db.getDb().exec('DELETE FROM transactions;');
    fs.rmSync(db.BACKUP_DIR, { recursive: true, force: true });
    await confirm(await stage(text), [2, 3], { hints: '1' });
    expect(byDescription()['Mercearia exemplo'].categoryId).toBe(categoryId('health'));
    expect(byDescription()['Lidl exemplo'].categoryId).toBe(categoryId('food'));
  });

  it('refuses another kind of file, and the app import refuses a staged statement', async () => {
    const fd = new FormData();
    fd.set('account', 'ctt');
    fd.set('file', new File(['x'], 'extrato.pdf'));
    expect(await redirectOf(actions.stageBankAction(fd))).toBe('/transactions/import?error=file');
    const { buildImportPlan } = await import('@/lib/import-plan');
    expect(buildImportPlan('bank', TWO)).toEqual({ ok: false, error: 'noHeader' });
  });
});
