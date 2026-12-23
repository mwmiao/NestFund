import Link from 'next/link';
import { saveAllBalancesAction } from '@/app/actions';
import { AccountBadge } from '@/components/AccountBadge';
import { AmountInput } from '@/components/AmountInput';
import { SubmitButton } from '@/components/SubmitButton';
import { Alert, Card, Field, PageHeader } from '@/components/ui';
import { getI18n, pageTitle } from '@/i18n/server';
import { formatDate } from '@/lib/dates';
import { formatMoney, toInputDecimal } from '@/lib/format';
import { accountName } from '@/lib/labels';
import { etfSummary } from '@/lib/portfolio';
import { accountBalances, visibleAccounts } from '@/lib/repo';
import { getT212Status } from '@/lib/t212';

export const generateMetadata = pageTitle('balances.title');
export default async function BalancesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { t, locale } = await getI18n();
  const balances = accountBalances();
  const accounts = visibleAccounts();
  const t212 = getT212Status();
  const apiSynced = t212.connected && etfSummary(balances.trading212, t212).source === 'api';
  const isSynced = (a: string) => a === 'trading212' && apiSynced;
  const firstTyped = accounts.find((a) => !isSynced(a));

  return (
    <div className="max-w-3xl">
      <PageHeader title={t('balances.title')} subtitle={t('balances.hint')} />

      <div className="mb-4 empty:hidden">{(error === 'amount' || error === 'none') && <Alert tone="danger">{t(`balances.errors.${error}`)}</Alert>}</div>

      <Card>
        <form action={saveAllBalancesAction} className="space-y-4">
          {accounts.map((a) => {
            const b = balances[a];
            const name = accountName(a, t);
            return (
              <div key={a} className="space-y-2">
                <div className="grid grid-cols-[1fr_9rem] items-center gap-3">
                  <div className="min-w-0">
                    <AccountBadge id={a} label={name} />
                    <div className="muted mt-1 text-xs">{b.since ? t('balances.lastCheckIn', { date: formatDate(b.since) }) : t('balances.noCheckIn')}</div>
                  </div>
                  {isSynced(a) ? (
                    <div className="figure text-right font-semibold">{formatMoney(b.balance, locale)}</div>
                  ) : (
                    <AmountInput
                      name={`value_${a}`}
                      signed
                      autoFocus={a === firstTyped}
                      enterKeyHint="done"
                      id={`balance-${a}`}
                      placeholder={`${toInputDecimal(b.balance)} €`}
                      aria-label={`${name} (€)`}
                      className="input tabular-nums"
                    />
                  )}
                </div>
                {isSynced(a) && <p className="muted text-xs">{t('dashboard.apiSyncedHint')}</p>}
                {a === 'trading212' && !apiSynced && (
                  <Field label={`${t('t212.investedCapital')} (€)`}>
                    <AmountInput name="invested_trading212" enterKeyHint="done" placeholder={b.since ? toInputDecimal(b.invested) : undefined} className="input tabular-nums" />
                  </Field>
                )}
              </div>
            );
          })}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Link href="/" className="btn-secondary">
              {t('common.cancel')}
            </Link>
            <SubmitButton className="btn-primary">{t('common.save')}</SubmitButton>
          </div>
        </form>
      </Card>
    </div>
  );
}
