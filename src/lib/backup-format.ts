// Portable backup format + restore planner. Pure (no I/O): the same code validates a JSON backup, plans what an
// import would do, and is covered by tests. Nothing here writes; backup.ts applies a plan the user has confirmed.
import { isISODate, isMonth } from './dates';
import { MAX_ANNUAL_RATE, MAX_LAG_DAYS, MAX_TAX_RATE, cleanRateChanges, type InterestConfig } from './interest';
import { PREF_KEYS } from './notifications-calc';
import { cleanPersonalBudget } from './personal-budget';
import { cleanBankName } from './savings-bank';
import { ACCOUNT_IDS, BUDGET_ITEM_KINDS, CATEGORY_KINDS, GOAL_KINDS, ONBOARDING_STEPS, PAYMENT_METHODS, RECURRENCES, TX_TYPES, type MonthIncome } from './types';

export const BACKUP_FORMAT = 'nestfund-backup';
/** Version 2 added timestamps, recurring series, rule state, monthly income, interest credits and settings. Every addition is optional on input. */
export const BACKUP_VERSION = 2;

/** Amounts are in euros (not cents). Categories are referenced by `ref` instead of a database id, so a backup restores into any database. */
export interface BCategory {
  ref: string;
  key: string | null;
  name: string;
  color: string;
  kind: string;
  monthlyBudget: number | null;
  builtin: boolean;
}
export interface BTransaction {
  date: string;
  amount: number;
  type: string;
  description: string;
  category: string | null;
  subcategory: string | null;
  account: string;
  toAccount: string | null;
  paymentMethod: string;
  merchant: string | null;
  notes: string | null;
  recurring: boolean;
  recurrence: string | null;
  /** When the record was logged ('YYYY-MM-DD HH:MM:SS'); decides what counts after a same-day balance check-in. */
  createdAt?: string | null;
  /** Recurring transactions only: the date up to which occurrences were already generated. */
  lastGenerated?: string | null;
  /** Label shared, within one file, by a recurring transaction and the occurrences generated from it. */
  series?: string | null;
  /** True for a generated occurrence that is itself marked recurring: it belongs to the series with its label and does not head it. */
  occurrence?: boolean;
}
export interface BSnapshot {
  date: string;
  account: string;
  value: number;
  invested: number;
  notes: string | null;
  createdAt?: string | null;
}
export interface BGoal {
  kind: string;
  name: string;
  target: number;
  current: number;
  monthly: number;
  targetDate: string | null;
  color: string;
  account: string | null;
}
export interface BBudgetItem {
  name: string;
  kind: string;
  amount: number;
  category: string | null;
  account: string | null;
  startMonth: string | null;
  endMonth: string | null;
}
export interface BMonthBudget {
  month: string;
  income: number;
  extraIncome: number;
  mealCard: number;
  notes: string | null;
  items: BBudgetItem[];
}
export interface BT212Day {
  date: string;
  totalValue: number;
  invested: number;
  cash: number;
  unrealized: number;
  growthPct: number;
  currency: string;
}
export interface BRule {
  text: string;
  account: string | null;
  category: string;
  enabled?: boolean;
}
export type BMonthIncome = MonthIncome;
export interface BInterestCredit {
  account: string;
  month: string;
  creditDate: string;
  opening: number;
  deposits: number;
  withdrawals: number;
  gross: number;
  tax: number;
  net: number;
  closing: number;
  annualRate: number;
  taxRate: number;
}
/** Preferences only (see SETTINGS below). The broker connection is never part of a backup. A key is absent when the user never saved it. */
export type BSettings = { [K in SettingName]?: NonNullable<ReturnType<(typeof SETTINGS)[K]['clean']>> };

export interface BackupData {
  categories: BCategory[];
  transactions: BTransaction[];
  snapshots: BSnapshot[];
  goals: BGoal[];
  budgetItems: BBudgetItem[];
  monthBudgets: BMonthBudget[];
  t212History: BT212Day[];
  rules: BRule[];
  monthIncomes: BMonthIncome[];
  interestCredits: BInterestCredit[];
  profile: Record<string, number> | null;
  settings: BSettings | null;
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  appVersion?: string;
  exportedAt: string;
  /** null = complete export */
  period: { from: string | null; to: string | null } | null;
  /** Informational only (balances at export time); never imported. */
  accounts?: { id: string; balance: number }[];
  data: BackupData;
}

export const emptyData = (): BackupData => ({ categories: [], transactions: [], snapshots: [], goals: [], budgetItems: [], monthBudgets: [], t212History: [], rules: [], monthIncomes: [], interestCredits: [], profile: null, settings: null });

export const categoryRef = (c: { key: string | null; name: string }) => c.key ?? `custom:${c.name.trim().toLowerCase()}`;

// ---------------------------------------------------------------- validation

export interface InvalidItem {
  section: keyof BackupData;
  index: number;
  reason: string;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const money = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e12 ? Math.round(v * 100) / 100 : null);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null => (typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : null);
const color = (v: unknown) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : '#71717a');
const timestamp = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v) ? v : null);
const isoDate = (v: unknown): string | null => (typeof v === 'string' && isISODate(v) ? v : null);
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

type Cleaned<T> = { ok: true; value: T } | { ok: false; reason: string };
const bad = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

function cleanCategory(r: unknown): Cleaned<BCategory> {
  if (!isObj(r)) return bad('not an object');
  const name = text(r.name);
  const kind = oneOf(CATEGORY_KINDS, r.kind);
  if (!name) return bad('missing name');
  if (!kind) return bad('invalid kind');
  const key = text(r.key);
  const budget = r.monthlyBudget == null ? null : money(r.monthlyBudget);
  if (r.monthlyBudget != null && budget == null) return bad('invalid monthlyBudget');
  return { ok: true, value: { ref: categoryRef({ key, name }), key, name, color: color(r.color), kind, monthlyBudget: budget, builtin: r.builtin === true } };
}

function cleanTransaction(r: unknown): Cleaned<BTransaction> {
  if (!isObj(r)) return bad('not an object');
  if (typeof r.date !== 'string' || !isISODate(r.date)) return bad('invalid date');
  const amount = money(r.amount);
  if (amount == null || amount <= 0) return bad('invalid amount');
  const type = oneOf(TX_TYPES, r.type);
  if (!type) return bad('invalid type');
  const description = text(r.description);
  if (!description) return bad('missing description');
  const account = oneOf(ACCOUNT_IDS, r.account);
  if (!account) return bad('invalid account');
  const toAccount = r.toAccount == null || r.toAccount === '' ? null : oneOf(ACCOUNT_IDS, r.toAccount);
  if (r.toAccount != null && r.toAccount !== '' && !toAccount) return bad('invalid toAccount');
  if (type === 'transfer' && (!toAccount || toAccount === account)) return bad('transfer needs a different destination account');
  const recurrence = r.recurrence == null || r.recurrence === '' ? null : oneOf(RECURRENCES, r.recurrence);
  if (r.recurrence != null && r.recurrence !== '' && !recurrence) return bad('invalid recurrence');
  return {
    ok: true,
    value: {
      date: r.date,
      amount,
      type,
      description,
      category: text(r.category),
      subcategory: text(r.subcategory),
      account,
      toAccount: type === 'transfer' ? toAccount : null,
      paymentMethod: oneOf(PAYMENT_METHODS, r.paymentMethod) ?? 'other',
      merchant: text(r.merchant),
      notes: text(r.notes),
      recurring: r.recurring === true && recurrence != null,
      recurrence: r.recurring === true ? recurrence : null,
      createdAt: timestamp(r.createdAt),
      lastGenerated: isoDate(r.lastGenerated),
      series: text(r.series),
      occurrence: r.occurrence === true,
    },
  };
}

function cleanSnapshot(r: unknown): Cleaned<BSnapshot> {
  if (!isObj(r)) return bad('not an object');
  if (typeof r.date !== 'string' || !isISODate(r.date)) return bad('invalid date');
  const account = oneOf(ACCOUNT_IDS, r.account);
  const value = money(r.value);
  const invested = money(r.invested);
  if (!account) return bad('invalid account');
  if (value == null || invested == null) return bad('invalid value');
  return { ok: true, value: { date: r.date, account, value, invested, notes: text(r.notes), createdAt: timestamp(r.createdAt) } };
}

function cleanGoal(r: unknown): Cleaned<BGoal> {
  if (!isObj(r)) return bad('not an object');
  const kind = oneOf(GOAL_KINDS, r.kind);
  const name = text(r.name);
  const target = money(r.target);
  if (!kind || !name) return bad('missing kind or name');
  if (target == null || target < 0) return bad('invalid target');
  const account = r.account == null || r.account === '' ? null : oneOf(ACCOUNT_IDS, r.account);
  if (r.account != null && r.account !== '' && !account) return bad('invalid account');
  const targetDate = r.targetDate == null || r.targetDate === '' ? null : typeof r.targetDate === 'string' && isMonth(r.targetDate.slice(0, 7)) ? r.targetDate : undefined;
  if (targetDate === undefined) return bad('invalid targetDate');
  return { ok: true, value: { kind, name, target, current: money(r.current) ?? 0, monthly: money(r.monthly) ?? 0, targetDate, color: color(r.color), account } };
}

function cleanBudgetItem(r: unknown): Cleaned<BBudgetItem> {
  if (!isObj(r)) return bad('not an object');
  const name = text(r.name);
  const kind = oneOf(BUDGET_ITEM_KINDS, r.kind);
  const amount = money(r.amount);
  if (!name || !kind) return bad('missing name or kind');
  if (amount == null || amount < 0) return bad('invalid amount');
  const account = r.account == null || r.account === '' ? null : oneOf(ACCOUNT_IDS, r.account);
  if (r.account != null && r.account !== '' && !account) return bad('invalid account');
  const month = (v: unknown) => (v == null || v === '' ? null : typeof v === 'string' && isMonth(v) ? v : undefined);
  const start = month(r.startMonth);
  const end = month(r.endMonth);
  if (start === undefined || end === undefined) return bad('invalid month');
  return { ok: true, value: { name, kind, amount, category: text(r.category), account, startMonth: start, endMonth: end } };
}

function cleanMonthBudget(r: unknown): Cleaned<BMonthBudget> {
  if (!isObj(r)) return bad('not an object');
  if (typeof r.month !== 'string' || !isMonth(r.month)) return bad('invalid month');
  const income = money(r.income);
  if (income == null) return bad('invalid income');
  const items: BBudgetItem[] = [];
  for (const raw of Array.isArray(r.items) ? r.items : []) {
    const c = cleanBudgetItem(raw);
    if (!c.ok) return bad(`item: ${c.reason}`);
    items.push(c.value);
  }
  return { ok: true, value: { month: r.month, income, extraIncome: money(r.extraIncome) ?? 0, mealCard: money(r.mealCard) ?? 0, notes: text(r.notes), items } };
}

function cleanT212(r: unknown): Cleaned<BT212Day> {
  if (!isObj(r)) return bad('not an object');
  if (typeof r.date !== 'string' || !isISODate(r.date)) return bad('invalid date');
  const totalValue = money(r.totalValue);
  const invested = money(r.invested);
  if (totalValue == null || invested == null) return bad('invalid value');
  const growth = typeof r.growthPct === 'number' && Number.isFinite(r.growthPct) ? r.growthPct : 0;
  return { ok: true, value: { date: r.date, totalValue, invested, cash: money(r.cash) ?? 0, unrealized: money(r.unrealized) ?? 0, growthPct: growth, currency: text(r.currency) ?? 'EUR' } };
}

function cleanRule(r: unknown): Cleaned<BRule> {
  if (!isObj(r)) return bad('not an object');
  const t = text(r.text);
  const category = text(r.category);
  if (!t || !category) return bad('missing text or category');
  const account = r.account == null || r.account === '' ? null : oneOf(ACCOUNT_IDS, r.account);
  if (r.account != null && r.account !== '' && !account) return bad('invalid account');
  return { ok: true, value: { text: t, account, category, enabled: r.enabled !== false } };
}

function cleanMonthIncome(r: unknown): Cleaned<BMonthIncome> {
  if (!isObj(r)) return bad('not an object');
  if (typeof r.month !== 'string' || !isMonth(r.month)) return bad('invalid month');
  const normalDays = money(r.normalDays);
  const holidayDays = money(r.holidayDays);
  if (normalDays == null || holidayDays == null) return bad('invalid days');
  // undefined = present but not a number
  const optMoney = (v: unknown) => (v == null ? null : (money(v) ?? undefined));
  const salaryPerDay = optMoney(r.salaryPerDay);
  const mealPerDay = optMoney(r.mealPerDay);
  const expectedSalary = optMoney(r.expectedSalary);
  const expectedMeal = optMoney(r.expectedMeal);
  if (salaryPerDay === undefined || mealPerDay === undefined || expectedSalary === undefined || expectedMeal === undefined) return bad('invalid amount');
  return {
    ok: true,
    value: {
      month: r.month,
      normalDays,
      holidayDays,
      salaryPerDay,
      mealPerDay,
      salaryConfirmed: r.salaryConfirmed === true,
      mealConfirmed: r.mealConfirmed === true,
      expectedSalary,
      expectedMeal,
      salaryExpectedDate: isoDate(r.salaryExpectedDate),
      salaryPaidDate: isoDate(r.salaryPaidDate),
      mealExpectedDate: isoDate(r.mealExpectedDate),
      mealPaidDate: isoDate(r.mealPaidDate),
    },
  };
}

function cleanInterestCredit(r: unknown): Cleaned<BInterestCredit> {
  if (!isObj(r)) return bad('not an object');
  const account = oneOf(ACCOUNT_IDS, r.account);
  if (!account) return bad('invalid account');
  if (typeof r.month !== 'string' || !isMonth(r.month)) return bad('invalid month');
  const creditDate = isoDate(r.creditDate);
  if (!creditDate) return bad('invalid creditDate');
  const opening = money(r.opening);
  const deposits = money(r.deposits);
  const withdrawals = money(r.withdrawals);
  const gross = money(r.gross);
  const tax = money(r.tax);
  const net = money(r.net);
  const closing = money(r.closing);
  if (opening == null || deposits == null || withdrawals == null || gross == null || tax == null || net == null || closing == null) return bad('invalid amount');
  const annualRate = finite(r.annualRate);
  const taxRate = finite(r.taxRate);
  if (annualRate == null || taxRate == null) return bad('invalid rate');
  return { ok: true, value: { account, month: r.month, creditDate, opening, deposits, withdrawals, gross, tax, net, closing, annualRate, taxRate } };
}

const SCHEDULES = ['off', 'daily', 'weekly'] as const;

const within = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && v >= min && v <= max ? v : null);
const lagDays = (v: unknown) => (Number.isInteger(v) ? within(v, 0, MAX_LAG_DAYS) : null);

function cleanInterest(v: unknown): InterestConfig | null {
  if (!isObj(v) || typeof v.enabled !== 'boolean') return null;
  const annualRate = within(v.annualRate, 0, MAX_ANNUAL_RATE);
  const taxRate = within(v.taxRate, 0, MAX_TAX_RATE);
  const depositLagDays = lagDays(v.depositLagDays);
  const withdrawalLagDays = lagDays(v.withdrawalLagDays);
  if (annualRate == null || taxRate == null || depositLagDays == null || withdrawalLagDays == null) return null;
  const rateChanges = cleanRateChanges(v.rateChanges);
  return { enabled: v.enabled, annualRate, taxRate, depositLagDays, withdrawalLagDays, ...(rateChanges.length ? { rateChanges } : {}) };
}

const cleanHiddenAccounts = (v: unknown) => (Array.isArray(v) ? [...new Set(v.flatMap((a) => oneOf(ACCOUNT_IDS, a) ?? []))] : null);

function cleanNotifications(v: unknown): Record<string, boolean> | null {
  if (!isObj(v)) return null;
  const entries = PREF_KEYS.flatMap((k) => (typeof v[k] === 'boolean' ? [[k, v[k] as boolean] as const] : []));
  return entries.length ? Object.fromEntries(entries) : null;
}

function cleanOnboarding(v: unknown) {
  if (!isObj(v) || !Array.isArray(v.done) || typeof v.dismissed !== 'boolean') return null;
  return { done: v.done.flatMap((s) => oneOf(ONBOARDING_STEPS, s) ?? []), dismissed: v.dismissed };
}

/**
 * Every preference that travels in a backup: its row in the settings table, and the check a value must pass. Only these
 * rows are ever exported or written by an import.
 */
export const SETTINGS = {
  interest: { row: 'interest', clean: cleanInterest },
  hiddenAccounts: { row: 'hidden_accounts', clean: cleanHiddenAccounts },
  notifications: { row: 'notifications', clean: cleanNotifications },
  backupSchedule: { row: 'backup_schedule', clean: (v: unknown) => oneOf(SCHEDULES, v) },
  onboarding: { row: 'onboarding', clean: cleanOnboarding },
  /** Name of the bank holding the savings account (its id is always `traderepublic`). */
  savingsBank: { row: 'savings_bank', clean: cleanBankName },
  personalBudget: { row: 'personal_budget', clean: cleanPersonalBudget },
} satisfies Record<string, { row: string; clean: (v: unknown) => unknown }>;

export type SettingName = keyof typeof SETTINGS;
export const SETTING_NAMES = Object.keys(SETTINGS) as SettingName[];

/** Builds a new object from the known settings only: unknown keys and invalid values never get through. null when nothing is left. */
export function cleanSettings(raw: unknown): BSettings | null {
  if (!isObj(raw)) return null;
  const entries = SETTING_NAMES.flatMap((name) => {
    const value = SETTINGS[name].clean(raw[name]);
    return value == null ? [] : [[name, value] as const];
  });
  return entries.length ? (Object.fromEntries(entries) as BSettings) : null;
}

export type ValidationResult = { ok: true; file: BackupFile; invalid: InvalidItem[] } | { ok: false; error: 'notJson' | 'notBackup' | 'newerVersion' | 'empty' };

function cleanList<T>(section: keyof BackupData, raw: unknown, clean: (r: unknown) => Cleaned<T>, invalid: InvalidItem[]): T[] {
  if (!Array.isArray(raw)) return [];
  const out: T[] = [];
  raw.forEach((r, index) => {
    const c = clean(r);
    if (c.ok) out.push(c.value);
    else invalid.push({ section, index, reason: c.reason });
  });
  return out;
}

/** Reads the text of a .json backup. Bad entries are dropped (and reported), never repaired or guessed. */
export function validateBackup(jsonText: string): ValidationResult {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'notJson' };
  }
  if (!isObj(raw) || raw.format !== BACKUP_FORMAT || !isObj(raw.data)) return { ok: false, error: 'notBackup' };
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) return { ok: false, error: 'newerVersion' };
  const d = raw.data;
  const invalid: InvalidItem[] = [];
  const data: BackupData = {
    categories: cleanList('categories', d.categories, cleanCategory, invalid),
    transactions: cleanList('transactions', d.transactions, cleanTransaction, invalid),
    snapshots: cleanList('snapshots', d.snapshots, cleanSnapshot, invalid),
    goals: cleanList('goals', d.goals, cleanGoal, invalid),
    budgetItems: cleanList('budgetItems', d.budgetItems, cleanBudgetItem, invalid),
    monthBudgets: cleanList('monthBudgets', d.monthBudgets, cleanMonthBudget, invalid),
    t212History: cleanList('t212History', d.t212History, cleanT212, invalid),
    rules: cleanList('rules', d.rules, cleanRule, invalid),
    monthIncomes: cleanList('monthIncomes', d.monthIncomes, cleanMonthIncome, invalid),
    interestCredits: cleanList('interestCredits', d.interestCredits, cleanInterestCredit, invalid),
    profile: null,
    settings: cleanSettings(d.settings),
  };
  if (isObj(d.profile)) {
    const entries = Object.entries(d.profile).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)) as [string, number][];
    data.profile = Object.fromEntries(entries);
  }
  const total = Object.values(data).reduce<number>((n, v) => n + (Array.isArray(v) ? v.length : v ? 1 : 0), 0);
  if (total === 0 && invalid.length === 0) return { ok: false, error: 'empty' };
  return {
    ok: true,
    invalid,
    file: {
      format: BACKUP_FORMAT,
      version: raw.version,
      appVersion: typeof raw.appVersion === 'string' ? raw.appVersion : undefined,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
      period: isObj(raw.period) ? { from: text(raw.period.from), to: text(raw.period.to) } : null,
      data,
    },
  };
}
