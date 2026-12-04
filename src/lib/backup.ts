import 'server-only';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { snapshotUploadsTo } from './uploads';
import { BACKUP_DIR, DATA_DIR, getDb, getSetting, fromCents as e } from './db';
import { BACKUP_FORMAT, BACKUP_VERSION, SETTINGS, SETTING_NAMES, categoryRef, cleanSettings, emptyData, type BackupData, type BackupFile, type BBudgetItem, type BSettings, type SettingName } from './backup-format';
import { getInterestConfig } from './interest-repo';
import { getNotificationPrefs } from './notifications';
import { accountBalances, getOnboarding, getProfile, listBudgetItems, listCategories, listGoalsStored, listMonthBudgets, listMonthIncomes, listSnapshots, listTransactions } from './repo';
import { listRules } from './rules-repo';
import { isBackupName, receiptsFolder, saveSafetyCopy, type BackupExtension } from './safety-copy';
import { ACCOUNT_IDS, type Transaction } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

/** Version from package.json, written into exports so a backup says which release made it. */
export function appVersion(): string | undefined {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')).version;
  } catch {
    return undefined;
  }
}

export interface Period {
  from: string | null;
  to: string | null;
}

const inRange = (date: string, p: Period | null) => !p || ((!p.from || date >= p.from) && (!p.to || date <= p.to));
const monthInRange = (month: string, p: Period | null) => !p || ((!p.from || month >= p.from.slice(0, 7)) && (!p.to || month <= p.to.slice(0, 7)));

/** Stored rows of these settings can be partial, so they are exported through the readers that fill the defaults. */
const COMPLETED: Partial<Record<SettingName, () => unknown>> = { interest: getInterestConfig, notifications: getNotificationPrefs, onboarding: getOnboarding };

/** The preferences the user has saved; one never saved is left out, so importing does not pin today's default. */
function readSettings(): BSettings | null {
  const saved = SETTING_NAMES.flatMap((name) => {
    const stored = getSetting(SETTINGS[name].row);
    return stored == null ? [] : [[name, COMPLETED[name]?.() ?? stored] as const];
  });
  return cleanSettings(Object.fromEntries(saved));
}

/** What `Transaction` does not carry: how far each recurring series got, and a per-file label linking it to its occurrences. */
function recurringFields(exported: Transaction[], period: Period | null) {
  const rows = getDb().prepare('SELECT id, last_generated, parent_id, recurring FROM transactions').all() as Row[];
  const lastGenerated = new Map(rows.map((r) => [r.id as number, r.last_generated as string | null]));
  const roots = new Set(rows.filter((r) => r.recurring && r.parent_id == null).map((r) => r.id as number));
  const included = new Set(exported.map((t) => t.id));
  const labels = new Map<number, string>();
  const labelOf = (root: number) => {
    if (!labels.has(root)) labels.set(root, `s${labels.size + 1}`);
    return labels.get(root)!;
  };
  // Never past the end of the period: the file does not hold the later occurrences, so an import must be able to generate them.
  const progress = (id: number) => {
    const last = lastGenerated.get(id) ?? null;
    return last && period?.to && last > period.to ? period.to : last;
  };
  return new Map(
    exported.map((t) => {
      const parent = t.parentId != null && roots.has(t.parentId) ? t.parentId : null;
      // A generated occurrence marked recurring itself is only linked when its series is in the file too.
      const occurrence = t.recurring && parent != null && included.has(parent);
      const root = roots.has(t.id) ? t.id : !t.recurring || occurrence ? parent : null;
      return [t.id, { lastGenerated: t.recurring ? progress(t.id) : null, series: root == null ? null : labelOf(root), occurrence }];
    }),
  );
}

/** Everything the app holds, in the portable format (optionally limited to a period for dated records). */
export function readBackupData(period: Period | null = null): BackupData {
  const categories = listCategories();
  const refById = new Map(categories.map((cat) => [cat.id, categoryRef(cat)]));
  const ref = (id: number | null) => (id != null ? (refById.get(id) ?? null) : null);
  const data = emptyData();

  data.categories = categories.map((cat) => ({ ref: categoryRef(cat), key: cat.key, name: cat.name, color: cat.color, kind: cat.kind, monthlyBudget: cat.monthlyBudget, builtin: cat.builtin }));
  const transactions = listTransactions()
    .filter((t) => inRange(t.date, period))
    .reverse();
  const recurring = recurringFields(transactions, period);
  data.transactions = transactions.map((t) => ({
      date: t.date,
      amount: t.amount,
      type: t.type,
      description: t.description,
      category: ref(t.categoryId),
      subcategory: t.subcategory,
      account: t.account,
      toAccount: t.toAccount,
      paymentMethod: t.paymentMethod,
      merchant: t.merchant,
      notes: t.notes,
      recurring: t.recurring,
      recurrence: t.recurrence,
      createdAt: t.createdAt ?? null,
      ...recurring.get(t.id)!,
    }));
  data.snapshots = listSnapshots()
    .filter((s) => inRange(s.date, period))
    .map((s) => ({ date: s.date, account: s.account, value: s.value, invested: s.invested, notes: s.notes, createdAt: s.createdAt ?? null }));
  data.goals = listGoalsStored().map((g) => ({ kind: g.kind, name: g.name, target: g.target, current: g.current, monthly: g.monthly, targetDate: g.targetDate, color: g.color, account: g.account }));
  const toItem = (i: { name: string; kind: string; amount: number; categoryId: number | null; account: string | null; startMonth: string | null; endMonth: string | null }): BBudgetItem => ({
    name: i.name,
    kind: i.kind,
    amount: i.amount,
    category: ref(i.categoryId),
    account: i.account,
    startMonth: i.startMonth,
    endMonth: i.endMonth,
  });
  data.budgetItems = listBudgetItems().map(toItem);
  data.monthBudgets = listMonthBudgets()
    .filter((m) => monthInRange(m.month, period))
    .map((m) => ({ month: m.month, income: m.income, extraIncome: m.extraIncome, mealCard: m.mealCard, notes: m.notes, items: m.items.map(toItem) }));
  data.t212History = (getDb().prepare('SELECT * FROM t212_history ORDER BY date').all() as Row[])
    .filter((r) => inRange(r.date, period))
    .map((r) => ({ date: r.date, totalValue: e(r.total_value), invested: e(r.invested), cash: e(r.cash), unrealized: e(r.unrealized), growthPct: r.growth_pct, currency: r.currency }));
  data.rules = listRules().flatMap((r) => {
    const cat = ref(r.categoryId);
    return cat ? [{ text: r.text, account: r.account, category: cat, enabled: r.enabled }] : [];
  });
  data.monthIncomes = listMonthIncomes().filter((m) => monthInRange(m.month, period));
  data.interestCredits = (getDb().prepare('SELECT * FROM interest_credits ORDER BY month, account').all() as Row[])
    .filter((r) => inRange(r.credit_date, period))
    .map((r) => ({
      account: r.account,
      month: r.month,
      creditDate: r.credit_date,
      opening: e(r.opening),
      deposits: e(r.deposits),
      withdrawals: e(r.withdrawals),
      gross: e(r.gross),
      tax: e(r.tax),
      net: e(r.net),
      closing: e(r.closing),
      annualRate: r.annual_rate,
      taxRate: r.tax_rate,
    }));
  data.profile = Object.fromEntries(Object.entries(getProfile()).filter(([, v]) => typeof v === 'number'));
  data.settings = readSettings();
  return data;
}

/** The Trading 212 API key and secret are never part of an export. */
export function buildBackupFile(period: Period | null, appVersion?: string): BackupFile {
  const balances = accountBalances();
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    appVersion,
    exportedAt: new Date().toISOString(),
    period: period && (period.from || period.to) ? period : null,
    accounts: ACCOUNT_IDS.map((id) => ({ id, balance: balances[id].balance })),
    data: readBackupData(period && (period.from || period.to) ? period : null),
  };
}

// ---------------------------------------------------------------- backup now

export interface BackupEntry {
  name: string;
  size: number;
  modified: string;
}

export type BackupKind = 'manual' | 'auto';
const LABEL: Record<BackupKind, string> = { manual: 'backup', auto: 'auto' };

/** A full copy of the database (exact, includes every setting) plus a portable JSON export, both inside the data volume. */
export function createBackupNow(appVersion?: string, kind: BackupKind = 'manual'): { db: string; json: string } {
  const db = saveSafetyCopy(getDb(), BACKUP_DIR, LABEL[kind]);
  const json = db.replace(/\.db$/, '.json');
  fs.writeFileSync(path.join(BACKUP_DIR, json), JSON.stringify(buildBackupFile(null, appVersion), null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    snapshotUploadsTo(receiptsFolder(path.join(BACKUP_DIR, db)));
  } catch {
    // The database copy and JSON are already safe; a receipts problem must not fail the whole backup.
  }
  try { pruneBackups(); } catch { /* pruning is housekeeping; a failure must not fail the backup */ }
  return { db, json };
}

/** Modification time of the newest database copy of this kind, or null. Read from disk, so it survives restarts. */
export function newestBackupMs(kind: BackupKind, dir: string = BACKUP_DIR): number | null {
  if (!fs.existsSync(dir)) return null;
  const times = fs
    .readdirSync(dir)
    .filter((n) => isBackupName(n, 'db') && n.startsWith(`nestfund-${LABEL[kind]}-`))
    .map((n) => fs.statSync(path.join(dir, n)).mtimeMs);
  return times.length ? Math.max(...times) : null;
}

export function listBackups(limit = 12): BackupEntry[] {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((n) => isBackupName(n))
    .map((name) => {
      const st = fs.statSync(path.join(BACKUP_DIR, name));
      return { name, size: st.size, modified: st.mtime.toISOString() };
    })
    .sort((a, b) => b.modified.localeCompare(a.modified))
    .slice(0, limit);
}

export const KEEP_PER_KIND = 10;
export const MIN_PRUNE_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const STAMP_IN_NAME = /-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z/;

/**
 * Deletes old safety copies; returns the names removed. Never touches the newest copies of each kind or anything under 30 days.
 * When a `.db` is removed, the receipts folder next to it (same name with `.db` -> `-uploads`) goes too; orphan folders are left alone.
 */
export function pruneBackups(dir: string = BACKUP_DIR, now: number = Date.now()): string[] {
  if (!fs.existsSync(dir)) return [];
  const kinds = new Map<string, { name: string; mtime: number }[]>();
  for (const name of fs.readdirSync(dir)) {
    if (!isBackupName(name)) continue;
    const kind = name.replace(STAMP_IN_NAME, '');
    const list = kinds.get(kind) ?? [];
    list.push({ name, mtime: fs.statSync(path.join(dir, name)).mtimeMs });
    kinds.set(kind, list);
  }
  const removed: string[] = [];
  for (const list of kinds.values()) {
    list.sort((a, b) => b.mtime - a.mtime);
    for (const f of list.slice(KEEP_PER_KIND)) {
      if (now - f.mtime < MIN_PRUNE_AGE_MS) continue;
      fs.rmSync(path.join(dir, f.name), { force: true });
      if (f.name.endsWith('.db')) fs.rmSync(receiptsFolder(path.join(dir, f.name)), { recursive: true, force: true });
      removed.push(f.name);
    }
  }
  return removed;
}

/**
 * Path of a backup in the data volume, or null. Only the portable .json files are ever downloaded: the .db copies stay
 * inside the volume (they hold the encrypted Trading 212 key).
 */
export function backupPath(name: string, ext: BackupExtension): string | null {
  if (!isBackupName(name, ext)) return null;
  const file = path.join(BACKUP_DIR, name);
  return fs.existsSync(file) ? file : null;
}

// ---------------------------------------------------------------- staged imports

export const STAGE_DIR = path.join(DATA_DIR, 'imports');
const TOKEN = /^[0-9a-f-]{36}$/;

/** Uploads whose layout the app knows, previewed on the backup import page. A bank's own file has its own preview. */
export const FILE_KINDS = ['json', 'csv'] as const;
export type FileKind = (typeof FILE_KINDS)[number];
const STAGED_KINDS = [...FILE_KINDS, 'bank'] as const;
export type StagedKind = (typeof STAGED_KINDS)[number];

/** Keeps the uploaded file on the server so the preview and the confirmation work on exactly the same content. */
export function stageImport(kind: StagedKind, content: string): string {
  fs.mkdirSync(STAGE_DIR, { recursive: true, mode: 0o700 });
  for (const f of fs.readdirSync(STAGE_DIR)) {
    const p = path.join(STAGE_DIR, f);
    if (Date.now() - fs.statSync(p).mtimeMs > 24 * 3600 * 1000) fs.rmSync(p, { force: true });
  }
  const token = crypto.randomUUID();
  fs.writeFileSync(path.join(STAGE_DIR, `${token}.${kind}`), content, { encoding: 'utf8', mode: 0o600 });
  return token;
}

/** The staged upload, if it is one of the kinds the caller can handle. */
export function readStaged<K extends StagedKind>(token: string, kinds: readonly K[]): { kind: K; content: string } | null {
  if (!TOKEN.test(token)) return null;
  for (const kind of kinds) {
    const p = path.join(STAGE_DIR, `${token}.${kind}`);
    if (fs.existsSync(p)) return { kind, content: fs.readFileSync(p, 'utf8') };
  }
  return null;
}

export function discardStaged(token: string) {
  if (!TOKEN.test(token)) return;
  for (const kind of STAGED_KINDS) fs.rmSync(path.join(STAGE_DIR, `${token}.${kind}`), { force: true });
}
