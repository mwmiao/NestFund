import type { AccountId } from '@/lib/types';

export interface Tile {
  id: AccountId;
  balance: number;
  grow: number;
}

/** Positive balances, largest first. `grow` is the share of the shown total, never below 0.12 so small accounts stay readable. */
export function accountTiles(rows: { id: AccountId; balance: number }[]): Tile[] {
  const shown = rows.filter((r) => r.balance > 0).sort((a, b) => b.balance - a.balance);
  const total = shown.reduce((s, r) => s + r.balance, 0);
  return shown.map((r) => ({ ...r, grow: Math.max(r.balance / total, 0.12) }));
}
