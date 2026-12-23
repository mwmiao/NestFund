import Link from 'next/link';
import { AccountsPanel, type AccountRow, type RecentTransfer } from '@/components/dashboard/AccountsPanel';
import { GoalsCard } from '@/components/dashboard/GoalsCard';
import { Hero } from '@/components/dashboard/Hero';
import { InvestmentsCard } from '@/components/dashboard/InvestmentsCard';
import { MonthBudgetCard } from '@/components/dashboard/MonthBudgetCard';
import { SetupPanel } from '@/components/dashboard/SetupPanel';
import { IncomeCard } from '@/components/income/IncomeCard';
import { MonthPicker } from '@/components/MonthPicker';
import { TransactionList } from '@/components/transactions/TransactionList';
import { Alert, Card } from '@/components/ui';
import { getI18n, pageTitle } from '@/i18n/server';
import { computeMonthSummary } from '@/lib/calc';
import { currentMonth, formatDate, isMonth, todayISO } from '@/lib/dates';
import { formatMoney, formatPercent } from '@/lib/format';
import {
  ONBOARDING_STEPS,
  accountBalances,
  balanceMap,
  ensureMonthBudget,
  getMonthIncome,
  getOnboarding,
  getPersonalBudget,
  getProfile,
  listMonthIncomes,
  hasSampleData,
  listCategories,
  listGoals,
  listTransactions,
  materializeRecurring,
  visibleAccounts,
} from '@/lib/repo';
import { etfSummary } from '@/lib/portfolio';
import { getT212Status, listT212History } from '@/lib/t212';
import { accountDebts, accountTiles, hiddenBalance } from '@/lib/tiles';
import { hasSpendingPlan, spendingVerdict } from '@/lib/personal-budget';
import type { AccountId } from '@/lib/types';

const ACCOUNT_ROWS: AccountId[] = ['ctt', 'revolut', 'trading212', 'traderepublic', 'meal_card'];
const NET_WORTH_ACCOUNTS: AccountId[] = ['ctt', 'revolut', 'trading212', 'traderepublic', 'cash', 'other'];
// Where a card sits in the dashboard grid. Large screens put two on a row (3 + 2 of five columns), very wide ones three
// equal ones. Cards keep their own height (items-start) rather than stretching to the tallest in the row.
const WIDE = 'min-w-0 lg:col-span-3 uw:col-span-1';
const NARROW = 'min-w-0 lg:col-span-2 uw:col-span-1';
/** On a row of its own. */
const FULL = 'min-w-0 lg:col-span-5';

export const generateMetadata = pageTitle('dashboard.title');
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const month = isMonth(m) ? m : currentMonth();
  const { t, locale } = await getI18n();
  const money = (v: number) => formatMoney(v, locale);

  materializeRecurring();
  const budget = ensureMonthBudget(month);
  const monthIncome = getMonthIncome(month);
  const incomes = new Map(listMonthIncomes().map((i) => [i.month, i]));
  const profile = getProfile();
  const categories = listCategories();
  const txs = listTransactions({ month });
  const s = computeMonthSummary(budget, txs, categories);
  const balances = accountBalances();
  const goals = listGoals(balanceMap(balances));
  const onboarding = getOnboarding();
  // While setup is unfinished the page shows one "start here" panel instead of a wall of empty cards.
  const setupMode = onboarding.done.length < ONBOARDING_STEPS.length && !onboarding.dismissed;
  const visible = visibleAccounts();
  const t212 = getT212Status();
  const t212Trend = listT212History(30).map((h) => h.totalValue);

  const netWorthRows = NET_WORTH_ACCOUNTS.filter((a) => visible.includes(a)).map((id) => ({ id, balance: balances[id].balance }));
  const netWorth = NET_WORTH_ACCOUNTS.reduce((sum, a) => sum + balances[a].balance, 0);
  // Hidden accounts still count toward net worth; the hero names their sum so the parts add up to the total.
  const hidden = hiddenBalance(NET_WORTH_ACCOUNTS.map((id) => ({ id, balance: balances[id].balance })), visible);
  const spent = s.manualSpent + s.mealCardSpent;
  const personalBudget = getPersonalBudget();
  const saved = s.etfTransferred + s.savingsTransferred;
  // No salary is ever assumed: until the month's income is entered by hand, the budget shows "not defined".
  const hasIncome = monthIncome != null || s.income > 0;
  const etf = etfSummary(balances.trading212, t212);
  // In setup mode a card is shown only once it has something to show.
  const show = {
    incomeCard: !setupMode || monthIncome != null,
    goals: !setupMode || goals.length > 0,
    budget: !setupMode || hasIncome,
    investments: !setupMode || etf.source !== 'none',
  };

  const accountRows: AccountRow[] = ACCOUNT_ROWS.filter((id) => visible.includes(id)).map((id) => {
    const b = balances[id];
    const row: AccountRow = { id, balance: b.balance, invested: b.invested, balanceText: !b.since && b.balance === 0 ? '' : money(b.balance) };
    if (id === 'trading212') {
      row.apiSynced = t212.connected && etf.source === 'api';
      if (etf.invested > 0) {
        row.extraText = `${formatMoney(etf.gain, locale, { sign: true })} · ${formatPercent(etf.growthPct, locale, 1)}`;
        row.extraTone = etf.gain >= 0 ? 'positive' : 'negative';
      }
    }
    if (id === 'meal_card' && s.mealCard > 0) row.extraText = t('dashboard.leftThisMonth', { amount: money(s.mealCardLeft) });
    return row;
  });
  const recentTransfers: RecentTransfer[] = listTransactions({ type: 'transfer', limit: 4 })
    .filter((x) => x.toAccount)
    .map((x) => ({ id: x.id, from: x.account, to: x.toAccount as AccountId, amountText: money(x.amount), dateText: formatDate(x.date) }));

  // 1 — recent activity, 2 — this month's budget, 3 — balances per account (inline updates and quick transfers),
  // 4 — goals, 5 — the month's income, 6 — Trading 212 at a glance.
  // Not boxed like the other cards: a heavy rule and a plain ledger list, so the page is not six identical boxes.
  const recentCard = (
    <section className="min-w-0 sm:border-t-2 sm:border-ink sm:pt-3">
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 className="section-title">{t('dashboard.recent')}</h2>
        {txs.length > 0 && (
          <Link href={`/transactions?month=${month}`} className="link">
            {t('dashboard.seeAll')}
          </Link>
        )}
      </div>
      <TransactionList transactions={txs.slice(0, 6)} categories={categories} locale={locale} compact from={isMonth(m) ? `/?m=${month}` : '/'} />
    </section>
  );
  // The one verdict on everyday spending, shared with the Budget page: personal budget, else a plan with spending lines.
  const verdict = spendingVerdict({ budget: personalBudget, spent: s.variableSpent, planSpendable: Math.max(s.income - s.fixed - s.etf - s.savings, 0), planHasSpending: hasSpendingPlan(budget.items, categories) });
  const budgetCard = <MonthBudgetCard month={month} summary={s} hasIncome={hasIncome} verdict={verdict} categories={categories} t={t} locale={locale} />;
  const accountsPanel = <AccountsPanel rows={accountRows} recentTransfers={recentTransfers} today={todayISO()} />;
  const goalsCard = <GoalsCard goals={goals} t={t} locale={locale} />;
  const incomeCard = <IncomeCard month={month} budget={budget} income={monthIncome} incomes={incomes} profile={profile} salaryTotal={s.salary} t={t} locale={locale} />;
  const investmentsCard = <InvestmentsCard etf={etf} t212={t212} trend={t212Trend} t={t} locale={locale} />;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-[1.9rem]">{t('dashboard.title')}</h1>
        <MonthPicker month={month} basePath="/" locale={locale} labels={{ prev: t('common.previous'), next: t('common.next'), today: t('common.today') }} />
      </div>

      <div className="mb-4 space-y-2 empty:hidden">
        {hasSampleData() && (
          <Alert tone="warning">
            {t('setup.sampleDetected')}{' '}
            <Link href="/setup#reset" className="font-medium underline">
              {t('setup.resetButton')}
            </Link>
          </Alert>
        )}
        {/* The planned budget can only be judged once there is income to compare against. */}
        {hasIncome && s.negativePlanned && <Alert tone="danger">{t('dashboard.alertPlanned', { amount: money(Math.abs(s.plannedAvailable)) })}</Alert>}
      </div>

      {setupMode && <SetupPanel onboarding={onboarding} t={t} />}

      <Hero
        netWorth={netWorth}
        tiles={accountTiles(netWorthRows)}
        debts={accountDebts(netWorthRows)}
        hidden={hidden}
        spent={spent}
        mealSpent={s.mealCardSpent}
        saved={saved}
        savingsPlanned={s.savingsTotal}
        verdict={verdict}
        budgetHref={`/budget?m=${month}`}
        t={t}
        locale={locale}
      />

      {/* Daily information first. In setup mode every card takes the full width and the accounts lead. */}
      <div className={`grid grid-cols-1 items-start gap-4 lg:grid-cols-5 ${setupMode ? '' : 'uw:grid-cols-3'}`}>
        {setupMode ? (
          <>
            <div className={FULL}>{accountsPanel}</div>
            {show.incomeCard && <div className={FULL}>{incomeCard}</div>}
            {show.goals && <div className={FULL}>{goalsCard}</div>}
            {show.budget && <div className={FULL}>{budgetCard}</div>}
            {show.investments && <div className={FULL}>{investmentsCard}</div>}
            <div className={FULL}>{recentCard}</div>
          </>
        ) : (
          <>
            <div className={WIDE}>{recentCard}</div>
            <div className={NARROW}>{budgetCard}</div>
            <div className={WIDE}>{accountsPanel}</div>
            <div className={NARROW}>{goalsCard}</div>
            {/* Income lives on the Budget page and Trading 212 on Portfolio; the dashboard keeps to what is read every day. */}
          </>
        )}
      </div>
    </>
  );
}
