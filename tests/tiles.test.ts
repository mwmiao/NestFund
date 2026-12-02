import { describe, expect, it } from 'vitest';
import { accountTiles } from '@/lib/tiles';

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
