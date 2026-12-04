import Link from 'next/link';
import { redirect } from 'next/navigation';
import { restoreDbAction } from '@/app/backup-actions';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Alert, Card, PageHeader } from '@/components/ui';
import { getI18n, pageTitle } from '@/i18n/server';
import { PREVIEW_TABLES, inspectCopy } from '@/lib/db-restore';

/** Read-only: compares a database copy with the current data. Nothing is replaced until the form is confirmed. */
export const generateMetadata = pageTitle('backup.restoreTitle');
export default async function RestorePreviewPage({ searchParams }: { searchParams: Promise<{ name?: string }> }) {
  const { name = '' } = await searchParams;
  const { t } = await getI18n();
  const seen = inspectCopy(name);
  if (!seen.ok) redirect(`/settings/backup?restoreError=${seen.error}`);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t('backup.restoreTitle')} subtitle={<span className="break-all font-mono text-xs">{name}</span>} />

      <div className="mb-4">
        <Alert tone="warning">{t('backup.restoreWarn')}</Alert>
      </div>

      <Card>
        <table className="w-full text-sm">
          <thead>
            <tr className="muted text-xs">
              <td />
              <th scope="col" className="pb-2 pl-3 text-right font-medium">{t('backup.inCopy')}</th>
              <th scope="col" className="pb-2 pl-3 text-right font-medium">{t('backup.current')}</th>
            </tr>
          </thead>
          <tbody>
            {PREVIEW_TABLES.map((table) => (
              <tr key={table} className="table-row">
                <th scope="row" className="py-2 text-left font-normal">{t(`backup.sections.${table === 'budget_items' ? 'budgetItems' : table}`)}</th>
                <td className="py-2 pl-3 text-right tabular-nums">{seen.copy[table]}</td>
                <td className="py-2 pl-3 text-right tabular-nums">{seen.current[table]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted mt-3 text-xs">{t('backup.restoreReceipts', { n: seen.receipts })}</p>
        {seen.t212 && <p className="muted mt-1 text-xs">{t('backup.restoreT212')}</p>}
      </Card>

      <form action={restoreDbAction} className="mt-5 space-y-3">
        <input type="hidden" name="name" value={name} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="confirm" value="1" required className="h-4 w-4 accent-rose-600" />
          {t('backup.restoreConfirm')}
        </label>
        <div className="flex flex-wrap gap-2">
          <ConfirmButton validate message={t('backup.restoreAsk')} className="btn min-h-12 flex-1 border border-negative/40 text-negative hover:bg-negative/10 sm:flex-none">
            {t('backup.restoreButton')}
          </ConfirmButton>
          <Link href="/settings/backup" className="btn-ghost flex-1 sm:flex-none">
            {t('common.cancel')}
          </Link>
        </div>
      </form>
    </div>
  );
}
