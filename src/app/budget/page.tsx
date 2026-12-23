import { deleteBudgetItemAction, saveBudgetItemAction, saveProfileAction } from '@/app/actions';
import { IncomeForm } from '@/components/income/IncomeForm';
import { ConfirmButton } from '@/components/ConfirmButton';
import { MonthPicker } from '@/components/MonthPicker';
import Link from 'next/link';
import { Alert, Card, Dot, Empty, EmptyState, Field, Hint, PageHeader, ProgressBar, Stat, budgetTone, toneText } from '@/components/ui';
import { getI18n, pageTitle } from '@/i18n/server';
import type { TFunction } from '@/i18n/config';
import { computeMonthSummary } from '@/lib/calc';
import { incomeDifference, payNote } from '@/lib/income-view';
import { expectedPayDate } from '@/lib/payday';
import { currentMonth, formatDate, isActiveInMonth, isMonth, monthLabel } from '@/lib/dates';
import { formatMoney, formatPercent, toInputDecimal } from '@/lib/format';
import { AccountBadge } from '@/components/AccountBadge';
import { accountName, categoryName } from '@/lib/labels';
import { hasSpendingPlan, spendingVerdict, type PersonalBudget, type SpendingVerdict } from '@/lib/personal-budget';
import { PersonalBudgetForm, VerdictMeter } from '@/components/budget/SpendingVerdict';
import { ensureMonthBudget, getMonthIncome, getPersonalBudget, getProfile, lastDailyRates, listBudgetItems, listCategories, listTransactions, visibleAccounts } from '@/lib/repo';
import { BUDGET_ITEM_KINDS, type BudgetItem, type Category } from '@/lib/types';
import { SubmitButton } from '@/components/SubmitButton';
import { AmountInput } from '@/components/AmountInput';
import { GLYPHS, Icon } from '@/components/layout/Icon';
import { MonthField } from '@/components/MonthField';

function ItemForm({ item, categories, t }: { item?: BudgetItem; categories: Category[]; t: TFunction }) {
  return (
    <form action={saveBudgetItemAction} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-4">
      {item && <input type="hidden" name="id" value={item.id} />}
      <Field label={t('common.name')} className="col-span-2">
        <input name="name" required defaultValue={item?.name ?? ''} className="input" />
      </Field>
      <Field label={t('common.kind')}>
        <select name="kind" defaultValue={item?.kind ?? 'fixed'} className="input">
          {BUDGET_ITEM_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`budget.kinds.${k}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={`${t('common.amount')} (€)`}>
        <AmountInput name="amount" required defaultValue={item ? toInputDecimal(item.amount) : ''} className="input tabular-nums" />
      </Field>
      <Field label={t('budget.category')}>
        <select name="categoryId" defaultValue={item?.categoryId ?? ''} className="input">
          <option value="">—</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {categoryName(c, t)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('budget.account')}>
        <select name="account" defaultValue={item?.account ?? ''} className="input">
          <option value="">—</option>
          {visibleAccounts(item?.account ? [item.account] : []).map((a) => (
            <option key={a} value={a}>
              {accountName(a, t)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('budget.startMonth')}>
        <MonthField name="startMonth" defaultValue={item?.startMonth ?? ''} />
      </Field>
      <Field label={t('budget.endMonth')}>
        <MonthField name="endMonth" defaultValue={item?.endMonth ?? ''} />
      </Field>
      <div className="col-span-2 flex gap-2 sm:col-span-4">
        <SubmitButton savedTick className={item ? 'btn-secondary' : 'btn-primary'}>{item ? t('common.save') : t('common.add')}</SubmitButton>
        {item && <ConfirmButton formAction={deleteBudgetItemAction}>{t('common.delete')}</ConfirmButton>}
      </div>
    </form>
  );
}

/**
 * The month's one spending verdict, drawn exactly as on the dashboard, with the personal budget edited right beside it.
 * Without any limit it shows plain spending, the budget form open, and the plan's other ways to set one.
 */
function SpendingVerdictBlock({
  verdict: v,
  budget,
  month,
  error,
  className = 'mt-5',
  t,
  money,
}: {
  verdict: SpendingVerdict;
  budget: PersonalBudget | null;
  month: string;
  /** The last amount sent was zero or unreadable. */
  error: boolean;
  className?: string;
  t: TFunction;
  money: (n: number) => string;
}) {
  const back = `/budget?m=${month}`;
  if (v.basis === 'none') {
    return (
      <div id="personal-budget" className={`${className} scroll-mt-28`}>
        <div className="flex justify-between text-sm">
          <span className="muted">{t('budget.spentEveryday')}</span>
          <span className="font-medium tabular-nums">{money(v.spent)}</span>
        </div>
        <div className="mt-3 rounded-control border border-dashed border-line p-3 text-sm">
          <p className="text-pretty">{t('budget.noSpendingPlan')}</p>
          <div className="mt-3">
            <PersonalBudgetForm budget={budget} back={back} error={error} t={t} />
          </div>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
            <a href="#items" className="link">
              {t('budget.addItem')}
            </a>
            <Link href="/transactions/categories" className="link">
              {t('budget.setLimits')}
            </Link>
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className={className}>
      <VerdictMeter verdict={v} tone="surface" t={t} money={money} />
      {/* Keyed on the amount so the form closes once a new budget is saved. */}
      <details id="personal-budget" key={budget?.amount ?? 'none'} open={error || undefined} className="mt-2 scroll-mt-28">
        <summary className="link inline-flex min-h-9 cursor-pointer select-none items-center">{t(budget ? 'dashboard.personalizeEdit' : 'budget.setPersonalBudget')}</summary>
        <div className="mt-2">
          <PersonalBudgetForm budget={budget} back={back} error={error} t={t} />
        </div>
      </details>
    </div>
  );
}

export const generateMetadata = pageTitle('budget.title');
export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ m?: string; budgetError?: string }> }) {
  const { m, budgetError } = await searchParams;
  const month = isMonth(m) ? m : currentMonth();
  const { t, locale } = await getI18n();
  const money = (v: number) => formatMoney(v, locale);

  const budget = ensureMonthBudget(month);
  const categories = listCategories();
  const txs = listTransactions({ month });
  const s = computeMonthSummary(budget, txs, categories);
  const profile = getProfile();
  const isPast = month < currentMonth();
  const template = listBudgetItems();

  const monthIncome = getMonthIncome(month);
  // No salary is assumed: the budget is "not defined" until the income of this month is entered.
  const hasIncome = monthIncome != null || s.income > 0;
  const salaryPay = expectedPayDate(month, profile.salaryPayDay);
  const mealPay = expectedPayDate(month, profile.mealPayDay);
  const diff = incomeDifference(monthIncome, budget.income, budget.mealCard);
  const rates = lastDailyRates(month);
  const payText = (label: string, pd: ReturnType<typeof expectedPayDate>) => {
    const note = payNote(pd, t);
    return `${label}: ${formatDate(pd.date)}${note ? ` — ${note}` : ''}`;
  };

  const spentByCat = new Map(s.byCategory.map((r) => [r.categoryId, r.total]));
  const planned = budget.items.reduce((sum, i) => sum + i.amount, 0);
  // Same "what's left to spend" as the dashboard: income minus fixed costs, ETF and savings.
  const spendable = Math.max(s.income - s.fixed - s.etf - s.savings, 0);
  // One verdict for everyday spending, the same one the dashboard shows: the personal budget, else a plan with spending lines.
  const personalBudget = getPersonalBudget();
  const verdict = spendingVerdict({ budget: personalBudget, spent: s.variableSpent, planSpendable: spendable, planHasSpending: hasSpendingPlan(budget.items, categories) });
  const planRows = categories
    .filter((c) => c.kind === 'expense' && ((c.monthlyBudget ?? 0) > 0 || spentByCat.has(c.id)))
    .map((c) => ({ c, limit: c.monthlyBudget ?? 0, spent: spentByCat.get(c.id) ?? 0 }))
    .sort((a, b) => Number(b.limit > 0) - Number(a.limit > 0) || b.spent / (b.limit || 1) - a.spent / (a.limit || 1));
  const breakdown: [string, number][] = [
    [t('budget.kinds.fixed'), s.fixed],
    [t('budget.kinds.etf'), s.etf],
    [t('budget.kinds.savings'), s.savings],
    [t('budget.kinds.leisure'), s.leisure],
    [t('budget.kinds.variable'), s.variablePlanned],
  ];

  return (
    <>
      <PageHeader
        title={t('budget.title')}
        actions={<MonthPicker month={month} basePath="/budget" locale={locale} labels={{ prev: t('common.previous'), next: t('common.next'), today: t('common.today') }} />}
      />

      {hasIncome && s.negativePlanned && (
        <div className="mb-4">
          <Alert tone="danger">{t('dashboard.alertPlanned', { amount: money(Math.abs(s.plannedAvailable)) })}</Alert>
        </div>
      )}

      {/* Jump links: the page is long, so say what is on it and let people go straight there. */}
      <nav aria-label={t('budget.title')} className="sticky top-14 z-20 -mx-4 mb-4 flex gap-1.5 overflow-x-auto border-b border-line bg-canvas px-4 py-2 sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:px-10">
        {(
          [
            ['summary', 'budget.jump.summary'],
            ['by-category', 'budget.jump.categories'],
            ['items', 'budget.jump.items'],
            ['income', 'budget.jump.income'],
          ] as const
        ).map(([id, key]) => (
          <a key={id} href={`#${id}`} className="chip shrink-0">
            {t(key)}
          </a>
        ))}
      </nav>

      {/* 1 — the month at a glance */}
      <section id="summary" className="mb-8 scroll-mt-28">
        {hasIncome ? (
          <>
            <dl className="grid grid-cols-1 border-y-2 border-ink sm:grid-cols-3">
              <Stat boxed={false} label={s.salaryReceived != null ? t('dashboard.salaryReceived') : t('dashboard.income')} value={money(s.income)} />
              <Stat boxed={false} label={t('budget.planned')} value={money(planned)} />
              <Stat boxed={false} label={t('dashboard.availableToAssign')} value={money(s.plannedAvailable)} tone={s.plannedAvailable < 0 ? 'negative' : 'positive'} hint={t('dashboard.availableToAssignHint')} />
            </dl>
            <SpendingVerdictBlock verdict={verdict} budget={personalBudget} month={month} error={budgetError === 'amount'} t={t} money={money} />
            <details className="mt-4 border-t border-line pt-3">
              <summary className="link inline-flex cursor-pointer select-none">{t('budget.breakdown')}</summary>
              <dl className="mt-3 grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2">
                {/* With a personal budget the plan's spending money is background, not a second verdict. */}
                {verdict.basis === 'personal' && (
                  <div className="flex justify-between">
                    <dt className="muted">{t('budget.planSpendable')}</dt>
                    <dd className="tabular-nums">{money(spendable)}</dd>
                  </div>
                )}
                {breakdown
                  .filter(([, v]) => v > 0)
                  .map(([label, value]) => (
                    <div key={label} className="flex justify-between">
                      <dt className="muted">{label}</dt>
                      <dd className="tabular-nums">{money(value)}</dd>
                    </div>
                  ))}
                <div className="flex justify-between">
                  <dt className="muted">
                    {t('dashboard.savingsRate')}
                    <Hint text={t('glossary.savingsRate')} />
                  </dt>
                  <dd className="tabular-nums">{formatPercent(s.savingsRate, locale)}</dd>
                </div>
              </dl>
            </details>
          </>
        ) : (
          // A personal budget needs no income, so its verdict (or the form to set one) leads; the missing income follows it.
          <>
            <SpendingVerdictBlock verdict={verdict} budget={personalBudget} month={month} error={budgetError === 'amount'} className="" t={t} money={money} />
            <div className="mt-5">
              <EmptyState compact title={t('income.notDefined')} hint={t('income.notDefinedHint')} action={{ href: '#income', label: t('income.define') }} />
            </div>
          </>
        )}
      </section>

      {/* 2 — planned vs spent, per category */}
      <section id="by-category" className="mb-8 scroll-mt-28">
        <div className="mb-3 flex items-start justify-between gap-3 border-t-2 border-ink pt-2">
          <div className="min-w-0">
            <h2 className="section-title">{t('budget.byCategory')}</h2>
            <p className="muted mt-0.5 text-xs">{t('budget.byCategoryHint')}</p>
          </div>
          <Link href="/transactions/categories" className="link shrink-0">
            {t('budget.setLimits')}
          </Link>
        </div>
        {planRows.length === 0 ? (
          <Empty>{t('budget.noCategoryData')}</Empty>
        ) : (
          <ul className="space-y-4">
            {planRows.map(({ c, limit, spent }) => {
              const ratio = limit > 0 ? spent / limit : 0;
              const tone = budgetTone(ratio);
              return (
                <li key={c.id}>
                  <div className="mb-1.5 flex items-center gap-2 text-sm">
                    <Dot color={c.color} />
                    <span className="flex-1 truncate font-medium">{categoryName(c, t)}</span>
                    <span className="tabular-nums">
                      {money(spent)}
                      {limit > 0 && <span className="muted"> / {money(limit)}</span>}
                    </span>
                  </div>
                  {limit > 0 ? (
                    <>
                      <ProgressBar size="sm" value={ratio} tone="auto" label={categoryName(c, t)} />
                      <div className={`mt-1 text-xs ${tone === 'positive' ? 'text-subtle' : toneText[tone]}`}>
                        {spent > limit ? t('budget.over', { amount: money(spent - limit) }) : t('budget.left', { amount: money(limit - spent) })}
                      </div>
                    </>
                  ) : (
                    <div className="muted text-xs">{t('budget.noLimit')}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 3 — budget lines */}
      <Card id="items" title={t('budget.template')} subtitle={isPast ? t('budget.pastMonthHint') : `${t('budget.templateSub')} ${t('budget.templateHint')}`} className="mb-4">
        {isPast ? (
          <ul className="divide-y divide-line/70 text-sm">
            {budget.items.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-medium">{i.name}</span>
                  <span className="muted text-xs">{t(`budget.kinds.${i.kind}`)}</span>
                  {i.account && <AccountBadge id={i.account} label={accountName(i.account, t)} size="xs" />}
                </span>
                <span className="tabular-nums">{money(i.amount)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <ul className="divide-y divide-line/70">
              {template.map((item) => {
                const active = isActiveInMonth(item, month);
                return (
                  <li key={item.id} className={active ? '' : 'opacity-60'}>
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-center gap-3 py-3 text-sm">
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">{item.name}</span>
                          <span className="muted mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                            {t(`budget.kinds.${item.kind}`)}
                            {item.account && <AccountBadge id={item.account} label={accountName(item.account, t)} size="xs" />}
                            {!active && item.startMonth && item.startMonth > month && (
                              <span className="text-caution">{t('budget.startsIn', { month: monthLabel(item.startMonth, locale) })}</span>
                            )}
                            {!active && item.endMonth && item.endMonth < month && <span>{t('budget.endsIn', { month: monthLabel(item.endMonth, locale) })}</span>}
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums">{money(item.amount)}</span>
                        <span className="muted inline-flex transition group-open:rotate-90" aria-hidden>
                          <Icon d={GLYPHS.right} className="h-3.5 w-3.5" />
                        </span>
                      </summary>
                      <div className="pb-4">
                        <ItemForm item={item} categories={categories} t={t} />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
            {template.length === 0 && <Empty>{t('budget.emptyItems')}</Empty>}
            <details className="mt-3 rounded-control border border-dashed border-line px-3 py-2" open={template.length === 0}>
              <summary className="link inline-flex cursor-pointer select-none py-1">+ {t('budget.addItem')}</summary>
              <div className="pb-1 pt-3">
                <ItemForm categories={categories} t={t} />
              </div>
            </details>
          </>
        )}
        <p className="muted mt-4 text-xs">{t('budget.fixedNote')}</p>
      </Card>

      {/* 4 — the month's income, entered by hand every month */}
      <section className="card mb-4 scroll-mt-28" id="income">
        <h2 className="section-title">{t('income.title')}</h2>
        <p className="muted mb-4 mt-1 text-xs">{t('income.formHint')}</p>
        {diff.total != null && (
          <p className="mb-3 text-sm">
            <span className="muted">{t('income.difference')}: </span>
            <span className={`font-medium tabular-nums ${diff.total < 0 ? 'text-negative' : 'text-positive'}`}>{formatMoney(diff.total, locale, { sign: true })}</span>
            <span className="muted text-xs">
              {' '}
              ({t('income.expectedWas', { salary: monthIncome?.expectedSalary != null ? money(monthIncome.expectedSalary) : '—', meal: monthIncome?.expectedMeal != null ? money(monthIncome.expectedMeal) : '—' })})
            </span>
          </p>
        )}
        <IncomeForm
          key={`${month}-${budget.income}-${budget.mealCard}-${monthIncome?.salaryConfirmed}-${monthIncome?.mealConfirmed}`}
          init={{
            month,
            salary: budget.income,
            meal: budget.mealCard,
            extraIncome: budget.extraIncome,
            notes: budget.notes ?? '',
            normalDays: monthIncome?.normalDays ?? 0,
            holidayDays: monthIncome?.holidayDays ?? 0,
            salaryPerDay: monthIncome?.salaryPerDay ?? rates.salaryPerDay,
            mealPerDay: monthIncome?.mealPerDay ?? rates.mealPerDay,
            salaryConfirmed: monthIncome?.salaryConfirmed ?? false,
            mealConfirmed: monthIncome?.mealConfirmed ?? false,
            salaryPaidDate: monthIncome?.salaryPaidDate ?? '',
            mealPaidDate: monthIncome?.mealPaidDate ?? '',
            defined: monthIncome != null,
            ratesFromPast: monthIncome == null && (rates.salaryPerDay != null || rates.mealPerDay != null),
          }}
          expectedSalaryText={payText(t('income.expectedDate'), salaryPay)}
          expectedMealText={payText(t('income.expectedDate'), mealPay)}
        />
      </section>

      <details className="card">
        <summary className="section-title cursor-pointer select-none">{t('budget.profile')}</summary>
        <p className="muted mt-2 text-xs">{t('budget.profileHint')}</p>
        <form action={saveProfileAction} className="mt-4 grid grid-cols-2 items-end gap-3 md:grid-cols-3">
          {(
            [
              ['salaryPayDay', t('income.salaryPayDay'), profile.salaryPayDay],
              ['mealPayDay', t('income.mealPayDay'), profile.mealPayDay],
            ] as const
          ).map(([name, label, value]) => (
            <Field key={name} label={label}>
              <input name={name} type="number" min={1} max={31} defaultValue={value} className="input tabular-nums" />
            </Field>
          ))}
          {(
            [
              ['transportAllowance', t('budget.transportAllowance'), profile.transportAllowance],
              ['annualBonus', t('budget.annualBonus'), profile.annualBonus],
            ] as const
          ).map(([name, label, value]) => (
            <Field key={name} label={`${label} (€)`}>
              <AmountInput name={name} defaultValue={toInputDecimal(value)} className="input tabular-nums" />
            </Field>
          ))}
          <div className="col-span-2 md:col-span-3">
            <SubmitButton savedTick className="btn-primary">{t('common.save')}</SubmitButton>
          </div>
        </form>
      </details>
    </>
  );
}
