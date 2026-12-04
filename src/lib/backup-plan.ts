// What importing a backup would change. Pure (no I/O); the file has already been validated by backup-format.ts.
import { SETTING_NAMES, type BackupData, type BBudgetItem, type BCategory, type BGoal, type BInterestCredit, type BMonthBudget, type BMonthIncome, type BRule, type BSettings, type BSnapshot, type BT212Day, type BTransaction, type SettingName } from './backup-format';
import { normalize } from './categorize';

export interface SectionPlan<T> {
  create: T[];
  update: { item: T; changes: string[] }[];
  /** Already there (same record) or not worth touching. Never modified. */
  ignore: T[];
}

export interface RestorePlan {
  categories: SectionPlan<BCategory>;
  transactions: SectionPlan<BTransaction>;
  snapshots: SectionPlan<BSnapshot>;
  goals: SectionPlan<BGoal>;
  budgetItems: SectionPlan<BBudgetItem>;
  monthBudgets: SectionPlan<BMonthBudget>;
  t212History: SectionPlan<BT212Day>;
  rules: SectionPlan<BRule>;
  monthIncomes: SectionPlan<BMonthIncome>;
  interestCredits: SectionPlan<BInterestCredit>;
  profile: { changes: string[]; value: Record<string, number> } | null;
  settings: { changes: SettingName[]; value: BSettings } | null;
  /** Transactions/rules/items whose category is in neither the file nor the database: they are restored without a category. */
  unknownCategories: string[];
}

export const SECTIONS = ['categories', 'transactions', 'snapshots', 'goals', 'budgetItems', 'monthBudgets', 't212History', 'rules', 'monthIncomes', 'interestCredits'] as const;
export type SectionName = (typeof SECTIONS)[number];

const empty = <T>(): SectionPlan<T> => ({ create: [], update: [], ignore: [] });
const nameKey = (s: string) => normalize(s);
const nullable = (v: unknown) => (v === '' || v === undefined ? null : v);
const diff = <T extends object>(a: T, b: T, fields: (keyof T)[]) => fields.filter((f) => nullable(a[f]) !== nullable(b[f])) as string[];

export const txKey = (t: Pick<BTransaction, 'date' | 'amount' | 'type' | 'description' | 'account' | 'toAccount'>) =>
  [t.date, t.amount.toFixed(2), t.type, nameKey(t.description), t.account, t.toAccount ?? ''].join('|');
const snapKey = (s: BSnapshot) => [s.date, s.account, s.value.toFixed(2), s.invested.toFixed(2)].join('|');
export const goalKeyOf = (g: { kind: string; name: string }) => `${g.kind}|${nameKey(g.name)}`;
export const itemKeyOf = (i: { kind: string; name: string }) => `${i.kind}|${nameKey(i.name)}`;
const ruleKey = (r: BRule) => [nameKey(r.text), r.account ?? '', r.category].join('|');

const canonicalItems = (items: BBudgetItem[]) =>
  JSON.stringify(
    [...items]
      .map((i) => [i.kind, nameKey(i.name), i.amount.toFixed(2), i.category ?? '', i.account ?? '', i.startMonth ?? '', i.endMonth ?? ''])
      .sort((a, b) => a.join('|').localeCompare(b.join('|'))),
  );

// ---------------------------------------------------------------- matching

/** Counts the keys. The returned function uses one up and says whether there was one, so each record answers for one line. */
export function tally(keys: string[]): (key: string) => boolean {
  const left = new Map<string, number>();
  for (const k of keys) left.set(k, (left.get(k) ?? 0) + 1);
  return (key) => {
    const n = left.get(key) ?? 0;
    if (n > 0) left.set(key, n - 1);
    return n > 0;
  };
}

/** For records unique by key: true when one is already there, counting the earlier lines of the same file. */
function unique<T>(current: T[], keyOf: (item: T) => string): (item: T) => boolean {
  const seen = new Set(current.map(keyOf));
  return (item) => {
    const key = keyOf(item);
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  };
}

/** Records that are only ever added: one that is already there is left alone. */
function addOrIgnore<T>(section: SectionPlan<T>, incoming: T[], isThere: (item: T) => boolean) {
  for (const item of incoming) (isThere(item) ? section.ignore : section.create).push(item);
}

/** Records matched by key and rewritten where the file differs. */
function createOrUpdate<T>(section: SectionPlan<T>, incoming: T[], current: T[], keyOf: (item: T) => string, changesOf: (item: T, have: T) => string[]) {
  const known = new Map(current.map((item) => [keyOf(item), item]));
  for (const item of incoming) {
    const have = known.get(keyOf(item));
    if (!have) {
      section.create.push(item);
      known.set(keyOf(item), item);
      continue;
    }
    const changes = changesOf(item, have);
    if (changes.length) section.update.push({ item, changes });
    else section.ignore.push(item);
  }
}

/** The file's records that will be created or updated, in file order. */
function written<T>(incoming: T[], section: SectionPlan<T>): T[] {
  const ignored = new Set(section.ignore);
  return incoming.filter((item) => !ignored.has(item));
}

/** Categories that records about to be written point to, but that are in neither the file nor the database. */
function missingCategories(plan: RestorePlan, file: BackupData, current: BackupData): string[] {
  const known = new Set([...current.categories, ...file.categories].map((c) => c.ref));
  const used = [
    ...plan.transactions.create.map((t) => t.category),
    ...written(file.budgetItems, plan.budgetItems).map((i) => i.category),
    ...written(file.monthBudgets, plan.monthBudgets).flatMap((m) => m.items.map((i) => i.category)),
    ...plan.rules.create.map((r) => r.category),
  ];
  return [...new Set(used.filter((ref): ref is string => !!ref && !known.has(ref)))];
}

/**
 * What importing `file` into a database that currently holds `current` would do. Rules of the plan:
 * - A record is matched by what identifies it (date+amount+type+description+account for transactions, name+kind for goals, month for month budgets…), never by id.
 * - Identical records are ignored, so importing the same file twice changes nothing. Repeated identical lines are kept only as many times as the database lacks them.
 * - Transactions, snapshots, rules, Trading 212 days and interest credits are only ever created or ignored; an existing one is never overwritten.
 * - Categories, goals, budget lines, month budgets, monthly income, the profile and settings can be updated where the file differs; the preview lists which fields.
 * - Nothing is ever deleted.
 */
export function planRestore(file: BackupData, current: BackupData): RestorePlan {
  const plan: RestorePlan = {
    categories: empty(),
    transactions: empty(),
    snapshots: empty(),
    goals: empty(),
    budgetItems: empty(),
    monthBudgets: empty(),
    t212History: empty(),
    rules: empty(),
    monthIncomes: empty(),
    interestCredits: empty(),
    profile: null,
    settings: null,
    unknownCategories: [],
  };

  createOrUpdate(plan.categories, file.categories, current.categories, (c) => c.ref, (c, have) => {
    const changes = diff(c, have, ['color', 'kind', 'monthlyBudget']);
    // Built-in names are translations of their key, so only custom names are compared.
    if (!c.key && c.name !== have.name) changes.unshift('name');
    return changes;
  });

  // Matched by count, so genuine repeats survive but a re-import adds nothing.
  const haveTx = tally(current.transactions.map(txKey));
  addOrIgnore(plan.transactions, file.transactions, (t) => haveTx(txKey(t)));
  const haveSnapshot = tally(current.snapshots.map(snapKey));
  addOrIgnore(plan.snapshots, file.snapshots, (s) => haveSnapshot(snapKey(s)));

  createOrUpdate(plan.goals, file.goals, current.goals, goalKeyOf, (g, have) => diff(g, have, ['target', 'current', 'monthly', 'targetDate', 'color', 'account']));
  createOrUpdate(plan.budgetItems, file.budgetItems, current.budgetItems, itemKeyOf, (i, have) => diff(i, have, ['amount', 'category', 'account', 'startMonth', 'endMonth']));
  createOrUpdate(plan.monthBudgets, file.monthBudgets, current.monthBudgets, (m) => m.month, (m, have) => {
    const changes = diff(m, have, ['income', 'extraIncome', 'mealCard', 'notes']);
    if (canonicalItems(m.items) !== canonicalItems(have.items)) changes.push('items');
    return changes;
  });

  // Trading 212 days are API records: only missing days are added.
  addOrIgnore(plan.t212History, file.t212History, unique(current.t212History, (d) => d.date));
  addOrIgnore(plan.rules, file.rules, unique(current.rules, ruleKey));

  createOrUpdate(plan.monthIncomes, file.monthIncomes, current.monthIncomes, (m) => m.month, (m, have) =>
    diff(m, have, [
      'normalDays', 'holidayDays', 'salaryPerDay', 'mealPerDay', 'salaryConfirmed', 'mealConfirmed',
      'expectedSalary', 'expectedMeal', 'salaryExpectedDate', 'salaryPaidDate', 'mealExpectedDate', 'mealPaidDate',
    ]),
  );

  // Interest credits are booked once per account and month and never edited.
  addOrIgnore(plan.interestCredits, file.interestCredits, unique(current.interestCredits, (i) => `${i.account}|${i.month}`));

  if (file.settings) {
    const value = file.settings;
    const changes = SETTING_NAMES.filter((k) => value[k] !== undefined && JSON.stringify(value[k]) !== JSON.stringify(current.settings?.[k]));
    if (changes.length) plan.settings = { changes, value };
  }

  if (file.profile) {
    const cur = current.profile ?? {};
    const changes = Object.keys(file.profile).filter((k) => file.profile![k] !== cur[k]);
    if (changes.length) plan.profile = { changes, value: file.profile };
  }

  plan.unknownCategories = missingCategories(plan, file, current);
  return plan;
}

export function planTotals(plan: RestorePlan) {
  let create = 0;
  let update = 0;
  let ignore = 0;
  for (const s of SECTIONS) {
    create += plan[s].create.length;
    update += plan[s].update.length;
    ignore += plan[s].ignore.length;
  }
  if (plan.profile) update += 1;
  if (plan.settings) update += 1;
  return { create, update, ignore };
}
