import Link from 'next/link';
import { accountColor } from '@/lib/types';
import { BarsChart, LinesChart } from '@/components/charts/LazyCharts';
import { IncomeHistory } from '@/components/income/IncomeHistory';
import { Card, Empty, Stat } from '@/components/ui';
import { getI18n } from '@/i18n/server';
import { computeMonthSummary } from '@/lib/calc';
import { addMonths, currentMonth, formatDate, monthLabel } from '@/lib/dates';
import { formatMoney, formatPercent, round2 } from '@/lib/format';
import { accountName, categoryName } from '@/lib/labels';
import { listCategories, listMonthBudgets, listMonthIncomes, listSnapshots, listTransactions, spendingByMonthAndCategory } from '@/lib/repo';

/** "Over time" view of the Reports page: how savings, investments and spending evolved month by month. */
export async function HistoryView() {
  const { t, locale } = await getI18n();
  const money = (v: number) => formatMoney(v, locale);
  const categories = listCategories();
  const catById = new Map(categories.map((c) => [c.id, c]));

  const months = listMonthBudgets().filter((b) => b.month <= currentMonth());
  // One read of all transactions (shared with the other pages through the cache), grouped by month here,
  // instead of one query per month.
  const txsByMonth = new Map<string, ReturnType<typeof listTransactions>>();
  for (const tx of listTransactions()) {
    const key = tx.date.slice(0, 7);
    const list = txsByMonth.get(key);
    if (list) list.push(tx);
    else txsByMonth.set(key, [tx]);
  }
  // A month that was only auto-created (no income, plans or spending) is not "tracked" and would draw empty charts.
  const rows = months
    .map((b) => ({ budget: b, s: computeMonthSummary(b, txsByMonth.get(b.month) ?? [], categories) }))
    .filter(({ s }) => s.income > 0 || s.fixed > 0 || s.savingsTotal > 0 || s.manualSpent > 0 || s.mealCardSpent > 0);

  let cumulative = 0;
  const savingsChart = rows.map(({ budget, s }) => {
    cumulative += s.savingsTotal;
    return { label: monthLabel(budget.month, locale, 'short'), etf: s.etf, savings: s.savings, cumulative: round2(cumulative) };
  });

  const etfChart = listSnapshots('trading212').map((s) => ({ label: formatDate(s.date).slice(3), value: s.value, invested: s.invested }));
  const cashChart = listSnapshots('traderepublic').map((s) => ({ label: formatDate(s.date).slice(3), value: s.value }));

  // Stacked monthly spending for the last 12 months, top 6 categories + "other".
  const from = addMonths(currentMonth(), -11);
  const spend = spendingByMonthAndCategory(from);
  const totals = new Map<number | null, number>();
  for (const r of spend) totals.set(r.categoryId, (totals.get(r.categoryId) ?? 0) + r.total);
  const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => id);
  const seriesKey = (id: number | null) => (top.includes(id) ? `c${id ?? 'none'}` : 'rest');
  const byMonth = new Map<string, Record<string, string | number>>();
  for (const r of spend) {
    const row = byMonth.get(r.month) ?? { label: monthLabel(r.month, locale, 'short') };
    const k = seriesKey(r.categoryId);
    row[k] = round2(((row[k] as number) ?? 0) + r.total);
    byMonth.set(r.month, row);
  }
  const spendSeries = [
    ...top.map((id) => {
      const cat = id != null ? catById.get(id) : undefined;
      return { key: `c${id ?? 'none'}`, name: categoryName(cat, t), color: cat?.color ?? '#71717a' };
    }),
    ...(totals.size > top.length ? [{ key: 'rest', name: t('categories.other'), color: 'rgb(var(--chart-muted))' }] : []),
  ];

  // Headline numbers, so the answer comes before the charts.
  const savedTotal = rows.reduce((sum, { s }) => sum + s.savingsTotal, 0);
  const withIncome = rows.filter(({ s }) => s.income > 0);
  const avgRate = withIncome.length ? withIncome.reduce((sum, { s }) => sum + s.savingsRate, 0) / withIncome.length : null;

  const emptyBalances = (
    <Empty>
      {t('charts.notEnough')}{' '}
      <Link href="/portfolio#check-in" className="link">
        {t('accounts.checkIn')}
      </Link>
    </Empty>
  );
  const emptyMonths = <Empty>{t('charts.noMonths')}</Empty>;

  return (
    <>
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label={t('history.headSaved')} value={money(savedTotal)} tone="positive" hint={t('history.headSavedHint')} />
        <Stat label={t('history.headRate')} value={avgRate == null ? '—' : formatPercent(avgRate, locale)} hint={t('history.headRateHint')} />
        <Stat label={t('history.headMonths')} value={String(rows.length)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t('history.savingsEvolution')}>
          {savingsChart.length >= 1 ? (
            <BarsChart
              data={savingsChart}
              xKey="label"
              label={t('history.savingsEvolution')}
              stacked
              series={[
                { key: 'etf', name: t('budget.kinds.etf'), color: 'rgb(var(--chart-1))' },
                { key: 'savings', name: t('budget.kinds.savings'), color: 'rgb(var(--chart-2))' },
              ]}
            />
          ) : (
            emptyMonths
          )}
        </Card>
        <Card title={t('history.cumulativeSavings')}>
          {savingsChart.length >= 2 ? <LinesChart data={savingsChart} xKey="label" label={t('history.cumulativeSavings')} series={[{ key: 'cumulative', name: t('history.cumulativeSavings'), color: 'rgb(var(--chart-2))' }]} /> : emptyMonths}
        </Card>
        <Card title={t('history.etfEvolution')}>
          {etfChart.length >= 2 ? (
            <LinesChart
              data={etfChart}
              xKey="label"
              label={t('history.etfEvolution')}
              series={[
                { key: 'value', name: t('portfolio.value'), color: accountColor('trading212') },
                { key: 'invested', name: t('portfolio.invested'), color: 'rgb(var(--chart-muted))' },
              ]}
            />
          ) : (
            emptyBalances
          )}
        </Card>
        <Card title={t('history.houseEvolution')}>
          {cashChart.length >= 2 ? <LinesChart data={cashChart} xKey="label" label={t('history.houseEvolution')} series={[{ key: 'value', name: accountName('traderepublic', t), color: accountColor('traderepublic') }]} /> : emptyBalances}
        </Card>
        <Card title={t('history.spendingByCategory')} className="lg:col-span-2">
          {byMonth.size >= 1 ? <BarsChart data={[...byMonth.values()]} xKey="label" label={t('history.spendingByCategory')} stacked series={spendSeries} height={300} /> : emptyMonths}
        </Card>
      </div>

      <Card title={t('history.months')} className="mt-4">
        {rows.length === 0 ? (
          emptyMonths
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead>
                <tr className="muted text-left text-xs">
                  <th className="pb-2 font-medium">{t('common.month')}</th>
                  <th className="pb-2 text-right font-medium">{t('history.income')}</th>
                  <th className="pb-2 text-right font-medium">{t('history.fixed')}</th>
                  <th className="pb-2 text-right font-medium">{t('history.spent')}</th>
                  <th className="pb-2 text-right font-medium">{t('history.saved')}</th>
                  <th className="pb-2 text-right font-medium">{t('history.rate')}</th>
                  <th className="pb-2 text-right font-medium">{t('dashboard.canSpend')}</th>
                </tr>
              </thead>
              <tbody>
                {[...rows].reverse().map(({ budget, s }) => (
                  <tr key={budget.month} className="table-row">
                    <td className="py-2">
                      <Link href={`/budget?m=${budget.month}`} className="hover:text-brand-500">
                        {monthLabel(budget.month, locale)}
                      </Link>
                    </td>
                    <td className="py-2 text-right tabular-nums">{money(s.income)}</td>
                    <td className="py-2 text-right tabular-nums">{money(s.fixed)}</td>
                    <td className="py-2 text-right tabular-nums">{money(s.manualSpent)}</td>
                    <td className="py-2 text-right tabular-nums text-positive">{money(s.savingsTotal)}</td>
                    <td className="py-2 text-right tabular-nums">{formatPercent(s.savingsRate, locale)}</td>
                    <td className={`py-2 text-right tabular-nums ${s.realAvailable < 0 ? 'text-negative' : ''}`}>{money(s.realAvailable)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <IncomeHistory budgets={listMonthBudgets()} incomes={listMonthIncomes()} t={t} locale={locale} title={t('income.historyTitle')} />
    </>
  );
}
