'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { LOCALE_COOKIE, isLocale } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { UPLOADS_DIR } from '@/lib/db';
import { planBalanceUpdates } from '@/lib/balance-update';
import { etfSummary } from '@/lib/portfolio';
import { PALETTE_COOKIE, asPalette } from '@/lib/palettes';
import { currentMonth, isISODate, isMonth, todayISO } from '@/lib/dates';
import { expectedPayDate } from '@/lib/payday';
import { parseDecimal, parseMoney } from '@/lib/format';
import { tooMany } from '@/lib/rate-limit';
import { moveUploadsTo } from '@/lib/uploads';
import * as repo from '@/lib/repo';
import { resetErrorUrl } from '@/lib/reset-error';
import { MAX_TEXT, clampText, safeLocalPath } from '@/lib/security';
import { addAnotherUrl } from '@/lib/tx-again';
import { transferNeedsDestination, txFormErrorUrl, type TxFormError } from '@/lib/tx-form-error';
import { connectT212, disconnectT212, getT212Status, pollT212, syncT212 } from '@/lib/t212';
import type { PollResult } from '@/lib/t212-polling';
import {
  ACCOUNT_IDS,
  BUDGET_ITEM_KINDS,
  CATEGORY_KINDS,
  GOAL_KINDS,
  PAYMENT_METHODS,
  RECURRENCES,
  TX_TYPES,
  type AccountId,
  type BudgetItemKind,
  type CategoryKind,
  type GoalKind,
  type PaymentMethod,
  type Recurrence,
  type TxType,
} from '@/lib/types';

const ONE_YEAR = 60 * 60 * 24 * 365;

// ---------------------------------------------------------------- form helpers

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};
const optStr = (fd: FormData, k: string) => str(fd, k) || null;
/** Free text with a length cap, so a single field can never hold megabytes. */
const text = (fd: FormData, k: string, max: number) => clampText(str(fd, k), max);
const optText = (fd: FormData, k: string, max: number) => text(fd, k, max) || null;
/** A category id that really exists (otherwise null), so a forged id can never reach the database. */
const existingCategoryId = (fd: FormData, k: string) => {
  const id = optId(fd, k);
  return id && repo.listCategories().some((c) => c.id === id) ? id : null;
};
const num = (fd: FormData, k: string, fallback = 0) => parseMoney(str(fd, k)) ?? fallback;
const optNum = (fd: FormData, k: string) => parseMoney(str(fd, k));
const optId = (fd: FormData, k: string) => {
  const n = Number(str(fd, k));
  return Number.isInteger(n) && n > 0 ? n : null;
};
const oneOf = <T extends string>(list: readonly T[], v: string, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const optMonth = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return isMonth(v) ? v : null;
};
const optAccount = (fd: FormData, k: string): AccountId | null => (ACCOUNT_IDS.includes(str(fd, k) as AccountId) ? (str(fd, k) as AccountId) : null);
const color = (fd: FormData) => (/^#[0-9a-fA-F]{6}$/.test(str(fd, 'color')) ? str(fd, 'color') : '#71717a');

/** Only allow redirecting back to a local path. */
const safeBack = (fd: FormData, fallback: string) => safeLocalPath(str(fd, 'back'), fallback);

const withParam = (url: string, key: string, value: string) => `${url}${url.includes('?') ? '&' : '?'}${key}=${value}`;

function refresh() {
  revalidatePath('/', 'layout');
}

// ---------------------------------------------------------------- preferences

export async function setLocaleAction(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' });
  refresh();
}

export async function setThemeAction(theme: string) {
  (await cookies()).set('theme', theme === 'light' ? 'light' : 'dark', { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' });
  refresh();
}

export async function setPaletteAction(palette: string) {
  (await cookies()).set(PALETTE_COOKIE, asPalette(palette), { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' });
  refresh();
}

// ---------------------------------------------------------------- transactions

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ATTACHMENT_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.heic']);
// The browser-reported type is not trusted on its own: the file name must also end in a known receipt/invoice extension.
const isAllowedAttachment = (file: File) =>
  file.size > 0 &&
  file.size <= MAX_ATTACHMENT_BYTES &&
  (file.type.startsWith('image/') || file.type === 'application/pdf') &&
  file.type !== 'image/svg+xml' &&
  ATTACHMENT_EXTENSIONS.has(path.extname(file.name).toLowerCase());

async function storeAttachment(file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
  const stored = `${crypto.randomUUID()}-${safeName}`;
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOADS_DIR, stored), Buffer.from(await file.arrayBuffer()));
  return stored;
}

async function removeAttachment(name: string | null) {
  if (!name) return;
  await fs.unlink(path.join(UPLOADS_DIR, path.basename(name))).catch(() => undefined);
}

export async function saveTransactionAction(fd: FormData) {
  const id = optId(fd, 'id');
  const existing = id ? repo.getTransaction(id) : null;
  // Back to the form with a message; when editing, the form keeps knowing which page it was opened from.
  const formError = (error: TxFormError) => {
    const url = txFormErrorUrl(id, error);
    return id && str(fd, 'back') ? `${url}&from=${encodeURIComponent(safeBack(fd, '/transactions'))}` : url;
  };
  const amount = Math.abs(num(fd, 'amount'));
  const description = text(fd, 'description', MAX_TEXT.description);
  // An amount that cannot be read (or is zero) goes back to the form with a message instead of vanishing silently.
  if (!amount) redirect(formError('amount'));
  if (!description) redirect(safeBack(fd, '/transactions'));
  const date = str(fd, 'date');
  // A date that is not a real calendar day goes back to the form instead of being saved under today.
  if (!isISODate(date)) redirect(formError('date'));

  const recurring = str(fd, 'recurring') === '1';
  const type = oneOf<TxType>(TX_TYPES, str(fd, 'type'), 'purchase');
  const account = optAccount(fd, 'account') ?? 'ctt';
  const toAccount = type === 'transfer' ? optAccount(fd, 'toAccount') : null;
  // A transfer needs a different destination; otherwise fall back to the form so the user can fix it.
  if (transferNeedsDestination(type, account, toAccount)) redirect(formError('transfer'));
  const previousAttachment = existing?.attachment ?? null;
  let attachment = previousAttachment;
  if (str(fd, 'removeAttachment') === '1') attachment = null;
  const upload = fd.get('attachment');
  const newFile = upload instanceof File && isAllowedAttachment(upload) ? upload : null;
  if (newFile) attachment = await storeAttachment(newFile);

  try {
    repo.upsertTransaction({
      id: id ?? undefined,
      date,
      amount,
      type,
      description,
      categoryId: existingCategoryId(fd, 'categoryId'),
      subcategory: optText(fd, 'subcategory', MAX_TEXT.subcategory),
      account,
      toAccount,
      paymentMethod: oneOf<PaymentMethod>(PAYMENT_METHODS, str(fd, 'paymentMethod'), type === 'transfer' ? 'transfer' : 'card'),
      merchant: optText(fd, 'merchant', MAX_TEXT.merchant),
      notes: optText(fd, 'notes', MAX_TEXT.notes),
      attachment,
      recurring,
      recurrence: recurring ? oneOf<Recurrence>(RECURRENCES, str(fd, 'recurrence'), 'monthly') : null,
    });
  } catch (err) {
    // The row was not saved: do not leave the new upload behind, and keep the old receipt.
    if (newFile) await removeAttachment(attachment);
    throw err;
  }
  // Only now is the old receipt unreferenced.
  if (previousAttachment && previousAttachment !== attachment) await removeAttachment(previousAttachment);
  repo.materializeRecurring();
  refresh();
  // "Save + new" (new transactions only): straight back to an empty form that keeps the kind and the date.
  if (!id && str(fd, 'again') === '1') redirect(addAnotherUrl({ type, date }, Date.now()));
  redirect(withParam(safeBack(fd, '/transactions'), 'saved', '1'));
}

export async function deleteTransactionAction(fd: FormData) {
  const id = optId(fd, 'id');
  if (id) await removeAttachment(repo.deleteTransaction(id));
  refresh();
  redirect(withParam(safeBack(fd, '/transactions'), 'deleted', '1'));
}

// ---------------------------------------------------------------- categories

export async function saveCategoryAction(fd: FormData) {
  const name = text(fd, 'name', MAX_TEXT.name);
  if (!name) return;
  repo.upsertCategory({
    id: optId(fd, 'id') ?? undefined,
    // An unchanged (translated) name keeps the stored name, so built-in categories stay translatable.
    name: name === str(fd, 'displayName') ? null : name,
    color: color(fd),
    kind: oneOf<CategoryKind>(CATEGORY_KINDS, str(fd, 'kind'), 'expense'),
    monthlyBudget: optNum(fd, 'monthlyBudget'),
  });
  refresh();
}

export async function deleteCategoryAction(fd: FormData) {
  const id = optId(fd, 'id');
  if (id) repo.deleteCategory(id);
  refresh();
}

// ---------------------------------------------------------------- budget

export async function saveBudgetItemAction(fd: FormData) {
  const name = text(fd, 'name', MAX_TEXT.name);
  if (!name) return;
  // An amount that cannot be read is not saved as 0 (the field already blocks it in the browser).
  const amount = optNum(fd, 'amount');
  if (amount == null) return;
  const startMonth = optMonth(fd, 'startMonth');
  let endMonth = optMonth(fd, 'endMonth');
  if (startMonth && endMonth && endMonth < startMonth) endMonth = startMonth;
  repo.upsertBudgetItem({
    id: optId(fd, 'id') ?? undefined,
    name,
    kind: oneOf<BudgetItemKind>(BUDGET_ITEM_KINDS, str(fd, 'kind'), 'fixed'),
    amount: Math.abs(amount),
    categoryId: existingCategoryId(fd, 'categoryId'),
    account: optAccount(fd, 'account'),
    startMonth,
    endMonth,
  });
  refresh();
}

export async function deleteBudgetItemAction(fd: FormData) {
  const id = optId(fd, 'id');
  if (id) repo.deleteBudgetItem(id);
  refresh();
}

export async function saveMonthIncomeAction(fd: FormData) {
  const month = optMonth(fd, 'month');
  if (!month) return;
  const profile = repo.getProfile();
  const date = (k: string) => (isISODate(str(fd, k)) ? str(fd, k) : null);
  const days = (k: string) => Math.min(Math.max(parseDecimal(str(fd, k)) ?? 0, 0), 31);
  const rate = (k: string) => {
    const v = optNum(fd, k);
    return v == null || v < 0 ? null : v;
  };
  const salaryConfirmed = fd.get('salaryConfirmed') != null;
  const mealConfirmed = fd.get('mealConfirmed') != null;
  repo.saveMonthIncome(month, {
    salary: Math.max(num(fd, 'salary'), 0),
    meal: Math.max(num(fd, 'meal'), 0),
    extraIncome: Math.max(num(fd, 'extraIncome'), 0),
    normalDays: days('normalDays'),
    holidayDays: days('holidayDays'),
    salaryPerDay: rate('salaryPerDay'),
    mealPerDay: rate('mealPerDay'),
    salaryConfirmed,
    mealConfirmed,
    // Confirmed without a date: the expected date is recorded as the effective one (it can be corrected later).
    salaryPaidDate: date('salaryPaidDate') ?? (salaryConfirmed ? expectedPayDate(month, profile.salaryPayDay).date : null),
    mealPaidDate: date('mealPaidDate') ?? (mealConfirmed ? expectedPayDate(month, profile.mealPayDay).date : null),
    notes: optText(fd, 'notes', MAX_TEXT.notes),
  });
  refresh();
}

const payDay = (fd: FormData, k: string, fallback: number) => Math.min(Math.max(Math.round(num(fd, k, fallback)), 1), 31);

export async function saveProfileAction(fd: FormData) {
  const current = repo.getProfile();
  repo.saveProfile({
    ...current,
    salaryPayDay: payDay(fd, 'salaryPayDay', current.salaryPayDay),
    mealPayDay: payDay(fd, 'mealPayDay', current.mealPayDay),
    transportAllowance: num(fd, 'transportAllowance', current.transportAllowance),
    annualBonus: num(fd, 'annualBonus', current.annualBonus),
  });
  refresh();
}

// ---------------------------------------------------------------- goals

export async function saveGoalAction(fd: FormData) {
  const name = text(fd, 'name', MAX_TEXT.name);
  if (!name) return;
  const target = optNum(fd, 'target');
  if (target == null) return;
  const id = optId(fd, 'id');
  // Linked goals don't send a manual amount: keep the stored one instead of overwriting it with 0.
  const stored = id ? repo.listGoalsStored().find((g) => g.id === id) : undefined;
  repo.upsertGoal({
    id: id ?? undefined,
    kind: oneOf<GoalKind>(GOAL_KINDS, str(fd, 'kind'), 'custom'),
    name,
    target: Math.abs(target),
    current: fd.has('current') ? num(fd, 'current') : (stored?.current ?? 0),
    monthly: Math.abs(num(fd, 'monthly')),
    targetDate: optMonth(fd, 'targetDate'),
    color: color(fd),
    account: optAccount(fd, 'account'),
  });
  refresh();
}

export async function deleteGoalAction(fd: FormData) {
  const id = optId(fd, 'id');
  if (id) repo.deleteGoal(id);
  refresh();
}

// ---------------------------------------------------------------- portfolio

export async function saveSnapshotAction(fd: FormData) {
  const account = optAccount(fd, 'account') ?? 'trading212';
  const value = optNum(fd, 'value');
  if (value == null) return;
  const date = str(fd, 'date');
  repo.addSnapshot({
    date: isISODate(date) ? date : todayISO(),
    account,
    value,
    // Only Trading 212 has a cost basis different from its balance.
    invested: account === 'trading212' ? (optNum(fd, 'invested') ?? value) : value,
    notes: optText(fd, 'notes', MAX_TEXT.notes),
  });
  refresh();
  const back = safeBack(fd, '');
  if (back) redirect(back);
}

export async function deleteSnapshotAction(fd: FormData) {
  const id = optId(fd, 'id');
  if (id) repo.deleteSnapshot(id);
  refresh();
}

/** The "update all balances" screen: one check-in dated today for every account whose field was filled in. */
export async function saveAllBalancesAction(fd: FormData) {
  const balances = repo.accountBalances();
  const t212 = getT212Status();
  // Same test as the dashboard: a balance kept by the Trading 212 API is never typed by hand.
  const apiSynced = t212.connected && etfSummary(balances.trading212, t212).source === 'api';
  const accounts = repo.visibleAccounts().filter((a) => !(a === 'trading212' && apiSynced));
  const plan = planBalanceUpdates(
    accounts.map((account) => ({ account, value: str(fd, `value_${account}`), invested: str(fd, `invested_${account}`) })),
    balances,
  );
  if (!plan.ok) redirect(`/balances?error=${plan.error}`);
  const date = todayISO();
  repo.addSnapshots(plan.snapshots.map((s) => ({ ...s, date, notes: null })));
  refresh();
  redirect('/?saved=1');
}

// ---------------------------------------------------------------- personal budget

/** Sets the monthly everyday-spending budget shown on the dashboard, or hides it (`hide`). */
export async function savePersonalBudgetAction(fd: FormData) {
  const back = safeBack(fd, '/');
  const amount = optNum(fd, 'amount');
  // An unreadable or zero amount changes nothing, and the form says why next to the field.
  if (amount == null || amount < 0.01) redirect(`${withParam(back, 'budgetError', 'amount')}#personal-budget`);
  repo.savePersonalBudget({ amount });
  refresh();
  redirect(withParam(back, 'saved', '1'));
}

/** Removes the personal budget (after a confirm in the page), so the verdict falls back to the plan or to none. */
export async function removePersonalBudgetAction(fd: FormData) {
  const back = safeBack(fd, '/');
  repo.savePersonalBudget(null);
  refresh();
  redirect(withParam(back, 'saved', '1'));
}

// ---------------------------------------------------------------- onboarding (fresh start)

const nextStep = (step: repo.OnboardingStep) => {
  const i = repo.ONBOARDING_STEPS.indexOf(step);
  return i < repo.ONBOARDING_STEPS.length - 1 ? `/setup?step=${repo.ONBOARDING_STEPS[i + 1]}` : '/setup?step=done';
};

export async function setupBalancesAction(fd: FormData) {
  const date = todayISO();
  for (const account of ['ctt', 'revolut', 'trading212', 'traderepublic', 'meal_card'] as const) {
    const value = optNum(fd, account);
    if (value == null) continue;
    const invested = account === 'trading212' ? (optNum(fd, 'trading212_invested') ?? value) : value;
    repo.addSnapshot({ date, account, value, invested, notes: null });
  }
  repo.updateOnboarding({ complete: 'balances' });
  refresh();
  redirect(nextStep('balances'));
}

export async function setupIncomeAction(fd: FormData) {
  // Income belongs to a month: this step records the current one, and nothing is assumed for other months.
  const month = currentMonth();
  const salary = optNum(fd, 'salary');
  const meal = optNum(fd, 'mealCard');
  if (salary != null || meal != null) {
    const prev = repo.getMonthIncome(month);
    const budget = repo.ensureMonthBudget(month);
    repo.saveMonthIncome(month, {
      salary: Math.max(salary ?? budget.income, 0),
      meal: Math.max(meal ?? budget.mealCard, 0),
      extraIncome: budget.extraIncome,
      normalDays: prev?.normalDays ?? 0,
      holidayDays: prev?.holidayDays ?? 0,
      salaryPerDay: prev?.salaryPerDay ?? null,
      mealPerDay: prev?.mealPerDay ?? null,
      salaryConfirmed: prev?.salaryConfirmed ?? false,
      mealConfirmed: prev?.mealConfirmed ?? false,
      salaryPaidDate: prev?.salaryPaidDate ?? null,
      mealPaidDate: prev?.mealPaidDate ?? null,
      notes: budget.notes,
    });
  }
  repo.updateOnboarding({ complete: 'income' });
  refresh();
  redirect(nextStep('income'));
}

export async function setupFixedAction(fd: FormData) {
  const names = fd.getAll('name').map((v) => clampText(String(v), MAX_TEXT.name)).slice(0, 50);
  const validCategories = new Set(repo.listCategories().map((c) => c.id));
  const amounts = fd.getAll('amount').map(String);
  const accounts = fd.getAll('account').map(String);
  const categoryIds = fd.getAll('categoryId').map((v) => Number(v));
  names.forEach((raw, i) => {
    const name = raw.trim();
    const amount = parseMoney(amounts[i] ?? '');
    if (!name || amount == null || amount <= 0) return;
    repo.upsertBudgetItem({
      name,
      kind: 'fixed',
      amount,
      categoryId: validCategories.has(categoryIds[i]) ? categoryIds[i] : null,
      account: ACCOUNT_IDS.includes(accounts[i] as AccountId) ? (accounts[i] as AccountId) : 'ctt',
      startMonth: null,
      endMonth: null,
    });
  });
  repo.updateOnboarding({ complete: 'fixed' });
  refresh();
  redirect(nextStep('fixed'));
}

export async function setupGoalsAction(fd: FormData) {
  const existing = repo.listGoals();
  const { t } = await getI18n();
  const goals = [
    { kind: 'emergency' as const, name: t('goals.kinds.emergency'), color: '#4482a7', prefix: 'emergency' },
    { kind: 'house' as const, name: t('goals.kinds.house'), color: '#9467c1', prefix: 'house' },
  ];
  for (const g of goals) {
    const target = optNum(fd, `${g.prefix}Target`);
    if (target == null || target <= 0) continue;
    const current = existing.find((x) => x.kind === g.kind);
    repo.upsertGoal({
      id: current?.id,
      kind: g.kind,
      name: current?.name ?? g.name,
      target,
      current: 0,
      monthly: Math.abs(optNum(fd, `${g.prefix}Monthly`) ?? current?.monthly ?? 0),
      targetDate: optMonth(fd, `${g.prefix}Date`) ?? current?.targetDate ?? null,
      color: current?.color ?? g.color,
      // Both goals follow the savings account balance.
      account: 'traderepublic',
    });
  }
  repo.updateOnboarding({ complete: 'goals' });
  refresh();
  redirect(nextStep('goals'));
}

export async function saveAccountVisibilityAction(fd: FormData) {
  const shown = new Set(fd.getAll('show').map(String));
  // At least one account must stay visible.
  if (!ACCOUNT_IDS.some((a) => shown.has(a))) redirect('/settings?accounts=none#accounts');
  repo.saveHiddenAccounts(ACCOUNT_IDS.filter((a) => !shown.has(a)));
  refresh();
  redirect('/settings?accounts=saved#accounts');
}

export async function dismissOnboardingAction() {
  repo.updateOnboarding({ dismissed: true });
  refresh();
  redirect('/');
}

export async function resetDataAction(fd: FormData) {
  if (str(fd, 'confirm') !== '1') redirect(resetErrorUrl('confirm'));
  // Each reset writes a full safety copy first, so this limit only guards against a stuck loop.
  if (await tooMany('reset-data', 10, 60 * 60 * 1000)) redirect(resetErrorUrl('rate'));
  const safetyCopy = repo.resetData();
  // Receipts are moved next to the safety copy (not deleted), so restoring the .db plus moving the folder back is a full undo.
  moveUploadsTo(safetyCopy.replace(/\.db$/, '-uploads'));
  refresh();
  redirect(`/setup?reset=1&copy=${encodeURIComponent(path.basename(safetyCopy))}`);
}

// ---------------------------------------------------------------- Trading 212 (read-only API)

export type T212ActionState = { ok: boolean; code?: string } | null;

export async function connectT212Action(_prev: T212ActionState, fd: FormData): Promise<T212ActionState> {
  // Attempts to validate a key are limited, so the form cannot be used to hammer the Trading 212 API.
  if (await tooMany('connect-t212', 5, 10 * 60 * 1000)) return { ok: false, code: 'too_soon' };
  const apiKey = clampText(str(fd, 'apiKey'), 300);
  const apiSecret = clampText(str(fd, 'apiSecret'), 300);
  if (!apiKey) return { ok: false, code: 'missing_key' };
  const result = await connectT212({ env: str(fd, 'env') === 'demo' ? 'demo' : 'live', apiKey, apiSecret: apiSecret || undefined });
  refresh();
  return result.ok ? { ok: true } : { ok: false, code: result.code };
}

export async function syncT212Action(_prev: T212ActionState): Promise<T212ActionState> {
  const result = await syncT212({ force: true });
  refresh();
  return result.ok ? { ok: true } : { ok: false, code: result.code };
}

export async function disconnectT212Action() {
  disconnectT212();
  refresh();
}

/** Adaptive polling from the dashboard / portfolio (no page refresh here: the client refreshes only when values changed). */
export async function pollT212Action(manual = false): Promise<PollResult> {
  return pollT212({ manual: manual === true });
}
