import { describe, expect, it } from 'vitest';
import type { BTransaction } from '@/lib/backup-format';
import { decodeStatement, findPossibleDuplicates, parseBankRows, readBankTable, readMapping, type BankRow } from '@/lib/bank-csv';

// All statement data below is invented.
const read = (text: string) => {
  const table = readBankTable(text);
  expect(table.guess).not.toBeNull();
  return table;
};

const tx = (over: Partial<BTransaction>): BTransaction => ({
  date: '2026-11-03',
  amount: 1.2,
  type: 'purchase',
  description: 'x',
  category: null,
  subcategory: null,
  account: 'ctt',
  toAccount: null,
  paymentMethod: 'other',
  merchant: null,
  notes: null,
  recurring: false,
  recurrence: null,
  ...over,
});
const row = (n: number, over: Partial<BankRow> = {}): BankRow => ({ row: n, date: '2026-11-03', amount: 1.2, direction: 'out', description: 'Cafe', ...over });

describe('readBankTable and parseBankRows', () => {
  it('finds the header below a preamble in a semicolon file', () => {
    const r = read('Banco Exemplo\nConta;0000\nPeríodo;novembro\nData Mov.;Descrição;Montante;Saldo\n03-11-2026;Mercearia;-12,50;987,50\n04-11-2026;Ordenado;1.500,00;2.487,50\n');
    expect(r.delimiter).toBe(';');
    expect(r.guess).toEqual({ header: 3, date: 0, description: 1, amount: 2, debit: null, credit: null, flip: false });
    expect(parseBankRows(r.rows, r.guess!).rows).toEqual([
      { row: 5, date: '2026-11-03', amount: 12.5, direction: 'out', description: 'Mercearia' },
      { row: 6, date: '2026-11-04', amount: 1500, direction: 'in', description: 'Ordenado' },
    ]);
  });

  it('reads a comma file with timestamps', () => {
    const table = readBankTable('Type,Started Date,Description,Amount,Balance\nCARD,2026-11-03 14:22:10,Padaria,-3.40,10.00\nTOPUP,2026/11/04T09:00:00,Top up,+20.00 EUR,30.00\n');
    expect(table.delimiter).toBe(',');
    expect(parseBankRows(table.rows, table.guess!).rows).toEqual([
      { row: 2, date: '2026-11-03', amount: 3.4, direction: 'out', description: 'Padaria' },
      { row: 3, date: '2026-11-04', amount: 20, direction: 'in', description: 'Top up' },
    ]);
  });

  it('reads a tab file with a typographic minus', () => {
    const r = read('Date\tPayee\tAmount\n2026-11-03\tShop\t−4,00\n');
    expect(r.delimiter).toBe('\t');
    expect(parseBankRows(r.rows, r.guess!).rows).toEqual([{ row: 2, date: '2026-11-03', amount: 4, direction: 'out', description: 'Shop' }]);
  });

  it('uses debit and credit columns, ignoring their sign', () => {
    const table = readBankTable('Data;Descritivo;Débito;Crédito;Saldo\n03/11/2026;Renda;-400,00;;100,00\n04/11/2026;Reembolso;;25,00;125,00\n05/11/2026;Ambos;1,00;1,00;125,00\n06/11/2026;Nada;;;125,00\n07/11/2026;Zero;0,00;;125,00\n');
    expect(table.guess).toEqual({ header: 0, date: 0, description: 1, amount: null, debit: 2, credit: 3, flip: false });
    const r = parseBankRows(table.rows, table.guess!);
    expect(r.rows.map((x) => [x.amount, x.direction])).toEqual([
      [400, 'out'],
      [25, 'in'],
    ]);
    expect(r.invalid).toEqual([
      { row: 4, reason: 'amount' },
      { row: 5, reason: 'amount' },
      { row: 6, reason: 'amount' },
    ]);
  });

  it('reverses the signs of a single amount column with flip', () => {
    const table = readBankTable('Date,Description,Amount\n2026-11-03,Card purchase,15.00\n2026-11-04,Refund,-5.00\n');
    const r = parseBankRows(table.rows, { ...table.guess!, flip: true });
    expect(r.rows.map((x) => [x.amount, x.direction])).toEqual([
      [15, 'out'],
      [5, 'in'],
    ]);
  });

  it('reports unreadable rows with their row numbers', () => {
    const r = read('Data;Descrição;Valor\n31-02-2026;A;-1,00\n03-11-2026;B;abc\n03-11-2026;;-1,00\n03-11-2026;C;0,00\n03-11-2026;D;-1,00\n');
    expect(parseBankRows(r.rows, r.guess!)).toEqual({
      rows: [{ row: 6, date: '2026-11-03', amount: 1, direction: 'out', description: 'D' }],
      invalid: [
        { row: 2, reason: 'date' },
        { row: 3, reason: 'amount' },
        { row: 4, reason: 'description' },
        { row: 5, reason: 'amount' },
      ],
    });
  });

  it('keeps two identical rows', () => {
    const table = readBankTable('Data;Descrição;Valor\n03-11-2026;Cafe;-1,20\n03-11-2026;Cafe;-1,20\n');
    expect(parseBankRows(table.rows, table.guess!).rows).toHaveLength(2);
  });

  it('makes no guess without a recognisable header', () => {
    const table = readBankTable('Quando;O quê;Quanto\n03-11-2026;Cafe;-1,20\n');
    expect(table.guess).toBeNull();
    expect(table.delimiter).toBe(';');
    expect(table.rows).toHaveLength(2);
  });
});

describe('readMapping', () => {
  const guess = { header: 2, date: 0, description: 1, amount: 2, debit: null, credit: null, flip: false };

  it('keeps the guess for absent fields and lets present ones override it', () => {
    expect(readMapping(() => undefined, guess)).toEqual(guess);
    const chosen: Record<string, string> = { amount: '', debit: '3', credit: '4', flip: '1' };
    expect(readMapping((k) => chosen[k], guess)).toEqual({ ...guess, amount: null, debit: 3, credit: 4, flip: true });
  });

  it('leaves every column unchosen without a guess', () => {
    expect(readMapping(() => null, null)).toEqual({ header: 0, date: -1, description: -1, amount: null, debit: null, credit: null, flip: false });
  });
});

describe('decodeStatement', () => {
  it('falls back to windows-1252 for bytes that are not UTF-8', () => {
    const bytes = new Uint8Array([0x44, 0x65, 0x73, 0x63, 0x72, 0x69, 0xe7, 0xe3, 0x6f]); // "Descrição"
    expect(decodeStatement(bytes.buffer)).toBe('Descrição');
  });

  it('reads UTF-8 and strips the BOM', () => {
    const bytes = new TextEncoder().encode('﻿Descrição');
    expect(decodeStatement(bytes.buffer as ArrayBuffer)).toBe('Descrição');
  });
});

describe('findPossibleDuplicates', () => {
  it('flags one row per existing record', () => {
    expect([...findPossibleDuplicates([row(2), row(3)], [tx({})], 'ctt')]).toEqual([2]);
  });

  it('matches only the same date, amount, direction and account', () => {
    const parsed = [row(2)];
    for (const other of [tx({ date: '2026-11-04' }), tx({ amount: 1.21 }), tx({ type: 'income' }), tx({ account: 'revolut' })]) {
      expect(findPossibleDuplicates(parsed, [other], 'ctt').size).toBe(0);
    }
  });

  it('counts a transfer on both of its sides', () => {
    const transfer = tx({ type: 'transfer', toAccount: 'revolut' });
    expect(findPossibleDuplicates([row(2)], [transfer], 'ctt').size).toBe(1);
    expect(findPossibleDuplicates([row(2, { direction: 'in' })], [transfer], 'ctt').size).toBe(0);
    expect(findPossibleDuplicates([row(2, { direction: 'in' })], [transfer], 'revolut').size).toBe(1);
    expect(findPossibleDuplicates([row(2)], [transfer], 'revolut').size).toBe(0);
  });
});
