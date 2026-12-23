import Link from 'next/link';
import { AutoSubmitForm } from '@/components/AutoSubmitForm';
import { ImportCsvForm } from '@/components/transactions/ImportCsvForm';
import { TransactionList } from '@/components/transactions/TransactionList';
import { Card, Hint, PageHeader, Stat } from '@/components/ui';
import { getI18n, pageTitle } from '@/i18n/server';
import { currentMonth, monthLabel } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { accountName, categoryName } from '@/lib/labels';
import { listCategories, listTransactionsPage, materializeRecurring, transactionTotals, visibleAccounts } from '@/lib/repo';
import { parseTxFilters } from '@/lib/tx-filters';
import { ACCOUNTS, PAYMENT_METHODS, TX_TYPES, type AccountId, accountColor } from '@/lib/types';
import { GLYPHS, Icon } from '@/components/layout/Icon';
import { MonthField } from '@/components/MonthField';

const FILTER_ACCOUNTS: AccountId[] = ['ctt', 'revolut', 'meal_card', 'trading212', 'traderepublic', 'cash'];

export const generateMetadata = pageTitle('tx.title');
export default async function TransactionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { t, locale } = await getI18n();
  materializeRecurring();

  // Default to the current month when no filter is given at all.
  const hasFilter = ['month', 'year', 'category', 'account', 'method', 'type', 'q'].some((k) => sp[k] !== undefined);
  const filters = parseTxFilters(hasFilter ? sp : { ...sp, month: currentMonth() });
  const categories = listCategories();
  // Only one page is read and rendered; the totals still cover everything the filters match (summed in SQL).
  const { rows: txs, total, pages, page } = listTransactionsPage(filters, Number(sp.page));
  const { outflow, inflow, meal } = transactionTotals(filters);
  const money = (v: number) => formatMoney(v, locale);

  const query = (overrides: Record<string, string | undefined>) => {
    const base: Record<string, string | undefined> = {
      month: filters.month,
      year: filters.year,
      category: filters.categoryId?.toString(),
      account: filters.account,
      method: filters.paymentMethod,
      type: filters.type,
      q: filters.q,
      ...overrides,
    };
    const qs = new URLSearchParams(Object.entries(base).filter((e): e is [string, string] => !!e[1])).toString();
    return qs ? `?${qs}` : '?month=';
  };
  const secondaryActive = !!(filters.year || filters.categoryId || filters.paymentMethod || filters.type);
  const shownAccounts = visibleAccounts(filters.account ? [filters.account] : []);
  // Every active filter as a removable chip, so what is applied is always visible: [query parameter, label].
  const activeChips = [
    ['q', filters.q && `“${filters.q}”`],
    ['year', filters.year],
    ['category', filters.categoryId && categoryName(categories.find((c) => c.id === filters.categoryId), t)],
    ['method', filters.paymentMethod && t(`tx.methods.${filters.paymentMethod}`)],
    ['type', filters.type && t(`tx.types.${filters.type}`)],
  ].filter((c): c is [string, string] => !!c[1]);
  // The search box has its own form without the month, so a search covers every month; the month picker narrows it.
  const carried = { account: filters.account, year: filters.year, category: filters.categoryId, method: filters.paymentMethod, type: filters.type };

  return (
    <>
      <PageHeader
        title={t('tx.title')}
        subtitle={filters.month ? `${monthLabel(filters.month, locale)} · ${t('tx.count', { n: total })}` : t('tx.count', { n: total })}
        actions={
          <>
            <details className="relative">
              <summary className="btn-ghost cursor-pointer list-none select-none">{t('tx.manage')} ▾</summary>
              <div className="absolute right-0 z-20 mt-1 w-56 rounded-card border border-line bg-surface p-1 shadow-pop">
                <Link href="/transactions/categories" className="block rounded-control px-3 py-2.5 text-sm hover:bg-raised">
                  {t('tx.manageCategories')}
                </Link>
                <Link href="/transactions/rules" className="block rounded-control px-3 py-2.5 text-sm hover:bg-raised">
                  {t('rules.manage')}
                </Link>
              </div>
            </details>
            <Link href="/transactions/new" className="btn-primary hidden sm:inline-flex">
              + {t('tx.new')}
            </Link>
          </>
        }
      />

      {/* The answer first: how much went out and came in for what is on screen. */}
      <div className={`mb-4 grid grid-cols-1 gap-2 xl:gap-3 ${meal > 0 ? 'xl:grid-cols-3' : 'xl:grid-cols-2'}`}>
        <Stat rowOnPhone label={t('tx.outflow')} value={money(outflow)} />
        <Stat rowOnPhone label={t('tx.inflow')} value={money(inflow)} tone="positive" />
        {meal > 0 && <Stat rowOnPhone label={t('tx.mealCardTotal')} value={money(meal)} />}
      </div>

      <form id="tx-search" method="get" hidden>
        {Object.entries(carried).map(([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />)}
      </form>
      <AutoSubmitForm method="get" className="mb-4 space-y-3">
        {filters.account && <input type="hidden" name="account" value={filters.account} />}
        {filters.q && <input type="hidden" name="q" value={filters.q} />}
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input form="tx-search" type="search" name="q" defaultValue={filters.q ?? ''} placeholder={t('tx.search')} aria-label={t('tx.search')} className="input" />
          <MonthField name="month" defaultValue={filters.month ?? ''} className="input w-auto" aria-label={t('common.month')} />
        </div>

        {/* Account chips: one tap to see a single account; the meal card is clearly separate. */}
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t('tx.account')}>
          <Link href={query({ account: undefined })} className={`chip shrink-0 ${!filters.account ? 'chip-active' : ''}`} aria-current={!filters.account ? 'true' : undefined}>
            {t('tx.anyAccount')}
          </Link>
          {FILTER_ACCOUNTS.filter((a) => shownAccounts.includes(a)).map((a) => (
            <Link key={a} href={query({ account: a })} className={`chip shrink-0 ${filters.account === a ? 'chip-active' : ''}`} aria-current={filters.account === a ? 'true' : undefined}>
              <span className="h-2 w-2 rounded-full" style={{ background: accountColor(a) }} aria-hidden />
              {accountName(a, t)}
            </Link>
          ))}
        </div>

        <div className="flex items-start gap-3">
          <details open={secondaryActive} className="min-w-0 flex-1">
            <summary className="link inline-flex cursor-pointer select-none py-2">{t('tx.filters')}</summary>
            <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
              <input name="year" inputMode="numeric" defaultValue={filters.year ?? ''} placeholder={t('common.year')} className="input" aria-label={t('common.year')} />
              <select name="category" defaultValue={filters.categoryId ?? ''} className="input" aria-label={t('tx.category')}>
                <option value="">{t('tx.anyCategory')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {categoryName(c, t)}
                  </option>
                ))}
              </select>
              <select name="method" defaultValue={filters.paymentMethod ?? ''} className="input" aria-label={t('tx.paymentMethod')}>
                <option value="">{t('tx.anyMethod')}</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`tx.methods.${m}`)}
                  </option>
                ))}
              </select>
              <select name="type" defaultValue={filters.type ?? ''} className="input" aria-label={t('tx.type')}>
                <option value="">{t('tx.anyType')}</option>
                {TX_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {t(`tx.types.${m}`)}
                  </option>
                ))}
              </select>
            </div>
          </details>
          <div className="flex shrink-0 gap-2">
            <Link href="/transactions?month=" className="btn-ghost">
              {t('common.clear')}
            </Link>
            <button className="btn-secondary">{t('common.apply')}</button>
          </div>
        </div>
      </AutoSubmitForm>

      {(activeChips.length > 0 || (filters.q && !filters.month)) && (
        <div className="-mt-1 mb-4 flex flex-wrap items-center gap-1.5">
          {filters.q && !filters.month && <span className="muted mr-1 text-xs">{t('tx.searchAll')}</span>}
          {activeChips.map(([param, label]) => (
            <Link key={param} href={query({ [param]: undefined })} className="chip chip-active" aria-label={`${t('tx.clearFilter')}: ${label}`}>
              {label} <Icon d={GLYPHS.close} className="h-3.5 w-3.5" />
            </Link>
          ))}
        </div>
      )}

      <Card>
        <TransactionList transactions={txs} categories={categories} locale={locale} from={`/transactions${query({ page: page > 1 ? String(page) : undefined })}`} />
        {pages > 1 && (
          <nav className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3" aria-label={t('tx.pageOf', { page, pages })}>
            {page > 1 ? (
              <Link href={query({ page: String(page - 1) })} className="btn-secondary" rel="prev">
                <Icon d={GLYPHS.left} className="h-4 w-4" />
                {t('common.previous')}
              </Link>
            ) : (
              <span />
            )}
            <span className="muted text-sm tabular-nums">{t('tx.pageOf', { page, pages })}</span>
            {page < pages ? (
              <Link href={query({ page: String(page + 1) })} className="btn-secondary" rel="next">
                {t('common.next')}
                <Icon d={GLYPHS.right} className="h-4 w-4" />
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
        <p className="muted mt-4 text-xs">
          {t('tx.transferNote')}
          <Hint text={t('tx.mealCardNote')} />
        </p>
      </Card>

      <details className="card mt-4">
        <summary className="section-title cursor-pointer select-none">{t('tx.importExport')}</summary>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          <div>
            <p className="muted mb-3 text-sm">{t('tx.exportHint')}</p>
            <a href={`/api/transactions/export${query({}) === '?month=' ? '' : query({})}`} className="btn-secondary">
              <Icon d={GLYPHS.download} className="h-4 w-4" />
              {t('tx.export')}
            </a>
          </div>
          <div>
            <ImportCsvForm />
            <Link href="/transactions/import" className="link mt-3 inline-block text-sm">
              {t('bank.link')}
            </Link>
          </div>
        </div>
      </details>
    </>
  );
}
