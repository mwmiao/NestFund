import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_FORMAT } from '@/lib/backup-format';

// Changing bank, rate and personal budget through the real actions, then importing backups made before any of them existed.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-savings-bank-'));
process.env.DATA_DIR = dir;

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

type Db = typeof import('@/lib/db');
type Repo = typeof import('@/lib/repo');
type Backup = typeof import('@/lib/backup');
type ImportPlan = typeof import('@/lib/import-plan');
type Interest = typeof import('@/lib/interest-repo');
type InterestActions = typeof import('@/app/interest-actions');
type Actions = typeof import('@/app/actions');
let db: Db;
let repo: Repo;
let backup: Backup;
let restoreApply: typeof import('@/lib/restore-apply');
let importPlan: ImportPlan;
let interest: Interest;
let interestActions: InterestActions;
let actions: Actions;

const setToday = (date: string) => vi.setSystemTime(new Date(`${date}T12:00:00`));
const form = (values: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
};
const redirected = (run: Promise<unknown>) =>
  run.then(
    () => 'no redirect',
    (e: Error) => e.message.replace('REDIRECT ', ''),
  );
const settingsForm = (over: Record<string, string>) => form({ enabled: '1', bank: 'Banco Novo', annualRate: '3', rateFrom: '2026-12-10', taxRate: '28', depositLagDays: '1', withdrawalLagDays: '0', ...over });
const credits = () => db.getDb().prepare('SELECT month, gross, net, annual_rate FROM interest_credits ORDER BY month').all() as { month: string; gross: number; net: number; annual_rate: number }[];

function importJson(text: string) {
  const r = importPlan.buildImportPlan('json', text);
  if (!r.ok) throw new Error(r.error);
  expect(r.invalid).toEqual([]);
  restoreApply.applyRestore(r.plan, r.fileTransactions);
  return r.plan;
}

/** A backup as releases before the bank name, dated rates and the personal budget wrote it. */
const oldBackup = (version: number, settings?: unknown) =>
  JSON.stringify({
    format: BACKUP_FORMAT,
    version,
    exportedAt: '2026-11-20T10:00:00Z',
    period: null,
    data: {
      transactions: [{ date: '2026-10-01', amount: 10000, type: 'transfer', description: 'Trade Republic', category: null, account: 'ctt', toAccount: 'traderepublic', paymentMethod: 'transfer', createdAt: '2026-10-01 09:00:00' }],
      snapshots: [],
      goals: [{ kind: 'house', name: 'Casa', target: 20000, account: 'traderepublic' }],
      ...(settings ? { settings } : {}),
    },
  });

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  setToday('2026-12-10');
  db = await import('@/lib/db');
  repo = await import('@/lib/repo');
  backup = await import('@/lib/backup');
  restoreApply = await import('@/lib/restore-apply');
  importPlan = await import('@/lib/import-plan');
  interest = await import('@/lib/interest-repo');
  interestActions = await import('@/app/interest-actions');
  actions = await import('@/app/actions');
});
afterAll(() => {
  vi.useRealTimers();
  (globalThis as { __nestfundDb?: { close(): void } }).__nestfundDb?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  setToday('2026-12-10');
  // The clock is pinned, so safety copies would repeat their file names.
  fs.rmSync(path.join(dir, 'backups'), { recursive: true, force: true });
  repo.resetData();
  db.getDb().exec('DELETE FROM settings');
});

describe('a backup from an earlier release', () => {
  it('imports into a fresh install under the default bank name, with no personal budget', () => {
    importJson(oldBackup(1));
    expect(repo.getSavingsBankName()).toBe('Trade Republic');
    expect(repo.getPersonalBudget()).toBeNull();
    // 10.000 € earning from 2 October: October and November are booked.
    expect(repo.accountBalances().traderepublic.balance).toBeGreaterThan(10000);
    expect(credits().map((c) => c.month)).toEqual(['2026-10', '2026-11']);
  });

  it('leaves the chosen bank name and budget alone', () => {
    repo.saveSavingsBankName('Banco Novo');
    repo.savePersonalBudget({ amount: 300 });
    const plan = importJson(oldBackup(2, { interest: { enabled: true, annualRate: 0.03, taxRate: 0.28, depositLagDays: 1, withdrawalLagDays: 0 } }));
    expect(plan.settings?.changes).toEqual(['interest']);
    expect(repo.getSavingsBankName()).toBe('Banco Novo');
    expect(repo.getPersonalBudget()).toEqual({ amount: 300 });
    expect(repo.listGoals()[0].account).toBe('traderepublic');
  });
});

describe('moving the savings to another bank', () => {
  it('saves the name and a dated rate without recalculating booked credits', async () => {
    importJson(oldBackup(1));
    repo.accountBalances();
    const booked = credits();

    expect(await redirected(interestActions.saveInterestConfigAction(settingsForm({ annualRate: '2,5', rateFrom: '2026-12-16' })))).toBe('/portfolio?saved=1&section=savings#savings');

    expect(repo.getSavingsBankName()).toBe('Banco Novo');
    expect(interest.getInterestConfig()).toMatchObject({ annualRate: 0.03, rateChanges: [{ from: '2026-12-16', annualRate: 0.025 }] });
    expect(credits()).toEqual(booked);

    setToday('2027-02-01');
    repo.accountBalances();
    expect(credits().slice(0, 2)).toEqual(booked);
    expect(credits().slice(2).map((c) => [c.month, c.annual_rate])).toEqual([
      ['2026-12', 0.025],
      ['2027-01', 0.025],
    ]);
    const base = 10000 + (booked[0].net + booked[1].net) / 100;
    // December: 15 days at 3 %, 16 days at 2,5 %.
    expect(credits()[2].gross).toBe(Math.round(((base * (15 * 0.03 + 16 * 0.025)) / 365) * 100));
  });

  it('keeps the name when the new one is another account, and returns to the default when emptied', async () => {
    repo.saveSavingsBankName('Banco Novo');
    expect(await redirected(interestActions.saveInterestConfigAction(settingsForm({ bank: 'Revolut' })))).toBe('/portfolio?bankError=1#savings');
    expect(repo.getSavingsBankName()).toBe('Banco Novo');
    await redirected(interestActions.saveInterestConfigAction(settingsForm({ bank: '  ' })));
    expect(repo.getSavingsBankName()).toBe('Trade Republic');
  });

  it('exports the name, rates and budget, and reads the new name back from a CSV file', async () => {
    await redirected(interestActions.saveInterestConfigAction(settingsForm({ annualRate: '2,75' })));
    repo.savePersonalBudget({ amount: 250 });
    const text = JSON.stringify(backup.buildBackupFile(null));
    db.getDb().exec('DELETE FROM settings');
    importJson(text);
    expect(repo.getSavingsBankName()).toBe('Banco Novo');
    expect(repo.getPersonalBudget()).toEqual({ amount: 250 });
    expect(interest.getInterestConfig().rateChanges).toEqual([{ from: '2026-12-10', annualRate: 0.0275 }]);

    const csv = importPlan.buildImportPlan('csv', 'date,type,amount,description,account,to_account\n2026-12-01,transfer,50,Poupança,ctt,Banco Novo\n');
    expect(csv.ok && csv.plan.transactions.create[0]?.toAccount).toBe('traderepublic');
  });
});

describe('savePersonalBudgetAction', () => {
  it('sets the budget, and keeps it with an error on an unreadable or zero amount', async () => {
    expect(await redirected(actions.savePersonalBudgetAction(form({ amount: '350,50', back: '/?m=2026-11' })))).toBe('/?m=2026-11&saved=1');
    expect(repo.getPersonalBudget()).toEqual({ amount: 350.5 });
    expect(await redirected(actions.savePersonalBudgetAction(form({ amount: 'abc', back: '/budget?m=2026-11' })))).toBe('/budget?m=2026-11&budgetError=amount#personal-budget');
    expect(await redirected(actions.savePersonalBudgetAction(form({ amount: '0', back: '/budget' })))).toBe('/budget?budgetError=amount#personal-budget');
    expect(repo.getPersonalBudget()).toEqual({ amount: 350.5 });
  });

  it('removes the budget only through its own action', async () => {
    repo.savePersonalBudget({ amount: 200 });
    // The old "hide" field no longer deletes anything from the save form.
    expect(await redirected(actions.savePersonalBudgetAction(form({ amount: '200', hide: '1', back: '/budget' })))).toBe('/budget?saved=1');
    expect(repo.getPersonalBudget()).toEqual({ amount: 200 });
    expect(await redirected(actions.removePersonalBudgetAction(form({ back: 'https://example.com' })))).toBe('/?saved=1');
    expect(repo.getPersonalBudget()).toBeNull();
  });
});
