// The monthly budget the user sets for everyday spending. Pure, so it is covered by tests.
import { round2 } from './format';

export interface PersonalBudget {
  /** Euros per month. */
  amount: number;
}

/** A stored or imported value, or null when it is not a usable budget (never set, hidden, or damaged). */
export function cleanPersonalBudget(raw: unknown): PersonalBudget | null {
  const amount = typeof raw === 'object' && raw !== null ? (raw as { amount?: unknown }).amount : undefined;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0.01 || amount >= 1e12) return null;
  return { amount: round2(amount) };
}

/**
 * What is left of the budget after the month's everyday spending (`MonthSummary.variableSpent`), negative when over.
 * null without a budget.
 */
export const budgetLeft = (budget: PersonalBudget | null, spent: number): number | null => (budget ? round2(budget.amount - spent) : null);
