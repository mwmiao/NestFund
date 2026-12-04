'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { applyRestore, discardStaged, readBackupData, readStaged, stageImport } from '@/lib/backup';
import { emptyData, planRestore, type BTransaction } from '@/lib/backup-format';
import { MAX_BANK_ROWS, categoryFor, decodeStatement, parseBankRows, readBankTable, readMapping } from '@/lib/bank-csv';
import { tooMany } from '@/lib/rate-limit';
import { getSavingsBankName, listCategories } from '@/lib/repo';
import { historyHints, listRules } from '@/lib/rules-repo';
import { MAX_TEXT, clampText } from '@/lib/security';
import { asAccountId } from '@/lib/types';

// Matches the 10 MB request-body limit of server actions (next.config.ts).
const MAX_IMPORT_BYTES = 9 * 1024 * 1024;
const PAGE = '/transactions/import';
/** The choices made on the preview, carried from its form back into its address. */
const CHOICES = ['token', 'account', 'header', 'date', 'description', 'amount', 'debit', 'credit', 'flip', 'hints'] as const;

const field = (fd: FormData, name: string) => {
  const v = fd.get(name);
  return typeof v === 'string' ? v : null;
};

function previewHref(fd: FormData, error: string): string {
  const qs = new URLSearchParams();
  for (const name of CHOICES) {
    const v = field(fd, name);
    if (v != null) qs.set(name, v);
  }
  qs.set('error', error);
  return `${PAGE}?${qs}`;
}

/** Step 1: only stores the upload, decoded to text. Nothing in the database changes until the preview is confirmed. */
export async function stageBankAction(fd: FormData) {
  if (await tooMany('import-stage', 20, 10 * 60 * 1000)) redirect(`${PAGE}?error=rate`);
  const file = fd.get('file');
  const account = asAccountId(field(fd, 'account') ?? undefined);
  if (!account || !(file instanceof File) || file.size === 0 || file.size > MAX_IMPORT_BYTES || !/\.(csv|txt)$/i.test(file.name)) redirect(`${PAGE}?error=file`);
  const token = stageImport('bank', decodeStatement(await file.arrayBuffer()));
  redirect(`${PAGE}?token=${token}&account=${account}`);
}

/** Step 2: reads the staged statement again with the previewed columns and creates exactly the ticked rows. */
export async function confirmBankImportAction(fd: FormData) {
  if (await tooMany('import-confirm', 10, 10 * 60 * 1000)) redirect(previewHref(fd, 'rate'));
  const token = field(fd, 'token') ?? '';
  const staged = readStaged(token);
  if (!staged || staged.kind !== 'bank') redirect(`${PAGE}?error=expired`);
  const account = asAccountId(field(fd, 'account') ?? undefined);
  if (!account) redirect(previewHref(fd, 'none'));

  const table = readBankTable(staged.content);
  const { rows } = parseBankRows(table.rows, readMapping((name) => field(fd, name), null));
  const include = new Set(fd.getAll('include').map(String));
  const ticked = rows.filter((r) => include.has(String(r.row)));
  if (ticked.length === 0) redirect(previewHref(fd, 'none'));
  if (ticked.length > MAX_BANK_ROWS) redirect(previewHref(fd, 'tooMany'));

  const ctx = { rules: listRules(), history: historyHints(), categories: listCategories(), savingsBank: getSavingsBankName() };
  const useHints = field(fd, 'hints') === '1';
  const selected: BTransaction[] = ticked.map((row) => ({
    date: row.date,
    amount: row.amount,
    type: row.direction === 'in' ? 'income' : 'purchase',
    description: clampText(row.description, MAX_TEXT.description),
    category: categoryFor(row, account, ctx, useHints),
    subcategory: null,
    account,
    toAccount: null,
    paymentMethod: 'other',
    merchant: null,
    notes: null,
    recurring: false,
    recurrence: null,
    // The start of the day: a balance recorded that day already includes the movement, so it is not counted twice.
    createdAt: `${row.date} 00:00:00`,
  }));

  // An empty plan plus the ticked rows: planRestore on them would drop likely duplicates the user chose to keep.
  const plan = planRestore(emptyData(), readBackupData(null));
  plan.transactions.create = selected;
  const { backup, created } = applyRestore(plan, selected);
  discardStaged(token);
  revalidatePath('/', 'layout');
  redirect(`/settings/backup?imported=${created}-0&copy=${encodeURIComponent(backup)}`);
}
