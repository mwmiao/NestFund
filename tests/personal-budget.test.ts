import { describe, expect, it } from 'vitest';
import { budgetLeft, cleanPersonalBudget, hasSpendingPlan, spendingVerdict } from '@/lib/personal-budget';

describe('personal budget', () => {
  it('accepts a positive amount, to the cent', () => {
    expect(cleanPersonalBudget({ amount: 400 })).toEqual({ amount: 400 });
    expect(cleanPersonalBudget({ amount: 12.345, extra: 1 })).toEqual({ amount: 12.35 });
  });

  it('is nothing when never set, hidden or damaged', () => {
    for (const raw of [null, undefined, 400, {}, { amount: 0 }, { amount: -5 }, { amount: '400' }, { amount: Infinity }, { amount: 1e12 }]) {
      expect(cleanPersonalBudget(raw)).toBeNull();
    }
  });

  it('is what remains after everyday spending, negative when over', () => {
    expect(budgetLeft({ amount: 400 }, 150.1)).toBe(249.9);
    expect(budgetLeft({ amount: 400 }, 400)).toBe(0);
    expect(budgetLeft({ amount: 400 }, 412.5)).toBe(-12.5);
    expect(budgetLeft(null, 100)).toBeNull();
  });

  it('counts a plan as a spending plan only when it has a spending line or a category limit', () => {
    const investing = [{ kind: 'etf' }, { kind: 'savings' }];
    expect(hasSpendingPlan(investing, [{ kind: 'expense', monthlyBudget: null }, { kind: 'income', monthlyBudget: 50 }])).toBe(false);
    expect(hasSpendingPlan([...investing, { kind: 'fixed' }], [])).toBe(true);
    expect(hasSpendingPlan(investing, [{ kind: 'expense', monthlyBudget: 120 }])).toBe(true);
  });

  it('judges spending against one limit: the personal budget first, then a plan with spending lines, else none', () => {
    const base = { spent: 1676.74, planSpendable: 500 };
    expect(spendingVerdict({ ...base, budget: { amount: 1500 }, planHasSpending: true })).toEqual({ basis: 'personal', spent: 1676.74, limit: 1500, left: -176.74 });
    expect(spendingVerdict({ ...base, budget: null, planHasSpending: true })).toEqual({ basis: 'plan', spent: 1676.74, limit: 500, left: -1176.74 });
    expect(spendingVerdict({ ...base, budget: null, planHasSpending: false })).toEqual({ basis: 'none', spent: 1676.74 });
  });
});
