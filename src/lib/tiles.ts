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

/** Accounts below zero, most negative first: the tiles leave them out, so they are listed beside them and the two add up to net worth. */
export function accountDebts(rows: { id: AccountId; balance: number }[]): { id: AccountId; balance: number }[] {
  return rows.filter((r) => r.balance < 0).sort((a, b) => a.balance - b.balance);
}

/** What the accounts hidden in Settings hold together: net worth still counts them, so the hero names the sum and nothing goes missing. */
export function hiddenBalance(rows: { id: AccountId; balance: number }[], visible: readonly AccountId[]): number {
  return rows.filter((r) => !visible.includes(r.id)).reduce((s, r) => s + r.balance, 0);
}
