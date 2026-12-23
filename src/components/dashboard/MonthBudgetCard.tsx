import Link from 'next/link';
import { Card, Dot, EmptyState, ProgressBar } from '@/components/ui';
import type { TFunction } from '@/i18n/config';
import type { MonthSummary } from '@/lib/calc';
import type { SpendingVerdict } from '@/lib/personal-budget';
import { formatMoney } from '@/lib/format';
import { categoryName } from '@/lib/labels';
import type { Category } from '@/lib/types';

/** Dashboard card: this month's top spending categories, against their limits where set. */
export function MonthBudgetCard({
  month,
  summary: s,
  hasIncome,
  verdict,
  categories,
  t,
  locale,
}: {
  month: string;
  summary: MonthSummary;
  hasIncome: boolean;
  /** The month's one spending verdict; the hero shows it, so this card only lists where the money went. */
  verdict: SpendingVerdict;
  categories: Category[];
  t: TFunction;
  locale: string;
}) {
  const money = (v: number) => formatMoney(v, locale);
  const catById = new Map(categories.map((c) => [c.id, c]));
  return (
    <Card
      title={t('dashboard.byCategory')}
      actions={
        <Link href={`/budget?m=${month}`} className="link">
          {t('nav.budget')}
        </Link>
      }
    >
      {hasIncome || verdict.basis === 'personal' ? (
        <>
          {s.byCategory.length > 0 ? (
            <ul className="space-y-3">
              {s.byCategory.slice(0, 5).map((r) => {
                const cat = r.categoryId != null ? catById.get(r.categoryId) : undefined;
                const limit = cat?.monthlyBudget ?? 0;
                return (
                  <li key={String(r.categoryId)}>
                    <div className="mb-1 flex items-center gap-2 text-sm">
                      <Dot color={cat?.color ?? '#71717a'} />
                      <span className="flex-1 truncate">{categoryName(cat, t)}</span>
                      <span className="tabular-nums">
                        {limit > 0 && r.total > limit && <span className="text-negative">▲ </span>}
                        {money(r.total)}
                        {limit > 0 && <span className="muted"> / {money(limit)}</span>}
                      </span>
                    </div>
                    {limit > 0 && <ProgressBar size="sm" value={r.total / limit} tone="auto" label={categoryName(cat, t)} />}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted text-sm">{t('dashboard.noSpendingYet')}</p>
          )}
        </>
      ) : (
        <EmptyState compact title={t('income.notDefined')} hint={t('income.notDefinedHint')} action={{ href: `/budget?m=${month}#income`, label: t('income.define') }} />
      )}
    </Card>
  );
}
