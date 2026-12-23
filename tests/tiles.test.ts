import { describe, expect, it } from 'vitest';
import { accountDebts, accountTiles, hiddenBalance } from '@/lib/tiles';

describe('account tiles', () => {
  it('is empty without accounts', () => expect(accountTiles([])).toEqual([]));

  it('drops zero and negative balances', () => {
    expect(
      accountTiles([
        { id: 'ctt', balance: 0 },
        { id: 'revolut', balance: -20 },
      ]),
    ).toEqual([]);
  });

  it('sorts the largest balance first', () => {
    const tiles = accountTiles([
      { id: 'cash', balance: 50 },
      { id: 'ctt', balance: 500 },
      { id: 'revolut', balance: 200 },
    ]);
    expect(tiles.map((t) => t.id)).toEqual(['ctt', 'revolut', 'cash']);
  });

  it('keeps a small account readable beside a large one', () => {
    const tiles = accountTiles([
      { id: 'cash', balance: 1 },
      { id: 'ctt', balance: 10_000 },
    ]);
    expect(tiles[1]).toEqual({ id: 'cash', balance: 1, grow: 0.12 });
  });
});

describe('account debts', () => {
  it('lists only balances below zero, most negative first', () => {
    expect(
      accountDebts([
        { id: 'ctt', balance: 100 },
        { id: 'other', balance: -35 },
        { id: 'cash', balance: 0 },
        { id: 'revolut', balance: -120 },
      ]).map((d) => d.id),
    ).toEqual(['revolut', 'other']);
  });
});

describe('hidden accounts', () => {
  const rows = [
    { id: 'ctt' as const, balance: 500 },
    { id: 'revolut' as const, balance: 200 },
    { id: 'cash' as const, balance: 40 },
    { id: 'other' as const, balance: -35 },
  ];

  it('is zero when every account is shown', () => expect(hiddenBalance(rows, ['ctt', 'revolut', 'cash', 'other'])).toBe(0));

  it('sums what the hidden accounts hold, negatives included', () => expect(hiddenBalance(rows, ['ctt'])).toBe(205));

  it('makes tiles, debts and hidden add up to net worth', () => {
    const visible = ['ctt', 'other'] as const;
    const shown = rows.filter((r) => (visible as readonly string[]).includes(r.id));
    const parts =
      accountTiles(shown).reduce((s, t) => s + t.balance, 0) + accountDebts(shown).reduce((s, d) => s + d.balance, 0) + hiddenBalance(rows, visible);
    expect(parts).toBe(rows.reduce((s, r) => s + r.balance, 0));
  });
});
