import Link from 'next/link';
import { deleteSnapshotAction, saveSnapshotAction } from '@/app/actions';
import { AccountBadge } from '@/components/AccountBadge';
import { LinesChart } from '@/components/charts/LazyCharts';
import { ConfirmButton } from '@/components/ConfirmButton';
import { ScrollToSection } from '@/components/ScrollToSection';
import { InterestSection } from '@/components/portfolio/InterestSection';
import { Alert, Badge, Card, Empty, Field, Hint, PageHeader } from '@/components/ui';
import { getI18n, pageTitle } from '@/i18n/server';
import { formatDate, formatDateTime, todayISO } from '@/lib/dates';
import { formatMoney, formatPercent } from '@/lib/format';
import { accountName } from '@/lib/labels';
import { etfStatusText, etfSummary } from '@/lib/portfolio';
import { accountBalances, listSnapshots, materializeRecurring, visibleAccounts } from '@/lib/repo';
import { T212LiveStatus } from '@/components/portfolio/T212LiveStatus';
import { getT212Status, listT212History } from '@/lib/t212';
import { ACCOUNTS, accountColor } from '@/lib/types';
import { SubmitButton } from '@/components/SubmitButton';
import { AmountInput } from '@/components/AmountInput';
import { DateField } from '@/components/DateField';

const dayMonth = (iso: string) => formatDate(iso).slice(0, 5);

export const generateMetadata = pageTitle('portfolio.title');
export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ bankError?: string; section?: string }> }) {
  const { bankError, section } = await searchParams;
  // The savings settings answer in their own card, further down than the screen reaches on a phone.
  const answered = bankError === '1' || section === 'savings';
  const { t, locale, savingsBank } = await getI18n();
  const money = (v: number) => formatMoney(v, locale);
  materializeRecurring();
  const balances = accountBalances();
  const snapshots = listSnapshots();
  const t212 = getT212Status();
  const etf = etfSummary(balances.trading212, t212);
  const tr = balances.traderepublic;
  const visible = visibleAccounts();

  // Daily API history when there is enough of it; manual check-ins otherwise.
  const apiHistory = listT212History(365);
  const etfChart =
    apiHistory.length >= 2
      ? apiHistory.map((h) => ({ label: dayMonth(h.date), value: h.totalValue, invested: h.invested }))
      : snapshots.filter((s) => s.account === 'trading212').map((s) => ({ label: dayMonth(s.date), value: s.value, invested: s.invested }));
  const trChart = snapshots.filter((s) => s.account === 'traderepublic').map((s) => ({ label: dayMonth(s.date), value: s.value }));

  const syncBadge = !t212.connected ? null : t212.lastError ? (
    <Badge tone="negative">{t('t212.status.error')}</Badge>
  ) : t212.stale ? (
    <Badge tone="caution">{t('t212.stale')}</Badge>
  ) : (
    <Badge tone="positive">{t('t212.status.connected')}</Badge>
  );

  return (
    <>
      <PageHeader title={t('portfolio.title')} subtitle={t212.connected ? t('t212.portfolioSynced') : t('portfolio.noBroker')} />

      {/* Trading 212 */}
      <section className="card mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="eyebrow flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: accountColor('trading212') }} aria-hidden />
              Trading 212 · {t('accounts.purpose.trading212')}
            </div>
            <div className="figure mt-2 text-[2.25rem] font-semibold leading-tight tracking-tight">{money(etf.value)}</div>
            {etf.invested > 0 && (
              <div className={`mt-1 text-sm font-medium tabular-nums ${etf.gain >= 0 ? 'text-positive' : 'text-negative'}`}>
                {formatMoney(etf.gain, locale, { sign: true })} · {formatPercent(etf.growthPct, locale, 2)}
              </div>
            )}
          </div>
          <div className="text-right text-xs">
            {syncBadge}
            <div className="muted mt-1.5">
              {etfStatusText(etf, t, locale)}
            </div>
            <Link href="/settings" className="link mt-1 inline-block !text-xs">
              {t212.connected ? t('t212.manage') : t('t212.connectCta')}
            </Link>
          </div>
        </div>

        {t212.connected && (
          <T212LiveStatus lastSyncAt={t212.lastSyncAt} lastChangedAt={t212.lastChangedAt} retryAt={t212.retryAt} needsAction={t212.needsAction} rateLimit={t212.rateLimit} />
        )}
        {t212.connected && t212.lastError && (
          <div className="mt-4">
            <Alert tone={t212.needsAction ? 'warning' : 'info'}>
              <span className="font-medium">{t(`t212.errors.${t212.lastError.code}`)}</span> {t('t212.fallback')}
            </Alert>
          </div>
        )}
        {etf.source === 'api' && etf.currency !== 'EUR' && <p className="mt-3 text-xs text-caution">{t('t212.currencyNote', { currency: etf.currency })}</p>}

        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="eyebrow">{t('t212.investedCapital')}</dt>
            <dd className="mt-0.5 font-medium tabular-nums">{money(etf.invested)}</dd>
          </div>
          <div>
            <dt className="eyebrow">
              {t('portfolio.unrealized')}
              <Hint text={t('glossary.unrealized')} />
            </dt>
            <dd className={`mt-0.5 font-medium tabular-nums ${etf.gain >= 0 ? 'text-positive' : 'text-negative'}`}>{formatMoney(etf.gain, locale, { sign: true })}</dd>
          </div>
          <div>
            <dt className="eyebrow">{t('portfolio.growth')}</dt>
            <dd className="mt-0.5 font-medium tabular-nums">{formatPercent(etf.growthPct, locale, 2)}</dd>
          </div>
          <div>
            <dt className="eyebrow">{t('t212.freeCash')}</dt>
            <dd className="mt-0.5 font-medium tabular-nums">{etf.source === 'api' ? money(etf.cash) : '—'}</dd>
          </div>
        </dl>

        <div className="mt-5">
          <div className="eyebrow mb-2">{t('portfolio.evolution')}</div>
          <LinesChart
            data={etfChart}
            xKey="label"
            label={t('portfolio.evolution')}
            height={220}
            series={[
              { key: 'value', name: t('t212.totalValue'), color: accountColor('trading212') },
              { key: 'invested', name: t('t212.investedCapital'), color: 'rgb(var(--chart-muted))' },
            ]}
          />
        </div>
      </section>

      {t212.positions.length > 0 && (
        <Card title={t('t212.positions')} subtitle={t212.lastSyncAt ? t('t212.lastSyncAt', { date: formatDateTime(t212.lastSyncAt, locale) }) : undefined} className="mb-4">
          <ul className="divide-y divide-line/70">
            {t212.positions.map((p) => (
              <li key={p.ticker} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{p.name}</div>
                  <div className="muted text-xs tabular-nums">
                    {p.ticker} · {p.quantity.toLocaleString(locale, { maximumFractionDigits: 4 })} × {Number.isFinite(p.averagePrice) ? p.averagePrice.toLocaleString(locale, { maximumFractionDigits: 2 }) : '—'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold tabular-nums">{money(p.value)}</div>
                  <div className={`text-xs tabular-nums ${p.unrealized >= 0 ? 'text-positive' : 'text-negative'}`}>{formatMoney(p.unrealized, locale, { sign: true })}</div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        {/* The interest-bearing savings account */}
        <Card id="savings" className="scroll-mt-20" title={savingsBank} subtitle={t('accounts.purpose.traderepublic')}>
          <div className="text-2xl font-semibold tabular-nums tracking-tight">{money(tr.balance)}</div>
          <div className="muted mt-1 text-xs">{tr.since ? t('portfolio.statusManual', { date: formatDate(tr.since) }) : t('accounts.noCheckIn')}</div>
          <InterestSection bankError={bankError === '1'} />
          {/* A new key per answer, so saving twice in a row scrolls twice. */}
          <ScrollToSection key={answered ? Date.now() : 'idle'} id="savings" force={answered} />
          <div className="mt-4">
            <LinesChart data={trChart} xKey="label" label={savingsBank} height={160} series={[{ key: 'value', name: t('portfolio.value'), color: accountColor('traderepublic') }]} />
          </div>
        </Card>

        {/* Day-to-day accounts */}
        <Card title={t('portfolio.otherAccounts')}>
          <ul className="divide-y divide-line/70">
            {(['ctt', 'revolut', 'meal_card', 'cash'] as const).filter((id) => visible.includes(id)).map((id) => (
              <li key={id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <AccountBadge id={id} label={accountName(id, t)} />
                  <span className="muted mt-1 block truncate text-xs">{t(`accounts.purpose.${id}`)}</span>
                </span>
                <span className="text-sm font-semibold tabular-nums">{money(balances[id].balance)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <details className="card mb-4 scroll-mt-20" id="check-in">
        <summary className="section-title cursor-pointer select-none">{t('accounts.checkIn')}</summary>
        <p className="muted mt-2 text-xs">{t('accounts.checkInHint')}</p>
        <form action={saveSnapshotAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label={t('portfolio.account')}>
            <select name="account" className="input">
              {visible.map((a) => (
                <option key={a} value={a}>
                  {accountName(a, t)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('common.date')}>
            <DateField name="date" defaultValue={todayISO()} required />
          </Field>
          <Field label={`${t('portfolio.value')} (€)`}>
            <AmountInput name="value" signed required className="input tabular-nums" />
          </Field>
          <Field label={`${t('portfolio.invested')} (€) · Trading 212`}>
            <AmountInput name="invested" className="input tabular-nums" />
          </Field>
          <Field label={t('common.notes')} className="sm:col-span-2">
            <input name="notes" className="input" />
          </Field>
          <p className="muted text-xs sm:col-span-2">{t('portfolio.investedHint')}</p>
          <div className="sm:col-span-2">
            <SubmitButton className="btn-primary">{t('common.save')}</SubmitButton>
          </div>
        </form>
      </details>

      {apiHistory.length > 0 && (
        <details className="card mb-4">
          <summary className="section-title cursor-pointer select-none">{t('t212.history')}</summary>
          <div className="mt-4 max-h-80 overflow-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead className="sticky top-0 bg-surface">
                <tr className="muted text-left text-xs">
                  <th className="pb-2 font-medium">{t('common.date')}</th>
                  <th className="pb-2 text-right font-medium">{t('t212.totalValue')}</th>
                  <th className="pb-2 text-right font-medium">{t('t212.investedCapital')}</th>
                  <th className="pb-2 text-right font-medium">{t('portfolio.unrealized')}</th>
                  <th className="pb-2 text-right font-medium">{t('portfolio.growth')}</th>
                </tr>
              </thead>
              <tbody>
                {[...apiHistory].reverse().map((h) => (
                  <tr key={h.date} className="table-row">
                    <td className="py-2">{formatDate(h.date)}</td>
                    <td className="py-2 text-right tabular-nums">{money(h.totalValue)}</td>
                    <td className="py-2 text-right tabular-nums">{money(h.invested)}</td>
                    <td className={`py-2 text-right tabular-nums ${h.unrealized >= 0 ? 'text-positive' : 'text-negative'}`}>{formatMoney(h.unrealized, locale, { sign: true })}</td>
                    <td className="py-2 text-right tabular-nums">{formatPercent(h.growthPct, locale, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <details className="card">
        <summary className="section-title cursor-pointer select-none">{t('portfolio.history')}</summary>
        {snapshots.length ? (
          // A list (not a wide table) so the delete action is always visible on a phone.
          <ul className="mt-3 divide-y divide-line/70">
            {[...snapshots].reverse().map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AccountBadge id={s.account} label={accountName(s.account, t)} size="xs" />
                    {s.notes === 'auto:trading212' && <span className="muted text-xs">API</span>}
                  </div>
                  <div className="muted mt-0.5 text-xs">{formatDate(s.date)}</div>
                </div>
                <span className="shrink-0 font-medium tabular-nums">{money(s.value)}</span>
                <form action={deleteSnapshotAction} className="shrink-0">
                  <input type="hidden" name="id" value={s.id} />
                  <ConfirmButton className="btn-danger !px-2.5 !py-1.5 text-xs">{t('common.delete')}</ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{t('common.noData')}</Empty>
        )}
      </details>
    </>
  );
}
