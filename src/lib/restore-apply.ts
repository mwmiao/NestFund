import 'server-only';
import type Database from 'better-sqlite3';
import { SETTINGS, categoryRef, type BackupData, type BBudgetItem, type BTransaction } from './backup-format';
import { goalKeyOf, itemKeyOf, planTotals, txKey, type RestorePlan } from './backup-plan';
import { currentMonth, isActiveInMonth } from './dates';
import { BACKUP_DIR, fromCents as e, getDb, toCents as c } from './db';
import { getProfile } from './repo';
import { saveSafetyCopy } from './safety-copy';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
type CategoryId = (ref: string | null) => number | null;

const cents = (v: number | null) => (v == null ? null : c(v));
const nextSort = (db: Database.Database, table: 'categories' | 'goals' | 'budget_items' | 'category_rules') =>
  (db.prepare(`SELECT COALESCE(MAX(sort), 0) + 1 AS s FROM ${table}`).get() as Row).s as number;

/** Category ref -> id in this database. writeCategories() adds the ones it creates. */
const categoryIds = (db: Database.Database) =>
  new Map<string, number>((db.prepare('SELECT id, key, name FROM categories').all() as Row[]).map((r) => [categoryRef(r as { key: string | null; name: string }), r.id as number]));
const lookup =
  (ids: Map<string, number>): CategoryId =>
  (ref) =>
    ref ? (ids.get(ref) ?? null) : null;

function writeCategories(db: Database.Database, { create, update }: RestorePlan['categories'], ids: Map<string, number>) {
  const insert = db.prepare('INSERT INTO categories (key, name, color, kind, monthly_budget, builtin, sort) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const cat of create) {
    const info = insert.run(cat.key, cat.key ?? cat.name, cat.color, cat.kind, cents(cat.monthlyBudget), cat.key ? 1 : 0, nextSort(db, 'categories'));
    ids.set(cat.ref, Number(info.lastInsertRowid));
  }
  for (const { item: cat } of update) {
    db.prepare('UPDATE categories SET color = ?, kind = ?, monthly_budget = ? WHERE id = ?').run(cat.color, cat.kind, cents(cat.monthlyBudget), ids.get(cat.ref));
    if (!cat.key) db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(cat.name, ids.get(cat.ref));
  }
}

/** `fileTransactions` are all transactions of the file, used to resume recurring series without repeating occurrences. */
function insertTransactions(db: Database.Database, list: BTransaction[], idOf: CategoryId, fileTransactions: BTransaction[]) {
  const insert = db.prepare(
    `INSERT INTO transactions (date, amount, type, description, category_id, subcategory, account, to_account, payment_method, merchant, notes, recurring, recurrence, last_generated, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
  );
  const seriesIds = new Map<string, number>();
  const occurrences: { id: number; series: string }[] = [];
  for (const t of list) {
    // A recurring series resumes after the latest occurrence already present in the file, so nothing is generated twice.
    // Version 2 files say how far the series got; for older ones it is worked out from the occurrences.
    let last: string | null = t.recurring ? (t.lastGenerated ?? t.date) : null;
    if (t.recurring && !t.lastGenerated) for (const o of fileTransactions) if (o.date > (last as string) && txKey({ ...o, date: t.date }) === txKey(t)) last = o.date;
    const info = insert.run(t.date, c(t.amount), t.type, t.description, idOf(t.category), t.subcategory, t.account, t.toAccount, t.paymentMethod, t.merchant, t.notes, t.recurring ? 1 : 0, t.recurring ? t.recurrence : null, last, t.createdAt ?? null);
    if (t.series) {
      if (t.recurring && !t.occurrence) seriesIds.set(t.series, Number(info.lastInsertRowid));
      else occurrences.push({ id: Number(info.lastInsertRowid), series: t.series });
    }
  }
  // Linked after all inserts: an occurrence may come before its series in the file.
  const setParent = db.prepare('UPDATE transactions SET parent_id = ? WHERE id = ?');
  for (const o of occurrences) if (seriesIds.has(o.series)) setParent.run(seriesIds.get(o.series), o.id);
}

function insertSnapshots(db: Database.Database, list: BackupData['snapshots']) {
  const insert = db.prepare('INSERT INTO snapshots (date, account, value, invested, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  for (const s of list) insert.run(s.date, s.account, c(s.value), c(s.invested), s.notes, s.createdAt ?? null);
}

function writeGoals(db: Database.Database, { create, update }: RestorePlan['goals']) {
  const ids = new Map((db.prepare('SELECT * FROM goals').all() as Row[]).map((r) => [goalKeyOf({ kind: r.kind, name: r.name }), r.id as number]));
  const insert = db.prepare('INSERT INTO goals (kind, name, target, current, monthly, target_date, color, account, sort) VALUES (?,?,?,?,?,?,?,?,?)');
  for (const g of create) insert.run(g.kind, g.name, c(g.target), c(g.current), c(g.monthly), g.targetDate, g.color, g.account, nextSort(db, 'goals'));
  const rewrite = db.prepare('UPDATE goals SET target=?, current=?, monthly=?, target_date=?, color=?, account=? WHERE id=?');
  for (const { item: g } of update) rewrite.run(c(g.target), c(g.current), c(g.monthly), g.targetDate, g.color, g.account, ids.get(goalKeyOf(g)));
}

function writeBudgetItems(db: Database.Database, { create, update }: RestorePlan['budgetItems'], idOf: CategoryId) {
  const ids = new Map((db.prepare('SELECT * FROM budget_items').all() as Row[]).map((r) => [itemKeyOf({ kind: r.kind, name: r.name }), r.id as number]));
  const insert = db.prepare('INSERT INTO budget_items (name, kind, amount, category_id, account, start_month, end_month, sort) VALUES (?,?,?,?,?,?,?,?)');
  for (const i of create) insert.run(i.name, i.kind, c(i.amount), idOf(i.category), i.account, i.startMonth, i.endMonth, nextSort(db, 'budget_items'));
  const rewrite = db.prepare('UPDATE budget_items SET amount=?, category_id=?, account=?, start_month=?, end_month=? WHERE id=?');
  for (const { item: i } of update) rewrite.run(c(i.amount), idOf(i.category), i.account, i.startMonth, i.endMonth, ids.get(itemKeyOf(i)));
}

function writeMonthBudgets(db: Database.Database, { create, update }: RestorePlan['monthBudgets'], idOf: CategoryId) {
  const blob = (items: BBudgetItem[]) => JSON.stringify(items.map((i, n) => ({ id: n + 1, name: i.name, kind: i.kind, amount: i.amount, categoryId: idOf(i.category), account: i.account, startMonth: i.startMonth, endMonth: i.endMonth })));
  const insert = db.prepare('INSERT INTO month_budgets (month, income, extra_income, meal_card, items, notes) VALUES (?,?,?,?,?,?)');
  for (const m of create) insert.run(m.month, c(m.income), c(m.extraIncome), c(m.mealCard), blob(m.items), m.notes);
  const rewrite = db.prepare("UPDATE month_budgets SET income=?, extra_income=?, meal_card=?, items=?, notes=?, updated_at=datetime('now') WHERE month=?");
  for (const { item: m } of update) rewrite.run(c(m.income), c(m.extraIncome), c(m.mealCard), blob(m.items), m.notes, m.month);
}

/** Template lines changed: open months that the file did not bring along follow the template, as they do after an edit in the app. */
function followTemplate(db: Database.Database, plan: RestorePlan) {
  if (plan.budgetItems.create.length + plan.budgetItems.update.length === 0) return;
  const brought = new Set([...plan.monthBudgets.create, ...plan.monthBudgets.update.map((u) => u.item)].map((m) => m.month));
  const template = (db.prepare('SELECT * FROM budget_items ORDER BY sort, id').all() as Row[]).map((r) => ({ id: r.id, name: r.name, kind: r.kind, amount: e(r.amount), categoryId: r.category_id, account: r.account, startMonth: r.start_month, endMonth: r.end_month }));
  const rewrite = db.prepare("UPDATE month_budgets SET items = ?, updated_at = datetime('now') WHERE month = ?");
  for (const { month } of db.prepare('SELECT month FROM month_budgets WHERE month >= ?').all(currentMonth()) as Row[]) {
    if (!brought.has(month)) rewrite.run(JSON.stringify(template.filter((i) => isActiveInMonth(i, month))), month);
  }
}

function insertT212Days(db: Database.Database, list: BackupData['t212History']) {
  const insert = db.prepare('INSERT OR IGNORE INTO t212_history (date, total_value, invested, cash, unrealized, growth_pct, currency, synced_at) VALUES (?,?,?,?,?,?,?,?)');
  for (const d of list) insert.run(d.date, c(d.totalValue), c(d.invested), c(d.cash), c(d.unrealized), d.growthPct, d.currency, new Date().toISOString());
}

/** Returns how many rules were skipped because their category does not exist. */
function insertRules(db: Database.Database, list: BackupData['rules'], idOf: CategoryId): number {
  const insert = db.prepare('INSERT INTO category_rules (sort, enabled, match_text, account, category_id) VALUES (?, ?, ?, ?, ?)');
  let skipped = 0;
  for (const r of list) {
    const categoryId = idOf(r.category);
    if (categoryId) insert.run(nextSort(db, 'category_rules'), r.enabled === false ? 0 : 1, r.text, r.account, categoryId);
    else skipped++;
  }
  return skipped;
}

function saveMonthIncomes(db: Database.Database, list: BackupData['monthIncomes']) {
  const upsert = db.prepare(
    `INSERT INTO month_income (month, normal_days, holiday_days, salary_per_day, meal_per_day, salary_confirmed, meal_confirmed, expected_salary, expected_meal,
       salary_expected_date, salary_paid_date, meal_expected_date, meal_paid_date)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(month) DO UPDATE SET normal_days=excluded.normal_days, holiday_days=excluded.holiday_days, salary_per_day=excluded.salary_per_day,
       meal_per_day=excluded.meal_per_day, salary_confirmed=excluded.salary_confirmed, meal_confirmed=excluded.meal_confirmed,
       expected_salary=excluded.expected_salary, expected_meal=excluded.expected_meal, salary_expected_date=excluded.salary_expected_date,
       salary_paid_date=excluded.salary_paid_date, meal_expected_date=excluded.meal_expected_date, meal_paid_date=excluded.meal_paid_date,
       updated_at=datetime('now')`,
  );
  for (const m of list) {
    upsert.run(m.month, m.normalDays, m.holidayDays, cents(m.salaryPerDay), cents(m.mealPerDay), m.salaryConfirmed ? 1 : 0, m.mealConfirmed ? 1 : 0,
      cents(m.expectedSalary), cents(m.expectedMeal), m.salaryExpectedDate, m.salaryPaidDate, m.mealExpectedDate, m.mealPaidDate);
  }
}

/** A month already booked here stays as it is. */
function insertInterestCredits(db: Database.Database, list: BackupData['interestCredits']) {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO interest_credits (account, month, credit_date, opening, deposits, withdrawals, gross, tax, net, closing, annual_rate, tax_rate)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
  );
  for (const i of list) insert.run(i.account, i.month, i.creditDate, c(i.opening), c(i.deposits), c(i.withdrawals), c(i.gross), c(i.tax), c(i.net), c(i.closing), i.annualRate, i.taxRate);
}

/** Only the settings and profile fields the file differs on. */
function savePreferences(db: Database.Database, { settings, profile }: RestorePlan) {
  const save = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  for (const name of settings?.changes ?? []) save.run(SETTINGS[name].row, JSON.stringify(settings!.value[name]));
  if (profile) save.run('profile', JSON.stringify({ ...getProfile(), ...Object.fromEntries(profile.changes.map((k) => [k, profile.value[k]])) }));
}

/** Runs `write` as one transaction, after a full database copy. */
function afterSafetyCopy<T>(write: (db: Database.Database) => T): { backup: string; result: T } {
  const db = getDb();
  const backup = saveSafetyCopy(db, BACKUP_DIR, 'before-import');
  return { backup, result: db.transaction(() => write(db))() };
}

/** Applies a plan the user has confirmed. Creates and updates only; nothing is deleted. */
export function applyRestore(plan: RestorePlan, fileTransactions: BackupData['transactions']): { backup: string; created: number; updated: number } {
  const { backup, result: skippedRules } = afterSafetyCopy((db) => {
    const ids = categoryIds(db);
    const idOf = lookup(ids);
    writeCategories(db, plan.categories, ids);
    insertTransactions(db, plan.transactions.create, idOf, fileTransactions);
    insertSnapshots(db, plan.snapshots.create);
    writeGoals(db, plan.goals);
    writeBudgetItems(db, plan.budgetItems, idOf);
    writeMonthBudgets(db, plan.monthBudgets, idOf);
    followTemplate(db, plan);
    insertT212Days(db, plan.t212History.create);
    const skipped = insertRules(db, plan.rules.create, idOf);
    saveMonthIncomes(db, [...plan.monthIncomes.create, ...plan.monthIncomes.update.map((u) => u.item)]);
    insertInterestCredits(db, plan.interestCredits.create);
    savePreferences(db, plan);
    return skipped;
  });
  const totals = planTotals(plan);
  return { backup, created: totals.create - skippedRules, updated: totals.update };
}

/** Adds exactly these transactions, whether or not they look like ones already recorded: the user has chosen them. */
export function importTransactions(list: BTransaction[]): { backup: string; created: number } {
  const { backup } = afterSafetyCopy((db) => insertTransactions(db, list, lookup(categoryIds(db)), list));
  return { backup, created: list.length };
}
