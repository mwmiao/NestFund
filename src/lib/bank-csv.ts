// Reads a bank's own CSV export. Pure (no I/O). No bank layout is assumed: column names only pre-select the mapping,
// which the user confirms. Separate from tx-csv.ts, the app's own format.
import { categoryRef, type BTransaction } from './backup-format';
import { normalize, suggestCategory, type CategoryLike, type HistoryHints, type RuleLike } from './categorize';
import { detectDelimiter, parseCsv } from './csv';
import { isISODate, parseFlexibleDate } from './dates';
import { parseMoney } from './format';
import type { AccountId } from './types';

/** `header` is the 0-based index of the header row; the others are 0-based column indexes (-1 = date/description not chosen). */
export interface BankMapping {
  header: number;
  date: number;
  description: number;
  amount: number | null;
  debit: number | null;
  credit: number | null;
  /** Reverses the sign of a single amount column (card statements list purchases as positive). */
  flip: boolean;
}
/** `row` is the 1-based position among the file's non-blank rows. */
export interface BankRow {
  row: number;
  date: string;
  amount: number /* positive */;
  direction: 'out' | 'in';
  description: string;
}
export interface BankInvalid {
  row: number;
  reason: 'date' | 'amount' | 'description';
}

export const MAX_BANK_ROWS = 2000;
/** How far down the header row is looked for: banks put account details above it. */
export const HEADER_SEARCH_ROWS = 30;

/** UTF-8 when the bytes are valid UTF-8, otherwise Windows-1252 (common in Portuguese bank exports). */
export function decodeStatement(bytes: ArrayBuffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  return text.replace(/^﻿/, '');
}

// Compared after normalize(); the earlier alias wins. Balance columns are deliberately absent.
const ALIASES = {
  date: ['data', 'date', 'data mov', 'data movimento', 'data operacao', 'data lancamento', 'completed date', 'started date', 'booking date'],
  description: ['descricao', 'description', 'descritivo', 'movimento', 'payee', 'details'],
  amount: ['montante', 'valor', 'amount', 'importancia'],
  debit: ['debito', 'debit'],
  credit: ['credito', 'credit'],
};

function guessHeader(cells: string[], header: number): BankMapping | null {
  const names = cells.map((c) => normalize(c));
  const find = (aliases: string[]) => {
    for (const alias of aliases) {
      const i = names.indexOf(alias);
      if (i >= 0) return i;
    }
    return null;
  };
  const date = find(ALIASES.date);
  if (date == null) return null;
  const amount = find(ALIASES.amount);
  const debit = amount == null ? find(ALIASES.debit) : null;
  const credit = amount == null ? find(ALIASES.credit) : null;
  if (amount == null && (debit == null || credit == null)) return null;
  return { header, date, description: find(ALIASES.description) ?? -1, amount, debit, credit, flip: false };
}

export function readBankTable(text: string): { delimiter: string; rows: string[][]; guess: BankMapping | null } {
  for (const delimiter of [';', '\t', ',']) {
    const rows = parseCsv(text, delimiter);
    for (let i = 0; i < Math.min(rows.length, HEADER_SEARCH_ROWS); i++) {
      const guess = guessHeader(rows[i], i);
      if (guess) return { delimiter, rows, guess };
    }
  }
  const delimiter = detectDelimiter(text);
  return { delimiter, rows: parseCsv(text, delimiter), guess: null };
}

/**
 * The mapping chosen in a form (query string or posted fields). A field that is absent keeps the guess;
 * an empty or unreadable one means "no column".
 */
export function readMapping(get: (name: keyof BankMapping) => string | null | undefined, guess: BankMapping | null): BankMapping {
  const column = (name: 'header' | 'date' | 'description' | 'amount' | 'debit' | 'credit'): number | null => {
    const v = get(name);
    if (v == null) return guess?.[name] ?? null;
    return /^\d{1,6}$/.test(v) ? Number(v) : null;
  };
  const flip = get('flip');
  return {
    header: column('header') ?? 0,
    date: column('date') ?? -1,
    description: column('description') ?? -1,
    amount: column('amount'),
    debit: column('debit'),
    credit: column('credit'),
    flip: flip == null ? (guess?.flip ?? false) : flip === '1',
  };
}

/** Enough columns chosen to read rows. */
export const isMapped = (m: BankMapping) => m.date >= 0 && m.description >= 0 && (m.amount != null || m.debit != null || m.credit != null);

function parseBankDate(raw: string): string | null {
  const s = raw.trim().split(/[ T]/, 1)[0];
  const ymd = s.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (!ymd) return parseFlexibleDate(s);
  const iso = `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  return isISODate(iso) ? iso : null;
}

/** Signed amount in euros rounded to cents, or null when unreadable or zero. */
function parseBankAmount(raw: string): number | null {
  const n = parseMoney(
    raw
      .trim()
      .replace(/−/g, '-')
      .replace(/^\+/, '')
      .replace(/EUR$/i, ''),
  );
  if (n == null) return null;
  const rounded = (Math.sign(n) * Math.round(Math.abs(n) * 100)) / 100;
  return rounded === 0 ? null : rounded;
}

function readAmount(cell: (i: number | null) => string, m: BankMapping): { amount: number; direction: 'out' | 'in' } | null {
  if (m.amount != null) {
    const n = parseBankAmount(cell(m.amount));
    return n == null ? null : { amount: Math.abs(n), direction: n < 0 !== m.flip ? 'out' : 'in' };
  }
  const debit = cell(m.debit);
  const credit = cell(m.credit);
  if (!debit === !credit) return null; // both or neither
  const n = parseBankAmount(debit || credit);
  return n == null ? null : { amount: Math.abs(n), direction: debit ? 'out' : 'in' };
}

/** Every row below the header, either readable or reported. Identical rows are all kept: two equal coffees are real. */
export function parseBankRows(rows: string[][], mapping: BankMapping): { rows: BankRow[]; invalid: BankInvalid[] } {
  const out: { rows: BankRow[]; invalid: BankInvalid[] } = { rows: [], invalid: [] };
  for (let i = mapping.header + 1; i < rows.length; i++) {
    const cell = (c: number | null) => (c == null ? '' : (rows[i][c] ?? '').trim());
    const row = i + 1;
    const date = parseBankDate(cell(mapping.date));
    if (!date) {
      out.invalid.push({ row, reason: 'date' });
      continue;
    }
    const amount = readAmount(cell, mapping);
    if (!amount) {
      out.invalid.push({ row, reason: 'amount' });
      continue;
    }
    const description = cell(mapping.description);
    if (!description) {
      out.invalid.push({ row, reason: 'description' });
      continue;
    }
    out.rows.push({ row, date, ...amount, description });
  }
  return out;
}

const duplicateKey = (date: string, amount: number, direction: 'out' | 'in') => `${date}|${amount.toFixed(2)}|${direction}`;

/** Row numbers that look already recorded on this account. Each existing record flags at most one row. */
export function findPossibleDuplicates(parsed: BankRow[], existing: BTransaction[], account: AccountId): Set<number> {
  const have = new Map<string, number>();
  const count = (t: BTransaction, direction: 'out' | 'in') => {
    const k = duplicateKey(t.date, t.amount, direction);
    have.set(k, (have.get(k) ?? 0) + 1);
  };
  for (const t of existing) {
    if (t.account === account) count(t, t.type === 'income' ? 'in' : 'out');
    if (t.type === 'transfer' && t.toAccount === account) count(t, 'in');
  }
  const flagged = new Set<number>();
  for (const r of parsed) {
    const k = duplicateKey(r.date, r.amount, r.direction);
    const n = have.get(k) ?? 0;
    if (n > 0) {
      have.set(k, n - 1);
      flagged.add(r.row);
    }
  }
  return flagged;
}

export interface CategoryContext {
  rules: RuleLike[];
  history: HistoryHints;
  categories: (CategoryLike & { name: string })[];
  savingsBank?: string;
}

/** Category ref for a row. Only the user's own rules apply unless `useHints` also allows history and known names. */
export function categoryFor(row: BankRow, account: AccountId, ctx: CategoryContext, useHints: boolean): string | null {
  const hit = suggestCategory({ description: row.description, merchant: '', account, kind: row.direction === 'in' ? 'income' : 'spending' }, ctx);
  if (!hit || (hit.source !== 'rule' && !useHints)) return null;
  const category = ctx.categories.find((c) => c.id === hit.categoryId);
  return category ? categoryRef(category) : null;
}
