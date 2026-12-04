import Link from 'next/link';
import { redirect } from 'next/navigation';
import { confirmBankImportAction, stageBankAction } from '@/app/bank-import-actions';
import { SubmitButton } from '@/components/SubmitButton';
import { Alert, Badge, Card, Field, PageHeader } from '@/components/ui';
import { getI18n, pageTitle } from '@/i18n/server';
import { readBackupData, readStaged } from '@/lib/backup';
import { categoryRef } from '@/lib/backup-format';
import { HEADER_SEARCH_ROWS, MAX_BANK_ROWS, categoryFor, findPossibleDuplicates, isMapped, parseBankRows, readBankTable, readMapping } from '@/lib/bank-csv';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { accountName, categoryName } from '@/lib/labels';
import { listCategories, visibleAccounts } from '@/lib/repo';
import { historyHints, listRules } from '@/lib/rules-repo';
import { asAccountId, type AccountId } from '@/lib/types';

const INVALID_SHOWN = 20;

/** Choose a file, confirm its columns, review every row. Nothing is written until the rows are confirmed. */
export const generateMetadata = pageTitle('bank.title');
export default async function BankImportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { t, locale } = await getI18n();
  const header = (
    <PageHeader
      title={t('bank.title')}
      subtitle={
        <Link href="/transactions" className="link">
          ← {t('tx.title')}
        </Link>
      }
    />
  );
  const error = sp.error && (
    <div className="mb-4">
      <Alert tone="danger">{t(`bank.errors.${sp.error}`)}</Alert>
    </div>
  );
  const accountOptions = (accounts: AccountId[]) =>
    accounts.map((a) => (
      <option key={a} value={a}>
        {accountName(a, t)}
      </option>
    ));

  if (!sp.token) {
    return (
      <div className="mx-auto max-w-3xl">
        {header}
        {error}
        <Card title={t('bank.uploadTitle')} subtitle={t('bank.uploadHint')}>
          <form action={stageBankAction} className="space-y-3">
            <Field label={t('bank.account')}>
              <select name="account" className="input" required>
                {accountOptions(visibleAccounts())}
              </select>
            </Field>
            <Field label={t('bank.file')}>
              <input
                type="file"
                name="file"
                accept=".csv,.txt,text/csv,text/plain"
                required
                className="block w-full text-sm file:mr-3 file:rounded-control file:border-0 file:bg-raised file:px-3 file:py-2 file:text-sm file:text-ink"
              />
            </Field>
            <SubmitButton className="btn-primary w-full sm:w-auto">{t('bank.preview')}</SubmitButton>
          </form>
          <p className="muted mt-3 text-xs">{t('backup.previewFirst')}</p>
        </Card>
      </div>
    );
  }

  const token = sp.token;
  const staged = readStaged(token);
  if (!staged || staged.kind !== 'bank') redirect(`/transactions/import?error=expired`);

  const accounts = visibleAccounts();
  const account = asAccountId(sp.account) ?? accounts[0] ?? 'ctt';
  const table = readBankTable(staged.content);
  const mapping = readMapping((name) => sp[name], table.guess);
  const useHints = sp.hints === '1';
  const mapped = isMapped(mapping);
  const { rows, invalid } = mapped ? parseBankRows(table.rows, mapping) : { rows: [], invalid: [] };
  const tooMany = rows.length > MAX_BANK_ROWS;
  const duplicates = findPossibleDuplicates(rows, readBackupData(null).transactions, account);
  const categories = listCategories();
  const ctx = { rules: listRules(), history: historyHints(), categories };
  const byRef = new Map(categories.map((c) => [categoryRef(c), c]));
  const columns = table.rows[mapping.header] ?? [];
  const hidden: Record<string, string | number> = {
    token,
    account,
    header: mapping.header,
    date: mapping.date,
    description: mapping.description,
    amount: mapping.amount ?? '',
    debit: mapping.debit ?? '',
    credit: mapping.credit ?? '',
    flip: mapping.flip ? '1' : '',
    hints: useHints ? '1' : '',
  };

  const columnSelect = (name: 'date' | 'description' | 'amount' | 'debit' | 'credit', value: number | null) => (
    <Field label={t(`bank.columns.${name}`)}>
      <select name={name} defaultValue={value != null && value >= 0 && value < columns.length ? value : ''} className="input">
        <option value="">{t('bank.noColumn')}</option>
        {columns.map((cell, i) => (
          <option key={i} value={i}>
            {i + 1}. {cell.trim() || '—'}
          </option>
        ))}
      </select>
    </Field>
  );

  return (
    <div className="mx-auto max-w-3xl">
      {header}
      {error}

      <Card title={t('bank.mappingTitle')} subtitle={t('bank.mappingHint')} className="mb-4">
        {/* A plain GET form: the choices live in the address and nothing is written. */}
        <form method="get" className="space-y-3">
          <input type="hidden" name="token" value={token} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('bank.account')}>
              <select name="account" defaultValue={account} className="input">
                {accountOptions(visibleAccounts([account]))}
              </select>
            </Field>
            <Field label={t('bank.headerRow')} className="min-w-0">
              <select name="header" defaultValue={mapping.header} className="input">
                {table.rows.slice(0, HEADER_SEARCH_ROWS).map((cells, i) => (
                  <option key={i} value={i}>
                    {i + 1}. {cells.join(' · ').slice(0, 80)}
                  </option>
                ))}
              </select>
            </Field>
            {columnSelect('date', mapping.date)}
            {columnSelect('description', mapping.description)}
            {columnSelect('amount', mapping.amount)}
            {columnSelect('debit', mapping.debit)}
            {columnSelect('credit', mapping.credit)}
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="flip" value="1" defaultChecked={mapping.flip} className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t('bank.flip')}</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="hints" value="1" defaultChecked={useHints} className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t('bank.hints')}</span>
          </label>
          <button className="btn-secondary w-full sm:w-auto">{t('bank.update')}</button>
        </form>
      </Card>

      {!mapped && <Alert tone="info">{t('bank.chooseColumns')}</Alert>}
      {tooMany && <Alert tone="danger">{t('bank.errors.tooMany', { max: MAX_BANK_ROWS })}</Alert>}

      {mapped && !tooMany && (
        <Card title={t('bank.rowsTitle')} subtitle={t('bank.counts', { selected: rows.length - duplicates.size, duplicates: duplicates.size, invalid: invalid.length })} className="mb-4">
          <p className="muted mb-3 text-xs">{t('bank.note')}</p>
          {rows.length === 0 ? (
            <p className="text-sm">{t('bank.noRows')}</p>
          ) : (
            // Keyed by the choices, so the ticks start afresh whenever they change.
            <form key={JSON.stringify(hidden)} action={confirmBankImportAction}>
              {Object.entries(hidden).map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
              <ul className="mb-4 divide-y divide-line/70 border-y border-line/70">
                {rows.map((r) => {
                  const ref = categoryFor(r, account, ctx, useHints);
                  const duplicate = duplicates.has(r.row);
                  return (
                    <li key={r.row}>
                      <label className="flex cursor-pointer items-start gap-3 py-2.5 text-sm">
                        <input type="checkbox" name="include" value={r.row} defaultChecked={!duplicate} className="mt-0.5 h-5 w-5 shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words">{r.description}</span>
                          <span className="muted block text-xs">
                            {formatDate(r.date)} · {t(r.direction === 'in' ? 'bank.income' : 'bank.spending')} · {categoryName(ref ? byRef.get(ref) : null, t)}
                          </span>
                          {duplicate && <Badge tone="caution">{t('bank.duplicate')}</Badge>}
                        </span>
                        <span className={`figure shrink-0 whitespace-nowrap font-semibold ${r.direction === 'in' ? 'text-positive' : ''}`}>
                          {formatMoney(r.direction === 'in' ? r.amount : -r.amount, locale, { sign: true })}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <SubmitButton className="btn-primary min-h-12 w-full sm:w-auto">{t('bank.confirm')}</SubmitButton>
              <p className="muted mt-3 text-xs">{t('bank.safety')}</p>
            </form>
          )}
        </Card>
      )}

      {invalid.length > 0 && (
        <Card title={t('bank.invalidTitle')} subtitle={t('bank.invalidHint', { n: invalid.length })} className="mb-4">
          <ul className="space-y-0.5 text-sm">
            {invalid.slice(0, INVALID_SHOWN).map((r) => (
              <li key={r.row}>{t('bank.invalidRow', { row: r.row, reason: t(`bank.reasons.${r.reason}`) })}</li>
            ))}
          </ul>
          {invalid.length > INVALID_SHOWN && <p className="muted mt-1 text-xs">{t('backup.andMore', { n: invalid.length - INVALID_SHOWN })}</p>}
        </Card>
      )}

      <p className="mt-4 text-sm">
        <Link href="/transactions/import" className="link">
          {t('bank.otherFile')}
        </Link>
      </p>
    </div>
  );
}
