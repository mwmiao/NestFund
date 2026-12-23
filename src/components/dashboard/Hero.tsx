import Link from 'next/link';
import { VerdictMeter } from '@/components/budget/SpendingVerdict';
import { Hint } from '@/components/ui';
import type { TFunction } from '@/i18n/config';
import { formatMoney } from '@/lib/format';
import { accountName } from '@/lib/labels';
import type { SpendingVerdict } from '@/lib/personal-budget';
import type { Tile } from '@/lib/tiles';
import { accountColor, type AccountId } from '@/lib/types';

/** Column spans on the phone's 6-column grid: rows of three (two when four accounts), the last row stretched so no tile sits alone. */
function phoneSpans(n: number): string[] {
  const per = n === 4 ? 2 : 3;
  const lastRow = n % per || per;
  const span = (size: number) => (size === 1 ? 'col-span-6' : size === 2 ? 'col-span-3' : 'col-span-2');
  return Array.from({ length: n }, (_, i) => span(i >= n - lastRow ? lastRow : per));
}

/** The dashboard's opening block: net worth and what is left of the personal budget, over one tile per account sized by its balance. */
export function Hero({
  netWorth,
  tiles,
  debts,
  hidden,
  spent,
  mealSpent,
  saved,
  savingsPlanned,
  verdict,
  budgetHref,
  t,
  locale,
}: {
  /** The Budget page for the month shown, where the verdict is broken down. */
  budgetHref: string;
  netWorth: number;
  tiles: Tile[];
  /** Accounts below zero, which have no tile; listed so the tiles and these add up to net worth. */
  debts: { id: AccountId; balance: number }[];
  /** What accounts hidden in Settings hold; net worth counts them, so a non-zero sum is named under the tiles. */
  hidden: number;
  spent: number;
  mealSpent: number;
  saved: number;
  savingsPlanned: number;
  /** The month's one spending verdict, shared with the Budget page. */
  verdict: SpendingVerdict;
  t: TFunction;
  locale: string;
}) {
  const money = (v: number) => formatMoney(v, locale);
  const spans = phoneSpans(tiles.length);
  return (
    <section className="mb-4">
      {/* Each "i" takes the hero's own colour: its usual muted one disappears on the block. */}
      <div className={`bg-hero p-4 text-on-hero sm:p-7 ${tiles.length > 0 ? 'rounded-t-card' : 'rounded-card'}`}>
        <div className="text-sm [&_button]:border-current [&_button]:text-on-hero">
          {t('dashboard.netWorth')}
          <Hint text={t('dashboard.netWorthHint')} />
        </div>
        <div className="figure mt-0.5 text-[2.1rem] font-bold leading-tight tracking-tight sm:text-6xl">
          <span className="total">{money(netWorth)}</span>
        </div>
        {/* The verdict is set and broken down on the Budget page; the hero only reports it and links there. */}
        <div className="mt-3 sm:mt-4">
          {verdict.basis !== 'none' ? (
            <VerdictMeter verdict={verdict} tone="hero" t={t} money={money}>
              <Link href={budgetHref} className="relative font-medium underline underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-3">
                {t('dashboard.seeBudget')}
              </Link>
            </VerdictMeter>
          ) : (
            <Link
              href={`${budgetHref}#personal-budget`}
              className="inline-flex min-h-11 items-center rounded-control border border-current px-4 text-sm font-medium"
            >
              {t('dashboard.personalize')}
            </Link>
          )}
        </div>
      </div>

      {tiles.length > 0 && (
        <ul className="grid grid-cols-6 overflow-hidden rounded-b-card sm:flex sm:flex-wrap">
          {tiles.map((tile, i) => (
            // Scaled up so a wrapped row whose shares add up to less than 1 is still filled.
            <li key={tile.id} className={`${spans[i]} sm:col-auto`} style={{ flexGrow: tile.grow * 100, flexBasis: '8rem' }}>
              <Link
                href={`/transactions?account=${tile.id}`}
                className="block h-full px-3 py-2 sm:min-h-16 sm:px-4 sm:py-3"
                style={{ background: `rgb(var(--tile-${tile.id}))`, color: `rgb(var(--on-tile-${tile.id}))` }}
              >
                <span className="block truncate text-xs sm:text-sm">{accountName(tile.id, t)}</span>
                <span className="figure block text-base font-bold sm:text-xl">{money(tile.balance)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {debts.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-2 text-sm">
          <span className="muted">{t('dashboard.belowZero')}</span>
          {debts.map((d) => (
            <Link key={d.id} href={`/transactions?account=${d.id}`} className="inline-flex items-center gap-1.5 hover:underline">
              <span aria-hidden className="h-2.5 w-2.5 shrink-0" style={{ background: accountColor(d.id) }} />
              {accountName(d.id, t)} <strong className="tabular-nums text-negative">{money(d.balance)}</strong>
            </Link>
          ))}
        </p>
      )}

      {hidden !== 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line py-2 text-sm">
          <span className="muted">{t('dashboard.hiddenAccounts')}</span>
          <strong className={`tabular-nums ${hidden < 0 ? 'text-negative' : ''}`}>{money(hidden)}</strong>
          <Link href="/settings#accounts" className="link">
            {t('dashboard.showAccounts')}
          </Link>
        </p>
      )}

      <div className="flex flex-wrap gap-x-8 gap-y-0 py-2 text-sm sm:gap-y-1 sm:py-3">
        {/* With a verdict the block above already says what was spent, so the total is not repeated here. */}
        {verdict.basis === 'none' && (
          <p className="text-pretty">
            {t('dashboard.spentMonth')}: <strong className="tabular-nums">{money(spent)}</strong>
            {mealSpent > 0 && <span className="muted"> {t('dashboard.ofWhichMeal', { amount: money(mealSpent) })}</span>}
          </p>
        )}
        <p className="text-pretty">
          {t('dashboard.savedMonth')}: <strong className="tabular-nums">{money(saved)}</strong>
          {savingsPlanned > 0 && <span className="muted"> {t('dashboard.ofPlanned', { amount: money(savingsPlanned) })}</span>}
        </p>
      </div>
    </section>
  );
}
