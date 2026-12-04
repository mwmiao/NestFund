import { describe, expect, it } from 'vitest';
import { planBalanceUpdates, type CurrentBalance } from '@/lib/balance-update';
import { ACCOUNT_IDS, type AccountId } from '@/lib/types';

const current = (patch: Partial<Record<AccountId, CurrentBalance>> = {}) =>
  ({
    ...Object.fromEntries(ACCOUNT_IDS.map((a) => [a, { balance: 100, invested: 100, since: '2026-11-01' }])),
    trading212: { balance: 5000, invested: 4000, since: '2026-11-01' },
    ...patch,
  }) as Record<AccountId, CurrentBalance>;

describe('planBalanceUpdates', () => {
  it('skips a field left blank', () => {
    const plan = planBalanceUpdates(
      [
        { account: 'ctt', value: ' 12,50 ' },
        { account: 'revolut', value: '   ' },
        { account: 'trading212', value: '', invested: ' ' },
      ],
      current(),
    );
    expect(plan).toEqual({ ok: true, snapshots: [{ account: 'ctt', value: 12.5, invested: 12.5 }] });
  });

  it.each([
    ['a balance', { account: 'revolut' as const, value: 'abc' }],
    ['a Trading 212 invested amount', { account: 'trading212' as const, value: '', invested: '1,2,3' }],
  ])('refuses the whole request when %s cannot be read', (_label, bad) => {
    expect(planBalanceUpdates([{ account: 'ctt', value: '10' }, bad], current())).toEqual({ ok: false, error: 'amount' });
  });

  it('keeps the Trading 212 cost basis when the invested field is blank', () => {
    expect(planBalanceUpdates([{ account: 'trading212', value: '5200', invested: '' }], current())).toEqual({
      ok: true,
      snapshots: [{ account: 'trading212', value: 5200, invested: 4000 }],
    });
  });

  it('keeps the Trading 212 balance when only the invested amount is typed, read as a positive number', () => {
    expect(planBalanceUpdates([{ account: 'trading212', value: '', invested: '-4500' }], current())).toEqual({
      ok: true,
      snapshots: [{ account: 'trading212', value: 5000, invested: 4500 }],
    });
  });

  it('takes the balance as the invested amount when Trading 212 has no check-in yet', () => {
    const none = current({ trading212: { balance: 0, invested: 0, since: null } });
    expect(planBalanceUpdates([{ account: 'trading212', value: '300' }], none)).toEqual({
      ok: true,
      snapshots: [{ account: 'trading212', value: 300, invested: 300 }],
    });
  });

  it('ignores a typed invested amount on other accounts', () => {
    expect(planBalanceUpdates([{ account: 'ctt', value: '50', invested: '999' }], current())).toEqual({
      ok: true,
      snapshots: [{ account: 'ctt', value: 50, invested: 50 }],
    });
    expect(planBalanceUpdates([{ account: 'ctt', value: '', invested: '999' }], current())).toEqual({ ok: false, error: 'none' });
  });

  it('says when there is nothing to save', () => {
    expect(planBalanceUpdates([{ account: 'ctt', value: '' }], current())).toEqual({ ok: false, error: 'none' });
    expect(planBalanceUpdates([], current())).toEqual({ ok: false, error: 'none' });
  });

  it("reads '1.500' as one thousand five hundred", () => {
    expect(planBalanceUpdates([{ account: 'ctt', value: '1.500' }], current())).toEqual({
      ok: true,
      snapshots: [{ account: 'ctt', value: 1500, invested: 1500 }],
    });
  });

  it('accepts a negative balance', () => {
    expect(planBalanceUpdates([{ account: 'ctt', value: '-25,40' }], current())).toEqual({
      ok: true,
      snapshots: [{ account: 'ctt', value: -25.4, invested: -25.4 }],
    });
  });
});
