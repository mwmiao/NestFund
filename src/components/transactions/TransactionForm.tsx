'use client';

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { saveTransactionAction } from '@/app/actions';
import { useAccounts } from '@/components/AccountsProvider';
import { AmountInput } from '@/components/AmountInput';
import { SubmitButton } from '@/components/SubmitButton';
import { Field } from '@/components/ui';
import { useI18n } from '@/i18n/client';
import { splitCategoriesForKind, suggestCategory, type HistoryHints, type RuleLike } from '@/lib/categorize';
import { accountName } from '@/lib/labels';
import type { RecentEntry } from '@/lib/tx-recent';
import { TX_FORM_ERROR_MESSAGE, transferNeedsDestination, type TxFormError } from '@/lib/tx-form-error';
import { ACCOUNTS, PAYMENT_METHODS, RECURRENCES, TX_TYPES, isSpending, type AccountId, type Transaction, type TxType, accountColor } from '@/lib/types';
import { DateField } from '@/components/DateField';

type Kind = 'spending' | 'income' | 'transfer';
const KINDS: Kind[] = ['spending', 'income', 'transfer'];
const SPEND_TYPES: TxType[] = ['purchase', 'expense', 'payment'];
const kindOf = (type: TxType): Kind => (type === 'income' || type === 'transfer' ? type : 'spending');

export interface CategoryOption {
  id: number;
  key: string | null;
  label: string;
  color: string;
  kind?: string;
}

/** Account suggested when a category is picked, until the user chooses an account themself. */
const SUGGESTED_ACCOUNT: Record<string, AccountId> = {
  food: 'meal_card',
  restaurants: 'meal_card',
  gaming: 'revolut',
  collectibles: 'revolut',
  cosplay: 'revolut',
  leisure: 'revolut',
  clothing: 'revolut',
  travel: 'revolut',
  tech: 'revolut',
};

function shiftDay(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function AccountChips({ name, value, onChange, exclude, accounts }: { name: string; value: AccountId | ''; onChange: (a: AccountId) => void; exclude?: AccountId; accounts: readonly AccountId[] }) {
  const { t } = useI18n();
  const shown = accounts.filter((a) => a !== exclude);
  // Empty cells in the last row (two columns on a phone, three from `sm` up) are taken by the last account.
  const gapsNarrow = (2 - (shown.length % 2)) % 2;
  const gapsWide = (3 - (shown.length % 3)) % 3;
  // The rounded box clips its cells, so the focus ring is drawn inside each one.
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-control border border-line bg-line sm:grid-cols-3" role="radiogroup">
      <input type="hidden" name={name} value={value} />
      {shown.map((a, index) => {
        const active = a === value;
        // The last account stretches across the empty cells of its row, so no blank box is left looking like a missing option.
        const last = index === shown.length - 1;
        const stretch = last ? `${gapsNarrow === 1 ? 'col-span-2' : ''} ${gapsWide === 2 ? 'sm:col-span-3' : gapsWide === 1 ? 'sm:col-span-2' : 'sm:col-span-1'}` : '';
        return (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(a)}
            className={`${stretch} relative flex min-h-12 min-w-0 items-center gap-2 px-2 py-1 text-left text-[13px] font-medium leading-tight transition focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-offset-0 ${active ? 'bg-brand-700 text-white focus-visible:ring-white outline outline-2 -outline-offset-2 outline-control-edge' : 'bg-surface text-subtle hover:text-ink focus-visible:ring-ink'}`}
          >
            <span className="h-2.5 w-2.5 shrink-0" style={{ background: accountColor(a) }} aria-hidden />
            {/* A long name wraps rather than being cut: two accounts must never look alike. */}
            <span className="min-w-0 break-words">{accountName(a, t)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function TransactionForm({
  categories,
  transaction,
  today,
  back,
  merchants = [],
  recents = [],
  subcategories = [],
  defaultAccount = 'ctt',
  defaultIncomeAccount = 'ctt',
  initialType,
  initialDate,
  topCategoryIds = [],
  suggest,
  error,
}: {
  categories: CategoryOption[];
  transaction?: Transaction | null;
  today: string;
  back: string;
  merchants?: string[];
  recents?: RecentEntry[];
  subcategories?: string[];
  defaultAccount?: AccountId;
  defaultIncomeAccount?: AccountId;
  initialType?: string;
  initialDate?: string;
  topCategoryIds?: number[];
  /** Rules + history used to suggest a category; suggestions are only ever offered, never applied on their own. */
  suggest?: { rules: RuleLike[]; history: HistoryHints; savingsBank?: string };
  error?: TxFormError | null;
}) {
  const { t } = useI18n();
  const accounts = useAccounts([transaction?.account, transaction?.toAccount].filter((a): a is AccountId => !!a));
  const initial = transaction?.type ?? (TX_TYPES.includes(initialType as never) ? (initialType as TxType) : 'purchase');
  // Purchase / expense / payment behave the same; the main toggle is spending · income · transfer.
  const [kind, setKind] = useState<Kind>(kindOf(initial));
  const [spendType, setSpendType] = useState<TxType>(isSpending(initial) ? initial : 'purchase');
  const type: TxType = kind === 'spending' ? spendType : kind;
  const [categoryId, setCategoryId] = useState<string>(transaction?.categoryId ? String(transaction.categoryId) : '');
  const [account, setAccount] = useState<AccountId>(transaction?.account ?? (kindOf(initial) === 'income' ? defaultIncomeAccount : defaultAccount));
  const [toAccount, setToAccount] = useState<AccountId | ''>(transaction?.toAccount ?? '');
  const [needsDestination, setNeedsDestination] = useState(false);
  const [accountTouched, setAccountTouched] = useState(!!transaction);
  const [description, setDescription] = useState(transaction?.description ?? '');
  const [merchant, setMerchant] = useState(transaction?.merchant ?? '');
  const [date, setDate] = useState(transaction?.date ?? initialDate ?? today);
  const [recurring, setRecurring] = useState(transaction?.recurring ?? false);
  const isTransfer = type === 'transfer';
  const { fitting, others } = splitCategoriesForKind(categories, kind);
  const topCategories = topCategoryIds.map((id) => categories.find((c) => c.id === id)).filter((c): c is CategoryOption => !!c);
  // Spending: the six most used. Income / transfer: the few categories that fit (salary, income / investment, savings).
  const chipCategories = kind === 'spending' ? topCategories : fitting.slice(0, 6);
  // One category control at a time: the full list appears on request, or when the chips cannot show the current choice.
  const [allCategories, setAllCategories] = useState(false);
  const showSelect = allCategories || chipCategories.length === 0 || (!!categoryId && !chipCategories.some((c) => String(c.id) === categoryId));
  const changeKind = (next: Kind) => {
    setKind(next);
    if (transaction) return;
    const selected = categories.find((c) => String(c.id) === categoryId);
    if (selected && !splitCategoriesForKind([selected], next).fitting.length) setCategoryId('');
    if (!accountTouched) setAccount(next === 'income' ? defaultIncomeAccount : defaultAccount);
  };
  const pickCategory = (value: string) => {
    setCategoryId(value);
    const key = categories.find((c) => String(c.id) === value)?.key;
    if (!accountTouched && !isTransfer && key && SUGGESTED_ACCOUNT[key]) setAccount(SUGGESTED_ACCOUNT[key]);
  };
  // The suggestion scans the user's history, so it runs on the deferred text: typing stays instant, the hint follows a moment later.
  const typedDescription = useDeferredValue(description);
  const typedMerchant = useDeferredValue(merchant);
  const categoryLikes = useMemo(() => categories.map((c) => ({ id: c.id, key: c.key, kind: c.kind ?? 'expense' })), [categories]);
  const suggestion = useMemo(
    () => (suggest && !categoryId ? suggestCategory({ description: typedDescription, merchant: typedMerchant, account, kind }, { ...suggest, categories: categoryLikes }) : null),
    [suggest, categoryId, typedDescription, typedMerchant, account, kind, categoryLikes],
  );
  const suggested = suggestion ? categories.find((c) => c.id === suggestion.categoryId) : undefined;
  const yesterday = shiftDay(today, -1);
  // One-tap repeat: only for a new expense, and only while nothing was typed yet.
  const recentChips = !transaction && kind === 'spending' && !description.trim() ? recents.slice(0, 3) : [];
  const applyRecent = (r: RecentEntry) => {
    setDescription(r.description);
    if (r.categoryId != null && categories.some((c) => c.id === r.categoryId)) setCategoryId(String(r.categoryId));
    if (accounts.includes(r.account as AccountId)) {
      setAccount(r.account as AccountId);
      setAccountTouched(true);
    }
  };
  const hasDetails = !!(transaction && (transaction.merchant || transaction.subcategory || transaction.notes || transaction.attachment || transaction.recurring));

  return (
    <form
      action={saveTransactionAction}
      className="space-y-4"
      onSubmit={(e) => {
        if (transferNeedsDestination(type, account, toAccount)) {
          e.preventDefault();
          setNeedsDestination(true);
          document.getElementById('tx-to-account')?.scrollIntoView({ block: 'center' });
          return;
        }
        // Description is optional in the UI: fall back to the merchant, the category or the type so a log takes seconds.
        const f = e.currentTarget.elements;
        const desc = f.namedItem('description') as HTMLInputElement | null;
        if (desc && !desc.value.trim()) {
          const merchant = (f.namedItem('merchant') as HTMLInputElement | null)?.value.trim();
          desc.value = merchant || categories.find((c) => String(c.id) === categoryId)?.label || t(`tx.kinds.${kind}`);
        }
      }}
    >
      {transaction && <input type="hidden" name="id" value={transaction.id} />}
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="type" value={type} />

      {error && (
        <p role="alert" className="rounded-control border border-negative/30 bg-negative/10 px-3 py-2 text-sm">
          {t(TX_FORM_ERROR_MESSAGE[error])}
        </p>
      )}

      {/* Equal thirds, except that a label too long for its third takes the room it needs. */}
      <div className="flex gap-1 rounded-control bg-raised p-1" role="radiogroup" aria-label={t('tx.type')}>
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => changeKind(k)}
            className={`min-h-11 flex-1 whitespace-nowrap rounded-control px-1 py-2 text-[13px] font-medium transition sm:text-sm ${kind === k ? 'bg-surface text-ink shadow-sm' : 'text-subtle hover:text-ink'}`}
          >
            {t(`tx.kinds.${k}`)}
          </button>
        ))}
      </div>

      <div>
        <Field label={`${t('common.amount')} (€)`}>
          <AmountInput
            name="amount"
            required
            autoComplete="off"
            placeholder="0,00"
            defaultValue={transaction ? String(transaction.amount).replace('.', ',') : ''}
            className="input !py-3 text-3xl font-semibold tabular-nums tracking-tight sm:text-2xl"
            autoFocus={!transaction}
          />
        </Field>
      </div>

      <div>
        <Field label={t('tx.description')}>
          <input name="description" list="tx-descriptions" value={description} onChange={(e) => setDescription(e.target.value)} enterKeyHint="done" placeholder={t('tx.descriptionPlaceholder')} className="input" />
          <datalist id="tx-descriptions">
            {recents.map((r) => (
              <option key={r.description} value={r.description} />
            ))}
          </datalist>
        </Field>
        {recentChips.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={t('tx.recent')}>
            <span className="muted text-xs">{t('tx.recent')}</span>
            {recentChips.map((r) => (
              <button key={r.description} type="button" onClick={() => applyRecent(r)} className="chip max-w-[11rem]">
                <span className="truncate">{r.description}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <span className="label">{t('tx.category')}</span>
        {suggestion && suggested && (
          <button
            type="button"
            onClick={() => pickCategory(String(suggested.id))}
            className="mb-2 flex min-h-12 w-full items-center gap-3 rounded-control border border-brand-500/40 bg-brand-500/10 px-3 py-2 text-left transition active:scale-[0.99]"
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: suggested.color }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {t('tx.suggestFor')}: {suggested.label}
              </span>
              <span className="muted block truncate text-xs">
                {t(suggestion.source === 'rule' ? 'tx.suggestRule' : suggestion.source === 'history' ? 'tx.suggestHistory' : 'tx.suggestKeyword', { text: suggestion.matched })}
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white">{t('tx.suggestAccept')}</span>
          </button>
        )}
        {chipCategories.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {chipCategories.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={categoryId === String(c.id)}
                onClick={() => pickCategory(String(c.id))}
                className={`chip ${categoryId === String(c.id) ? 'chip-active' : ''}`}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: c.color }} aria-hidden />
                {c.label}
              </button>
            ))}
            {!showSelect && (
              <button type="button" className="chip" onClick={() => setAllCategories(true)}>
                {t('tx.moreCategories')}
              </button>
            )}
          </div>
        )}
        {/* Always rendered, so its value is always submitted; only hidden while the chips are enough. */}
        <select name="categoryId" value={categoryId} aria-label={t('tx.category')} className={`input ${showSelect ? '' : 'hidden'}`} onChange={(e) => pickCategory(e.target.value)}>
          <option value="">{t('tx.noCategory')}</option>
          {fitting.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
          {others.length > 0 && (
            <optgroup label={t('tx.otherCategories')}>
              {others.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <Link href="/transactions/categories" className="link mt-1 inline-block text-xs">
          {t('tx.manageCategories')}
        </Link>
      </div>

      <div>
        <span className="label">{isTransfer ? t('tx.fromAccount') : t('tx.account')}</span>
        <AccountChips
          name="account"
          accounts={accounts}
          value={account}
          onChange={(a) => {
            setAccount(a);
            setAccountTouched(true);
            if (a === toAccount) setToAccount('');
          }}
        />
      </div>
      {isTransfer && (
        <div id="tx-to-account">
          <span className="label">{t('tx.toAccount')}</span>
          <AccountChips
            name="toAccount"
            accounts={accounts}
            value={toAccount}
            onChange={(a) => {
              setToAccount(a);
              setNeedsDestination(false);
            }}
            exclude={account}
          />
          {needsDestination && (
            <p role="alert" className="mt-2 rounded-control border border-negative/30 bg-negative/10 px-3 py-2 text-sm">
              {t(TX_FORM_ERROR_MESSAGE.transfer)}
            </p>
          )}
          <p className="muted mt-1 text-xs">{t('tx.transferNote')}</p>
        </div>
      )}

      <div>
        <span className="label">{t('common.date')}</span>
        <div className="flex flex-wrap items-center gap-2">
          {[
            [today, t('common.today')],
            [yesterday, t('common.yesterday')],
          ].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={date === value} onClick={() => setDate(value)} className={`chip !min-h-11 !px-3.5 !text-[13px] ${date === value ? 'chip-active' : ''}`}>
              {label}
            </button>
          ))}
          <DateField name="date" required value={date} onValueChange={setDate} aria-label={t('common.date')} className="input min-w-0" />
        </div>
      </div>

      <details open={hasDetails} className="rounded-control border border-line px-3 py-2">
        <summary className="cursor-pointer select-none py-1 text-sm font-medium">{t('tx.moreDetails')}</summary>
        <div className="mt-3 space-y-4 pb-2">
          <Field label={`${t('tx.merchant')} (${t('common.optional')})`}>
            <input name="merchant" list="merchants" enterKeyHint="done" value={merchant} onChange={(e) => setMerchant(e.target.value)} className="input" />
            <datalist id="merchants">
              {merchants.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          {kind === 'spending' && (
            <Field label={t('tx.spendType')}>
              <select value={spendType} onChange={(e) => setSpendType(e.target.value as TxType)} className="input">
                {SPEND_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {t(`tx.types.${tp}`)}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('tx.paymentMethod')}>
              <select name="paymentMethod" defaultValue={transaction?.paymentMethod ?? (isTransfer ? 'transfer' : 'card')} key={isTransfer ? 'tr' : 'x'} className="input">
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`tx.methods.${m}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`${t('tx.subcategory')} (${t('common.optional')})`}>
              <input name="subcategory" list="subcategories" defaultValue={transaction?.subcategory ?? ''} className="input" />
              <datalist id="subcategories">
                {subcategories.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </Field>
          </div>

          <Field label={t('common.notes')}>
            <textarea name="notes" rows={2} defaultValue={transaction?.notes ?? ''} className="input" />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <span className="label">
                {t('tx.attachment')} ({t('common.optional')})
              </span>
              <input
                type="file"
                name="attachment"
                aria-label={t('tx.attachment')}
                accept="image/*,application/pdf"
                className="block w-full text-sm file:mr-3 file:rounded-control file:border-0 file:bg-raised file:px-3 file:py-2 file:text-sm file:text-ink"
              />
              {transaction?.attachment && (
                <div className="mt-2 flex items-center gap-3 text-xs">
                  <a href={`/api/attachments/${encodeURIComponent(transaction.attachment)}`} target="_blank" rel="noreferrer" className="link">
                    {t('tx.attachmentCurrent')}
                  </a>
                  <label className="flex min-h-11 items-center gap-1">
                    <input type="checkbox" name="removeAttachment" value="1" /> {t('tx.removeAttachment')}
                  </label>
                </div>
              )}
            </div>
            <div>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" name="recurring" value="1" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
                {t('tx.recurring')}
              </label>
              {recurring && (
                <div className="mt-2">
                  <select name="recurrence" defaultValue={transaction?.recurrence ?? 'monthly'} className="input" aria-label={t('tx.recurrence')}>
                    {RECURRENCES.map((r) => (
                      <option key={r} value={r}>
                        {t(`tx.recurrences.${r}`)}
                      </option>
                    ))}
                  </select>
                  <p className="muted mt-1 text-xs">{t('tx.recurringHint')}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </details>

      {/* The bar wraps when the labels do not fit on one line (wide faces on narrow phones): Save then takes its own row. */}
      <div className="sticky bottom-[calc(3.6rem+env(safe-area-inset-bottom))] -mx-4 flex flex-wrap gap-2 border-t border-line bg-surface/95 px-4 py-2.5 backdrop-blur sm:static sm:mx-0 sm:justify-end sm:border-0 sm:bg-transparent sm:p-0">
        <Link href={back} className={`btn-ghost order-1 sm:flex-none ${transaction ? 'flex-1' : '!px-2 sm:!px-3'}`}>
          {t('common.cancel')}
        </Link>
        <SubmitButton className={`btn-primary order-3 min-h-12 !px-3 sm:flex-none sm:!px-4 ${transaction ? 'flex-[2]' : 'flex-1'}`}>{t('common.save')}</SubmitButton>
        {!transaction && (
          <SubmitButton name="again" value="1" className="btn-secondary order-2 min-h-12 flex-1 whitespace-nowrap !px-2 sm:flex-none sm:!px-4">
            {t('tx.saveAndNew')}
          </SubmitButton>
        )}
      </div>
    </form>
  );
}
