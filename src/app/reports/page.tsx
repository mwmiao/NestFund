import Link from 'next/link';
import { accountColor } from '@/lib/types';
import { BarsChart, DonutChart, LinesChart } from '@/components/charts/LazyCharts';
import { AutoSubmitForm } from '@/components/AutoSubmitForm';
import { ReportTabs } from '@/components/reports/ReportTabs';
import { Card, EmptyState, PageHeader, ProgressBar, Stat, StatBand } from '@/components/ui';
import { getI18n, pageTitle } from '@/i18n/server';
import { currentMonth, formatDate, monthLabel } from '@/lib/dates';
import { formatMoney, formatPercent } from '@/lib/format';
import { accountName, categoryName } from '@/lib/labels';
import { listCategories, visibleAccounts } from '@/lib/repo';
import { changeRatio } from '@/lib/report-calc';
import { buildReport, parseReportFilters } from '@/lib/reports';
import { MonthField } from '@/components/MonthField';

export const generateMetadata = pageTitle('reports.title');
export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { t, locale } = await getI18n();
  const money = (v: number) => formatMoney(v, locale);
  const filters = parseReportFilters(sp);
  const r = buildReport(filters);
  const categories = listCategories();
  const catById = new Map(categories.map((c) => [c.id, c]));
  const nameOf = (id: number | null) => (id != null && catById.has(id) ? categoryName(catById.get(id), t) : t('categories.uncategorised'));
  const colorOf = (id: number | null) => (id != null ? (catById.get(id)?.color ?? '#71717a') : '#71717a');

  const qs = new URLSearchParams(Object.entries({ month: filters.month, year: filters.year, account: filters.account, category: filters.categoryId?.toString() }).filter((e): e is [string, string] => !!e[1])).toString();
  const isYear = !!filters.year;
  // Switching between month and whole year keeps the account and category filters and the period's year.
  const yearForLink = filters.year ?? (filters.month as string).slice(0, 4);
  const monthForLink = filters.month ?? (filters.year === currentMonth().slice(0, 4) ? currentMonth() : `${filters.year}-12`);
  const periodHref = (period: { month?: string; year?: string }) => {
    const p = new URLSearchParams(Object.entries({ ...period, account: filters.account, category: filters.categoryId?.toString() }).filter((e): e is [string, string] => !!e[1]));
    return `/reports?${p.toString()}`;
  };
  const hasSpending = r.totals.count > 0;

  const delta = (now: number, before: number) => {
    const ch = changeRatio(now, before);
    if (ch == null) return t('reports.noPrevious');
    if (ch >= 1) return t(isYear ? 'reports.vsYearTimes' : 'reports.vsMonthTimes', { n: (1 + ch).toLocaleString(locale, { maximumFractionDigits: 1 }) });
    return t(isYear ? 'reports.vsYear' : 'reports.vsMonth', { pct: `${ch > 0 ? '+' : ''}${formatPercent(ch, locale, 0)}` });
  };

  const portfolioEmpty = (
    <EmptyState compact title={t('reports.noPortfolioTitle')} hint={t('reports.noPortfolioHint')} action={{ href: '/portfolio', label: t('reports.toPortfolio') }} />
  );
  const curve = (pts: { date: string; value: number; invested: number }[]) => pts.map((p) => ({ label: formatDate(p.date), value: p.value, invested: p.invested }));
  const hasContrib = r.contributions.some((c) => c.trading212 > 0 || c.traderepublic > 0);
  const spentTotal = r.totals.spent || 1;
  const maxTop = r.byCategory[0]?.total || 1;
  const topShare = (r.byCategory[0]?.total ?? 0) / spentTotal;
  const period = isYear ? (filters.year as string) : monthLabel(filters.month as string, locale);
  // One plain sentence first: the answer before the details.
  const summary = hasSpending
    ? t('reports.summary', { period, spent: money(r.totals.spent), n: r.totals.count, income: money(r.totals.income), top: nameOf(r.topCategories[0]?.categoryId ?? null) })
    : period;

  return (
    <>
      <PageHeader
        title={t('reports.title')}
        subtitle={summary}
        actions={
          <a href={`/api/reports/export${qs ? `?${qs}` : ''}`} className="btn-secondary" download>
            {t('reports.exportCsv')}
          </a>
        }
      />

      <ReportTabs active="month" t={t} />

      <Card className="mb-4">
        {/* One period at a time: a month or a whole year, chosen first so the field below is never a second mode. */}
        <nav aria-label={t('reports.period')} className="mb-3 inline-flex gap-1 rounded-control bg-raised p-1">
          {(
            [
              ['month', periodHref({ month: monthForLink })],
              ['year', periodHref({ year: yearForLink })],
            ] as const
          ).map(([mode, href]) => {
            const active = (mode === 'year') === isYear;
            return (
              <Link
                key={mode}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`min-h-11 rounded-control px-4 py-2 text-sm font-medium transition ${active ? 'bg-surface text-ink shadow-sm' : 'text-subtle hover:text-ink'}`}
              >
                {t(mode === 'year' ? 'reports.periodYear' : 'reports.periodMonth')}
              </Link>
            );
          })}
        </nav>
        <AutoSubmitForm method="get" className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(17rem,1.6fr)_1fr_1fr_auto] lg:items-end">
          {isYear ? (
            <label className="col-span-2 block lg:col-span-1">
              <span className="label">{t('reports.year')}</span>
              <select name="year" defaultValue={filters.year} required className="input">
                {r.years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="col-span-2 block lg:col-span-1">
              <span className="label">{t('reports.month')}</span>
              <MonthField name="month" defaultValue={filters.month ?? currentMonth()} required />
            </label>
          )}
          <label className="block">
            <span className="label">{t('reports.account')}</span>
            <select name="account" defaultValue={filters.account ?? ''} className="input">
              <option value="">{t('reports.allAccounts')}</option>
              {visibleAccounts(filters.account ? [filters.account] : []).map((a) => (
                <option key={a} value={a}>
                  {accountName(a, t)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">{t('reports.category')}</span>
            <select name="category" defaultValue={filters.categoryId ?? ''} className="input">
              <option value="">{t('reports.allCategories')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {categoryName(c, t)}
                </option>
              ))}
            </select>
          </label>
          <div className="col-span-2 flex gap-2 lg:col-span-1">
            <button className="btn-primary flex-1">{t('reports.apply')}</button>
            <Link href="/reports" className="btn-ghost">
              {t('reports.reset')}
            </Link>
          </div>
        </AutoSubmitForm>
      </Card>

      <StatBand>
        <Stat boxed={false} label={t('reports.spent')} value={money(r.totals.spent)} hint={`${t('reports.purchases', { n: r.totals.count })} · ${delta(r.totals.spent, r.previousTotals.spent)}`} />
        <Stat boxed={false} label={t('reports.income')} value={money(r.totals.income)} hint={delta(r.totals.income, r.previousTotals.income)} tone="positive" />
        <Stat boxed={false} label={t('reports.bank')} value={money(r.totals.bank)} hint={`${formatPercent(r.totals.bank / spentTotal, locale, 0)} ${t('reports.share').toLowerCase()}`} />
        <Stat boxed={false} label={t('reports.meal')} value={money(r.totals.meal)} hint={`${formatPercent(r.totals.meal / spentTotal, locale, 0)} ${t('reports.share').toLowerCase()}`} />
      </StatBand>
      {r.totals.meal > 0 && <p className="muted -mt-2 mb-4 text-xs">{t('reports.mealNote')}</p>}

      {!hasSpending ? (
        <Card className="mb-4">
          <EmptyState art="reports" title={t('reports.noSpendingTitle')} hint={t('reports.noSpendingHint')} action={{ href: '/transactions/new', label: t('reports.addTx') }} />
        </Card>
      ) : (
        <div className="mb-8 grid gap-x-8 gap-y-6 lg:grid-cols-2">
          <section>
            <h2 className="section-title border-t-2 border-ink pt-2">{t('reports.byCategory')}</h2>
            {topShare <= 0.8 && (
              <div className="mx-auto max-w-[14rem]">
                <DonutChart data={r.byCategory.map((c) => ({ name: nameOf(c.categoryId), value: c.total, color: colorOf(c.categoryId) }))} label={t('reports.byCategory')} />
              </div>
            )}
            <ul className="mt-2 divide-y divide-line/70">
              {r.byCategory.map((c) => (
                <li key={String(c.categoryId)} className="py-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf(c.categoryId) }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{nameOf(c.categoryId)}</span>
                    <span className="muted text-xs tabular-nums">{formatPercent(c.total / spentTotal, locale, 0)}</span>
                    <span className="min-w-24 shrink-0 text-right tabular-nums">{money(c.total)}</span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar value={c.total / maxTop} color={colorOf(c.categoryId)} label={nameOf(c.categoryId)} size="sm" />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="section-title border-t-2 border-ink pt-2">{t('reports.topStores')}</h2>
            <ol className="mt-2 divide-y divide-line/70">
              {r.topStores.map((s, i) => (
                <li key={s.label} className="flex items-center gap-3 py-2 text-sm">
                  <span className="muted w-4 tabular-nums">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{s.label}</span>
                  <span className="muted text-xs">{t('reports.times', { n: s.count })}</span>
                  <span className="min-w-20 shrink-0 text-right tabular-nums">{money(s.total)}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}

      <section className="mb-8">
        <h2 className="section-title mb-3 border-t-2 border-ink pt-2">{t('reports.planned')}</h2>
        {r.budget.length === 0 ? (
          <EmptyState compact title={t('reports.noBudgetsTitle')} hint={t('reports.noBudgetsHint')} action={{ href: '/transactions/categories', label: t('reports.setBudgets') }} />
        ) : (
          <>
            <ul className="space-y-4">
              {r.budget.map((b) => {
                const diff = b.planned - b.spent;
                return (
                  <li key={b.categoryId}>
                    <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                      <span className="min-w-0 truncate font-medium">{nameOf(b.categoryId)}</span>
                      <span className="muted text-xs tabular-nums">
                        {t('reports.actualLabel')} {money(b.spent)} / {t('reports.plannedLabel')} {money(b.planned)}
                      </span>
                    </div>
                    <ProgressBar value={b.ratio} tone="auto" label={nameOf(b.categoryId)} />
                    <p className={`mt-1 text-xs ${diff < 0 ? 'text-negative' : 'muted'}`}>{diff < 0 ? t('reports.over', { amount: money(-diff) }) : t('reports.left', { amount: money(diff) })}</p>
                  </li>
                );
              })}
            </ul>
            <p className="muted mt-4 border-t border-line/70 pt-3 text-xs tabular-nums">
              {t('reports.totalBudgeted')}: {money(r.budgetTotals.spent)} / {money(r.budgetTotals.planned)}
            </p>
          </>
        )}
      </section>

      <h2 className="section-title mb-3 mt-6">
        {t('reports.investing')} <span className="muted font-normal">· {t('reports.last12')}</span>
      </h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t('reports.contributions')}>
          {hasContrib ? (
            <BarsChart
              data={r.contributions.map((c) => ({ label: monthLabel(c.month, locale, 'short'), trading212: c.trading212, traderepublic: c.traderepublic }))}
              xKey="label"
              label={t('reports.contributions')}
              stacked
              series={[
                { key: 'trading212', name: accountName('trading212', t), color: accountColor('trading212') },
                { key: 'traderepublic', name: accountName('traderepublic', t), color: accountColor('traderepublic') },
              ]}
            />
          ) : (
            <EmptyState compact title={t('reports.noContributionsTitle')} hint={t('reports.noContributionsHint')} />
          )}
        </Card>
        <Card title={t('reports.t212Value')}>
          {r.trading212.length >= 2 ? (
            <LinesChart
              data={curve(r.trading212)}
              xKey="label"
              label={t('reports.t212Value')}
              series={[
                { key: 'value', name: t('portfolio.value'), color: accountColor('trading212') },
                { key: 'invested', name: t('portfolio.invested'), color: 'rgb(var(--chart-muted))' },
              ]}
            />
          ) : (
            portfolioEmpty
          )}
        </Card>
        <Card title={t('reports.trValue')} className="lg:col-span-2">
          {r.traderepublic.length >= 2 ? <LinesChart data={curve(r.traderepublic)} xKey="label" label={t('reports.trValue')} series={[{ key: 'value', name: accountName('traderepublic', t), color: accountColor('traderepublic') }]} /> : portfolioEmpty}
        </Card>
      </div>
    </>
  );
}
