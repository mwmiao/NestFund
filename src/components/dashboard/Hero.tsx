import Link from 'next/link';
import { Hint } from '@/components/ui';
import type { TFunction } from '@/i18n/config';
import { formatMoney } from '@/lib/format';
import { accountName } from '@/lib/labels';
import type { Tile } from '@/lib/tiles';

/** The dashboard's opening block: net worth and what is left to spend, over one tile per account sized by its balance. */
export function Hero({
  netWorth,
  tiles,
  spent,
  mealSpent,
  saved,
  savingsPlanned,
  canSpend,
  showSetIncome,
  month,
  t,
  locale,
}: {
  netWorth: number;
  tiles: Tile[];
  spent: number;
  mealSpent: number;
  saved: number;
  savingsPlanned: number;
  /** What is left to spend, or null while the month has no income. */
  canSpend: number | null;
  showSetIncome: boolean;
  month: string;
  t: TFunction;
  locale: string;
}) {
  const money = (v: number) => formatMoney(v, locale);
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
        <p className="mt-2 text-lg [&_button]:border-current [&_button]:text-on-hero">
          {canSpend === null ? (
            <>
              {t('dashboard.noIncomeYet')}
              {showSetIncome && (
                <>
                  {' '}
                  <Link href={`/budget?m=${month}#income`} className="font-medium underline">
                    {t('dashboard.setIncome')}
                  </Link>
                </>
              )}
            </>
          ) : canSpend < 0 ? (
            <>
              <span aria-hidden>▲ </span>
              {t('dashboard.overBy', { amount: money(Math.abs(canSpend)) })}
            </>
          ) : (
            t('dashboard.freeToSpend', { amount: money(canSpend) })
          )}
          <Hint text={t('dashboard.canSpendHint')} />
        </p>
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
