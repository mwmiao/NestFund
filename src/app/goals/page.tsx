import { GoalForm } from '@/components/goals/GoalForm';
import { Badge, Card, EmptyState, Hint, PageHeader, ProgressBar, Stat, StatBand } from '@/components/ui';
import { getI18n, pageTitle } from '@/i18n/server';
import { goalProgress, goalsSavedTotal } from '@/lib/calc';
import { currentMonth, monthLabel } from '@/lib/dates';
import { formatMoney, formatPercent } from '@/lib/format';
import { AccountBadge } from '@/components/AccountBadge';
import { accountName } from '@/lib/labels';
import { listGoals, listGoalsStored } from '@/lib/repo';
import { GLYPHS, Icon } from '@/components/layout/Icon';

export const generateMetadata = pageTitle('goals.title');
export default async function GoalsPage() {
  const { t, locale } = await getI18n();
  const money = (v: number) => formatMoney(v, locale);
  const goals = listGoals();
  const manualById = new Map(listGoalsStored().map((g) => [g.id, g.current]));
  const now = currentMonth();

  const total = goalsSavedTotal(goals);
  const totalTarget = goals.reduce((sum, g) => sum + g.target, 0);
  const totalMonthly = goals.reduce((sum, g) => sum + g.monthly, 0);

  return (
    <>
      <PageHeader title={t('goals.title')} />
      {goals.length > 0 && (
        <StatBand>
          <Stat boxed={false} label={t('goals.current')} value={money(total)} />
          <Stat boxed={false} label={t('goals.target')} value={money(totalTarget)} />
          <Stat boxed={false} label={t('goals.left')} value={money(Math.max(totalTarget - total, 0))} />
          <Stat boxed={false} label={t('goals.perMonth')} value={money(totalMonthly)} />
        </StatBand>
      )}
      {goals.length === 0 && (
        <Card className="mb-4">
          <EmptyState art="goals" title={t('goals.emptyTitle')} hint={t('goals.emptyHint')} action={{ href: '#new-goal', label: t('goals.emptyAction') }} />
        </Card>
      )}
      <div className="grid gap-x-8 gap-y-8 md:grid-cols-2 empty:hidden">
        {goals.map((g) => {
          const p = goalProgress(g, now);
          const reached = p.remaining === 0;
          return (
            <section key={g.id} className="flex flex-col border-t-2 border-ink pt-3">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 break-words text-lg font-semibold leading-snug">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: g.color }} aria-hidden />
                    {g.name}
                  </h2>
                  {/* The type label is shown only when it adds information beyond the name. */}
                  {t(`goals.kinds.${g.kind}`) !== g.name && <p className="muted mt-0.5 text-xs">{t(`goals.kinds.${g.kind}`)}</p>}
                </div>
                {reached ? (
                  <Badge tone="positive">{t('goals.reached')}</Badge>
                ) : g.targetDate && p.onTrack != null ? (
                  <span className="flex items-center">
                  <Badge tone={p.onTrack ? 'positive' : 'caution'}>{p.onTrack ? t('goals.onTrack') : t('goals.offTrack')}</Badge>
                  <Hint text={t('glossary.onTrack')} />
                </span>
                ) : null}
              </div>

              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums tracking-tight">{money(g.current)}</span>
                <span className="muted text-sm tabular-nums">/ {money(g.target)}</span>
                <span className="ml-auto text-sm font-medium tabular-nums">{formatPercent(p.pct, locale, 0)}</span>
              </div>
              <div className="mt-2">
                <ProgressBar value={p.pct} color={g.color} label={g.name} />
              </div>

              <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                <div>
                  <dt className="eyebrow">{t('goals.left')}</dt>
                  <dd className="mt-0.5 tabular-nums">{money(p.remaining)}</dd>
                </div>
                <div>
                  <dt className="eyebrow">{t('goals.perMonth')}</dt>
                  <dd className="mt-0.5 tabular-nums">{g.monthly > 0 ? money(g.monthly) : '—'}</dd>
                </div>
                <div>
                  <dt className="eyebrow">
                    {t('goals.etaLabel')}
                    <Hint text={t('glossary.expectedBy')} />
                  </dt>
                  <dd className="mt-0.5">
                    {reached ? (
                      <>
                        <Icon d={GLYPHS.check} className="h-4 w-4" />
                        <span className="sr-only">{t('goals.reached')}</span>
                      </>
                    ) : p.projectedMonth ? (
                      monthLabel(p.projectedMonth, locale, 'short')
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
              </dl>

              {!reached && g.targetDate && p.requiredMonthly != null && !p.onTrack && (
                <p className="muted mt-3 text-xs">{t('goals.requiredMonthly', { amount: money(p.requiredMonthly), month: monthLabel(g.targetDate, locale) })}</p>
              )}
              {!reached && g.monthly <= 0 && <p className="muted mt-3 text-xs">{t('goals.noEta')}</p>}
              {g.account && (
                <p className="muted mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                  <AccountBadge id={g.account} label={accountName(g.account, t)} size="xs" />
                  {t('goals.fromAccount', { account: accountName(g.account, t) })}
                </p>
              )}

              <details className="mt-auto pt-4">
                <summary className="link inline-flex cursor-pointer select-none">{t('common.edit')}</summary>
                <div className="mt-3">
                  <GoalForm goal={g} manualCurrent={manualById.get(g.id)} />
                </div>
              </details>
            </section>
          );
        })}
      </div>
      {/* With no goals yet it opens on its own, and the empty state above jumps here instead of to the setup wizard. */}
      <details id="new-goal" className="card mt-4 scroll-mt-24" open={goals.length === 0}>
        <summary className="section-title cursor-pointer select-none">+ {t('goals.new')}</summary>
        <div className="mt-4">
          <GoalForm />
        </div>
      </details>
    </>
  );
}
