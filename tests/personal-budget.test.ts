import { describe, expect, it } from 'vitest';
import { budgetLeft, cleanPersonalBudget } from '@/lib/personal-budget';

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
});
