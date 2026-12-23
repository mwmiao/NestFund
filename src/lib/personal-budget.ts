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

/**
 * Whether the month's plan says anything about spending: a line other than ETF or savings, or a category limit.
 * A plan of only investing and saving gives nothing to measure spending against.
 */
export function hasSpendingPlan(items: { kind: string }[], categories: { kind: string; monthlyBudget?: number | null }[]): boolean {
  return items.some((i) => i.kind !== 'etf' && i.kind !== 'savings') || categories.some((c) => c.kind === 'expense' && (c.monthlyBudget ?? 0) > 0);
}

/**
 * The one limit everyday spending is judged against, shown the same way on the dashboard and the Budget page:
 * the personal budget when there is one, otherwise the plan's spending money when the plan has spending lines,
 * otherwise nothing (spending is shown without a verdict).
 */
export type SpendingVerdict = { basis: 'personal' | 'plan'; spent: number; limit: number; left: number } | { basis: 'none'; spent: number };

export function spendingVerdict(input: { budget: PersonalBudget | null; spent: number; planSpendable: number; planHasSpending: boolean }): SpendingVerdict {
  const spent = round2(input.spent);
  if (input.budget) return { basis: 'personal', spent, limit: input.budget.amount, left: round2(input.budget.amount - spent) };
  if (input.planHasSpending) return { basis: 'plan', spent, limit: round2(input.planSpendable), left: round2(input.planSpendable - spent) };
  return { basis: 'none', spent };
}
