import { parseMoney } from './format';
import type { AccountId } from './types';

export interface BalanceField {
  account: AccountId;
  value: string;
  invested?: string;
}

export interface CurrentBalance {
  balance: number;
  invested: number;
  since: string | null;
}

export type BalancePlan =
  | { ok: true; snapshots: { account: AccountId; value: number; invested: number }[] }
  | { ok: false; error: 'amount' | 'none' };

/**
 * Turns the "update all balances" fields into the check-ins to save. Blank fields leave their account alone; one amount that
 * cannot be read refuses the whole request, so nothing is half saved.
 */
export function planBalanceUpdates(fields: BalanceField[], current: Record<AccountId, CurrentBalance>): BalancePlan {
  const snapshots: { account: AccountId; value: number; invested: number }[] = [];
  for (const field of fields) {
    // Only Trading 212 has a cost basis different from its balance: elsewhere a typed "invested" is ignored.
    const hasCostBasis = field.account === 'trading212';
    const valueText = field.value.trim();
    const investedText = hasCostBasis ? (field.invested ?? '').trim() : '';
    if (!valueText && !investedText) continue;
    const typedValue = valueText ? parseMoney(valueText) : null;
    const typedInvested = investedText ? parseMoney(investedText) : null;
    if ((valueText && typedValue == null) || (investedText && typedInvested == null)) return { ok: false, error: 'amount' };

    const now = current[field.account];
    const value = typedValue ?? now.balance;
    let invested = value;
    if (hasCostBasis) {
      // A blank invested field must not overwrite the cost basis already recorded.
      if (typedInvested != null) invested = Math.abs(typedInvested);
      else if (now.since) invested = now.invested;
    }
    snapshots.push({ account: field.account, value, invested });
  }
  return snapshots.length ? { ok: true, snapshots } : { ok: false, error: 'none' };
}
