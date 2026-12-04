import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planTotals } from '@/lib/backup-plan';
import { ACCOUNT_IDS } from '@/lib/types';

// The promise of "Export JSON": imported into a fresh install, it gives the same records, preferences and balances back.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-roundtrip-'));
process.env.DATA_DIR = dir;

type Db = typeof import('@/lib/db');
type Repo = typeof import('@/lib/repo');
type Backup = typeof import('@/lib/backup');
type ImportPlan = typeof import('@/lib/import-plan');
type Rules = typeof import('@/lib/rules-repo');
type Interest = typeof import('@/lib/interest-repo');
type Notifications = typeof import('@/lib/notifications');
type Schedule = typeof import('@/lib/backup-schedule');
let db: Db;
let repo: Repo;
let backup: Backup;
let restoreApply: typeof import('@/lib/restore-apply');
let importPlan: ImportPlan;
let rules: Rules;
let interest: Interest;
let notifications: Notifications;
let schedule: Schedule;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-04T12:00:00'));
  db = await import('@/lib/db');
  repo = await import('@/lib/repo');
  backup = await import('@/lib/backup');
  restoreApply = await import('@/lib/restore-apply');
  importPlan = await import('@/lib/import-plan');
  rules = await import('@/lib/rules-repo');
  interest = await import('@/lib/interest-repo');
  notifications = await import('@/lib/notifications');
  schedule = await import('@/lib/backup-schedule');
});
afterAll(() => {
  vi.useRealTimers();
  (globalThis as { __nestfundDb?: { close(): void } }).__nestfundDb?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function seed() {
  const category = (key: string) => repo.listCategories().find((c) => c.key === key)!;
  repo.upsertCategory({ name: 'Bonsai', color: '#123456', kind: 'expense', monthlyBudget: 25 });
  repo.upsertCategory({ ...category('food'), name: null, monthlyBudget: 180 });

  const sql = db.getDb();
  const insertTx = sql.prepare(
    'INSERT INTO transactions (date, amount, type, description, category_id, account, to_account, payment_method, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  // A balance check-in and a purchase logged later the same day: only the timestamps say the purchase still counts.
  sql.prepare("INSERT INTO snapshots (date, account, value, invested, notes, created_at) VALUES ('2026-12-02', 'revolut', 50000, 50000, 'check', '2026-12-02 10:00:00')").run();
  insertTx.run('2026-12-02', 1250, 'purchase', 'Cinema', category('leisure').id, 'revolut', null, 'card', '2026-12-02 11:00:00');
  insertTx.run('2026-10-10', 290000, 'transfer', 'Poupança', null, 'ctt', 'traderepublic', 'transfer', '2026-10-10 09:00:00');

  repo.upsertTransaction({
    date: '2026-10-03', amount: 30, type: 'expense', description: 'Ginásio', categoryId: category('gym').id, subcategory: null, account: 'ctt', toAccount: null,
    paymentMethod: 'direct_debit', merchant: null, notes: null, attachment: null, recurring: true, recurrence: 'monthly',
  });
  repo.materializeRecurring();
  // The latest occurrence was edited, so it no longer looks like its series.
  sql.prepare("UPDATE transactions SET amount = 3500 WHERE description = 'Ginásio' AND date = '2026-12-03'").run();

  repo.saveMonthIncome('2026-11', {
    salary: 1750, meal: 200, extraIncome: 0, normalDays: 20, holidayDays: 1, salaryPerDay: 80, mealPerDay: 9.6,
    salaryConfirmed: true, mealConfirmed: false, salaryPaidDate: '2026-11-25', mealPaidDate: null, notes: 'November',
  });
  repo.upsertGoal({ kind: 'house', name: 'Casa', target: 20000, current: 100, monthly: 150, targetDate: '2028-01', color: '#ffffff', account: 'traderepublic' });
  repo.upsertBudgetItem({ name: 'Renda', kind: 'fixed', amount: 500, categoryId: category('home').id, account: 'ctt', startMonth: null, endMonth: null });

  rules.saveRule({ text: 'cinema', account: 'revolut', categoryId: category('leisure').id });
  rules.setRuleEnabled(rules.saveRule({ text: 'lidl', account: null, categoryId: category('food').id }), false);

  interest.saveInterestConfig({ ...interest.getInterestConfig(), annualRate: 0.025 });
  repo.saveHiddenAccounts(['cash']);
  notifications.saveNotificationPrefs({ ...notifications.getNotificationPrefs(), monthEnd: true });
  schedule.saveBackupSchedule('daily');
  repo.updateOnboarding({ dismissed: true });
}

const money = (balances: ReturnType<Repo['accountBalances']>) => Object.fromEntries(ACCOUNT_IDS.map((a) => [a, { balance: balances[a].balance, invested: balances[a].invested }]));

/** Empties the database, as if the app had just been installed. */
function freshInstall() {
  // The clock is pinned, so the safety copies of an earlier reset or import would have the same file names.
  fs.rmSync(path.join(dir, 'backups'), { recursive: true, force: true });
  repo.resetData();
  db.getDb().prepare("DELETE FROM settings WHERE key IN ('interest', 'hidden_accounts', 'notifications', 'backup_schedule')").run();
}

function importJson(text: string) {
  const r = importPlan.buildImportPlan('json', text);
  if (!r.ok) throw new Error(r.error);
  expect(r.invalid).toEqual([]);
  restoreApply.applyRestore(r.plan, r.fileTransactions);
}

const monthly = (date: string) => ({
  date, amount: 30, type: 'expense' as const, description: 'Ginásio', categoryId: null, subcategory: null, account: 'ctt' as const, toAccount: null,
  paymentMethod: 'direct_debit' as const, merchant: null, notes: null, attachment: null, recurring: true, recurrence: 'monthly' as const,
});

const series = () =>
  db
    .getDb()
    .prepare(
      `SELECT t.date, t.amount, t.recurring, p.date AS parent FROM transactions t LEFT JOIN transactions p ON p.id = t.parent_id ORDER BY t.date, t.id`,
    )
    .all();

describe('JSON backup round trip', () => {
  it('gives the same data and balances back in a fresh install, and a second import changes nothing', () => {
    seed();
    // Balances first: reading them books the interest that is due, as an export does.
    const balances = money(repo.accountBalances());
    const data = backup.readBackupData(null);
    expect(balances.revolut.balance).toBe(487.5);
    expect(data.transactions.filter((t) => t.description === 'Ginásio')).toHaveLength(3);
    const text = JSON.stringify(backup.buildBackupFile(null));

    freshInstall();

    const first = importPlan.buildImportPlan('json', text);
    if (!first.ok) throw new Error(first.error);
    expect(first.invalid).toEqual([]);
    restoreApply.applyRestore(first.plan, first.fileTransactions);
    repo.materializeRecurring();

    expect(money(repo.accountBalances())).toEqual(balances);
    expect(backup.readBackupData(null)).toEqual(data);

    const second = importPlan.buildImportPlan('json', text);
    if (!second.ok) throw new Error(second.error);
    expect(planTotals(second.plan)).toMatchObject({ create: 0, update: 0 });
  });

  it('keeps a generated occurrence that was ticked as recurring linked to its series, without starting a second one', () => {
    freshInstall();
    repo.upsertTransaction(monthly('2026-09-03'));
    repo.materializeRecurring();
    const occurrence = repo.listTransactions().find((t) => t.date === '2026-10-03')!;
    repo.upsertTransaction({ ...occurrence, amount: 99, recurring: true, recurrence: 'monthly' });
    repo.materializeRecurring();
    const before = series();
    expect(before).toHaveLength(4);
    expect(before[1]).toEqual({ date: '2026-10-03', amount: 9900, recurring: 1, parent: '2026-09-03' });
    const text = JSON.stringify(backup.buildBackupFile(null));

    freshInstall();
    importJson(text);
    repo.materializeRecurring();

    expect(series()).toEqual(before);
  });

  it('regenerates the occurrences after the end of a period export, once each', () => {
    freshInstall();
    repo.upsertTransaction(monthly('2026-09-03'));
    repo.materializeRecurring();
    const before = series();
    const text = JSON.stringify(backup.buildBackupFile({ from: null, to: '2026-10-31' }));

    freshInstall();
    importJson(text);
    expect(series()).toHaveLength(2);
    repo.materializeRecurring();
    repo.materializeRecurring();

    expect(series()).toEqual(before);
    expect(before.map((r) => (r as { date: string }).date)).toEqual(['2026-09-03', '2026-10-03', '2026-11-03', '2026-12-03']);
  });
});
