import Link from 'next/link';
import { createBackupAction, saveBackupScheduleAction, stageImportAction, stageSavedBackupAction } from '@/app/backup-actions';
import { Alert, Card, PageHeader } from '@/components/ui';
import { getI18n, pageTitle } from '@/i18n/server';
import { listBackups, newestBackupMs } from '@/lib/backup';
import { SCHEDULE_MODES, getBackupSchedule } from '@/lib/backup-schedule';
import { formatDateTime } from '@/lib/dates';
import { restoreHref } from '@/lib/db-restore';
import { SubmitButton } from '@/components/SubmitButton';
import { GLYPHS, Icon } from '@/components/layout/Icon';

const DATASETS = ['transactions', 'accounts', 'snapshots', 'categories', 'budgets', 'goals', 't212'] as const;
const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export const generateMetadata = pageTitle('backup.title');
export default async function BackupPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; imported?: string; importError?: string; schedule?: string; restored?: string; restoreError?: string; copy?: string }>;
}) {
  const sp = await searchParams;
  const { t, locale } = await getI18n();
  const backups = listBackups();
  const lastAuto = newestBackupMs('auto');
  const [created, updated] = (sp.imported ?? '').split('-').map(Number);
  // After an import or a restore, the copy saved just before it is the way back.
  const undoHref = restoreHref(sp.copy);
  const undo = undoHref && (
    <>
      {' '}
      <Link href={undoHref} className="link">
        {t('backup.undo')}
      </Link>
    </>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={t('backup.title')}
        subtitle={
          <Link href="/settings" className="link">
            ← {t('settings.title')}
          </Link>
        }
      />

      <div className="mb-4 space-y-2 empty:hidden">
        {sp.created && <Alert tone="success">{t('backup.created')}</Alert>}
        {sp.schedule && <Alert tone="success">{t('backup.scheduleSaved')}</Alert>}
        {sp.imported && (
          <Alert tone="success">
            {t('backup.imported', { created: created || 0, updated: updated || 0 })}
            {undo}
          </Alert>
        )}
        {sp.restored && (
          <Alert tone="success">
            {t('backup.restored')}
            {undo}
          </Alert>
        )}
        {sp.importError && <Alert tone="danger">{t(`backup.importErrors.${sp.importError}`)}</Alert>}
        {sp.restoreError && <Alert tone="danger">{t(`backup.restoreErrors.${sp.restoreError}`)}</Alert>}
      </div>

      <Card title={t('backup.nowTitle')} subtitle={t('backup.nowHint')} className="mb-4">
        <form action={createBackupAction}>
          <SubmitButton className="btn-primary w-full sm:w-auto">{t('backup.now')}</SubmitButton>
        </form>
        {backups.length > 0 && (
          <ul className="mt-4 divide-y divide-line/70 border-t border-line/70">
            {backups.map((b) => (
              <li key={b.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span className="min-w-0 flex-1 break-all font-mono text-xs">{b.name}</span>
                <span className="muted text-xs">
                  {formatDateTime(b.modified, locale)} · {kb(b.size)}
                </span>
                {b.name.endsWith('.json') ? (
                  <span className="flex items-center gap-3">
                    <a href={`/api/backup/file?name=${encodeURIComponent(b.name)}`} className="link" download>
                      {t('backup.download')}
                    </a>
                    <form action={stageSavedBackupAction}>
                      <input type="hidden" name="name" value={b.name} />
                      <SubmitButton className="link">{t('backup.importSaved')}</SubmitButton>
                    </form>
                  </span>
                ) : (
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="muted text-xs">{t('backup.volumeOnly')}</span>
                    <Link href={restoreHref(b.name)!} className="link" prefetch={false}>
                      {t('backup.restore')}
                    </Link>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t('backup.scheduleTitle')} subtitle={t('backup.scheduleHint')} className="mb-4">
        <form action={saveBackupScheduleAction} className="flex flex-wrap items-end gap-2">
          <label className="block min-w-0 flex-1 basis-48">
            <span className="label">{t('backup.scheduleMode')}</span>
            <select name="mode" defaultValue={getBackupSchedule()} className="input">
              {SCHEDULE_MODES.map((m) => (
                <option key={m} value={m}>
                  {t(`backup.scheduleModes.${m}`)}
                </option>
              ))}
            </select>
          </label>
          <SubmitButton className="btn-secondary">{t('common.save')}</SubmitButton>
        </form>
        <p className="muted mt-3 text-xs">
          {lastAuto === null ? t('backup.scheduleNever') : t('backup.scheduleLast', { when: formatDateTime(new Date(lastAuto).toISOString(), locale) })}
        </p>
      </Card>

      <Card title={t('backup.exportTitle')} subtitle={t('backup.exportHint')} className="mb-4">
        <form method="get" action="/api/backup/export" className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="label">{t('backup.from')}</span>
              <input type="date" name="from" className="input" />
            </label>
            <label className="block">
              <span className="label">{t('backup.to')}</span>
              <input type="date" name="to" className="input" />
            </label>
          </div>
          <p className="muted text-xs">{t('backup.periodHint')}</p>
          <div>
            <button name="format" value="json" className="btn-primary w-full sm:w-auto">
              <Icon d={GLYPHS.download} className="h-4 w-4" />
              {t('backup.exportJson')}
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2 border-t border-line/70 pt-4">
            <label className="block min-w-0 flex-1 basis-48">
              <span className="label">{t('backup.csvDataset')}</span>
              <select name="dataset" className="input">
                {DATASETS.map((d) => (
                  <option key={d} value={d}>
                    {t(`backup.datasets.${d}`)}
                  </option>
                ))}
              </select>
            </label>
            <button name="format" value="csv" className="btn-secondary">
              <Icon d={GLYPHS.download} className="h-4 w-4" />
              {t('backup.exportCsv')}
            </button>
          </div>
        </form>
        <p className="muted mt-3 text-xs">{t('backup.noSecrets')}</p>
      </Card>

      <Card title={t('backup.importTitle')} subtitle={t('backup.importHint')} className="mb-4">
        <form action={stageImportAction} className="space-y-3">
          <input
            type="file"
            name="file"
            accept=".json,.csv,application/json,text/csv"
            required
            className="block w-full text-sm file:mr-3 file:rounded-control file:border-0 file:bg-raised file:px-3 file:py-2 file:text-sm file:text-ink"
          />
          <SubmitButton className="btn-secondary w-full sm:w-auto">⬆ {t('backup.preview')}</SubmitButton>
        </form>
        <p className="muted mt-3 text-xs">{t('backup.previewFirst')}</p>
        <p className="mt-3 text-sm">
          <Link href="/transactions/import" className="link">
            {t('bank.link')}
          </Link>
        </p>
      </Card>

      <p className="mb-3 text-sm">
        <Link href="/setup#reset" className="link text-negative">{t('setup.resetTitle')}</Link>
      </p>
      <p className="muted text-xs">{t('backup.readmeNote')}</p>
    </div>
  );
}
