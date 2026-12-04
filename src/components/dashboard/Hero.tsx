import Link from 'next/link';
import { savePersonalBudgetAction } from '@/app/actions';
import { AmountInput } from '@/components/AmountInput';
import { SubmitButton } from '@/components/SubmitButton';
import { Hint } from '@/components/ui';
import type { TFunction } from '@/i18n/config';
import { formatMoney, toInputDecimal } from '@/lib/format';
import { accountName } from '@/lib/labels';
import { budgetLeft, type PersonalBudget } from '@/lib/personal-budget';
import type { Tile } from '@/lib/tiles';

/** The dashboard's opening block: net worth and what is left of the personal budget, over one tile per account sized by its balance. */
export function Hero({
  netWorth,
  tiles,
  spent,
  mealSpent,
  saved,
  savingsPlanned,
  budget,
  everydaySpent,
  month,
  back,
  t,
  locale,
}: {
  netWorth: number;
  tiles: Tile[];
  spent: number;
  mealSpent: number;
  saved: number;
  savingsPlanned: number;
  /** The user's own monthly budget, or null while none is shown. */
  budget: PersonalBudget | null;
  /** This month's everyday spending, which the budget is measured against. */
  everydaySpent: number;
  month: string;
  /** Where saving the budget returns to. */
  back: string;
  t: TFunction;
  locale: string;
}) {
  const money = (v: number) => formatMoney(v, locale);
  const left = budgetLeft(budget, everydaySpent);
  return (
    <section className="mb-4">
      {/* Each "i" takes the hero's own colour: its usual muted one disappears on the block. */}
      <div className="rounded-card bg-hero p-5 text-on-hero sm:p-7">
        <div className="text-sm [&_button]:border-current [&_button]:text-on-hero">
          {t('dashboard.netWorth')}
          <Hint text={t('dashboard.netWorthHint')} />
        </div>
        <div className="figure mt-1 text-[2.6rem] font-bold leading-tight tracking-tight sm:text-6xl">
          <span className="total">{money(netWorth)}</span>
        </div>
        {budget && left !== null && (
          <p className="mt-2 text-lg [&_button]:border-current [&_button]:text-on-hero">
            {left < 0 ? (
              <>
                <span aria-hidden>▲ </span>
                {t('dashboard.budgetOver', { amount: money(-left), budget: money(budget.amount) })}
              </>
            ) : (
              t('dashboard.budgetLeft', { amount: money(left), budget: money(budget.amount) })
            )}
            <Hint text={t('dashboard.budgetHint')} />
          </p>
        )}
        {/* Keyed on the amount so the form closes once a new budget is saved. */}
        <details key={budget?.amount ?? 'none'} className="mt-3">
          <summary className="inline-flex min-h-11 cursor-pointer select-none items-center rounded-control border border-current px-4 text-sm font-medium">
            {t('dashboard.personalize')}
          </summary>
          <form action={savePersonalBudgetAction} className="mt-3 max-w-sm rounded-control bg-surface p-3 text-ink">
            <input type="hidden" name="back" value={back} />
            <label className="block">
              <span className="label">{t('dashboard.budgetAmount')} (€)</span>
              <AmountInput name="amount" required defaultValue={budget ? toInputDecimal(budget.amount) : ''} className="input tabular-nums" />
            </label>
            <p className="muted mt-2 text-xs">{t('dashboard.budgetHint')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <SubmitButton className="btn-primary">{t('common.save')}</SubmitButton>
              {budget && (
                <button type="submit" name="hide" value="1" formNoValidate className="btn-ghost">
                  {t('dashboard.budgetHide')}
                </button>
              )}
            </div>
          </form>
        </details>
      </div>

      {tiles.length > 0 && (
        <ul className="flex flex-wrap">
          {tiles.map((tile) => (
            // Scaled up so a wrapped row whose shares add up to less than 1 is still filled.
            <li key={tile.id} style={{ flexGrow: tile.grow * 100, flexBasis: '8rem' }}>
              <Link
                href={`/transactions?account=${tile.id}`}
                className="block h-full min-h-16 px-4 py-3"
                style={{ background: `rgb(var(--tile-${tile.id}))`, color: `rgb(var(--on-tile-${tile.id}))` }}
              >
                <span className="block text-sm">{accountName(tile.id, t)}</span>
                <span className="figure block text-xl font-bold">{money(tile.balance)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-x-8 gap-y-1 border-b-2 border-ink py-3 text-sm">
        <p>
          {t('dashboard.spentMonth')}: <strong className="tabular-nums">{money(spent)}</strong>
          {mealSpent > 0 && <span className="muted"> {t('dashboard.ofWhichMeal', { amount: money(mealSpent) })}</span>}
        </p>
        <p>
          {t('dashboard.savedMonth')}: <strong className="tabular-nums">{money(saved)}</strong>
          {savingsPlanned > 0 && <span className="muted"> {t('dashboard.ofPlanned', { amount: money(savingsPlanned) })}</span>}
        </p>
      </div>
    </section>
  );
}
