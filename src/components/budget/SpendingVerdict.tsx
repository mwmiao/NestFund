import type { ReactNode } from 'react';
import { removePersonalBudgetAction, savePersonalBudgetAction } from '@/app/actions';
import { AmountInput } from '@/components/AmountInput';
import { ConfirmButton } from '@/components/ConfirmButton';
import { SubmitButton } from '@/components/SubmitButton';
import { Hint } from '@/components/ui';
import type { TFunction } from '@/i18n/config';
import { toInputDecimal } from '@/lib/format';
import type { PersonalBudget, SpendingVerdict } from '@/lib/personal-budget';

export type VerdictTone = 'hero' | 'surface';

/** The colours of each place the verdict is drawn: on the dashboard's hero block, or on an ordinary page surface. */
const TONES = {
  hero: {
    text: '[&_button]:border-current [&_button]:text-on-hero',
    over: 'inline-block rounded-control bg-on-hero px-3 py-1 text-hero [&_button]:border-current [&_button]:text-hero',
    // The outline keeps the empty track visible (3:1 non-text contrast) when nothing has been spent yet.
    track: 'bg-on-hero/25 ring-1 ring-inset ring-on-hero/60',
    fill: 'bg-on-hero',
    hatch: 'rgb(var(--on-hero))',
  },
  surface: {
    text: '',
    over: 'inline-block rounded-control bg-negative px-3 py-1 text-surface [&_button]:border-current [&_button]:text-surface',
    track: 'bg-raised ring-1 ring-inset ring-subtle',
    fill: 'bg-ink',
    hatch: 'rgb(var(--negative))',
  },
} as const;

/**
 * The month's verdict on everyday spending, the same for a personal budget and a plan and the same on the dashboard and
 * the Budget page: a short headline (inverted when over), a meter whose limit is a mark so an overshoot stays visible,
 * and the figures. `children` follow the figures on their line (a link to where the verdict is broken down or edited).
 */
export function VerdictMeter({
  verdict: v,
  tone,
  t,
  money,
  children,
}: {
  verdict: Exclude<SpendingVerdict, { basis: 'none' }>;
  tone: VerdictTone;
  t: TFunction;
  money: (n: number) => string;
  children?: ReactNode;
}) {
  const c = TONES[tone];
  const over = v.left < 0;
  const plan = v.basis === 'plan';
  // The bar's full width is the larger of spending and the limit, so going over moves the limit mark left instead of hiding the excess.
  const scale = Math.max(v.spent, v.limit, 0.01);
  const limitAt = (v.limit / scale) * 100;
  const spentAt = (Math.min(v.spent, v.limit) / scale) * 100;
  const pct = v.limit > 0 ? Math.round((v.spent / v.limit) * 100) : 0;
  const detail = t('dashboard.verdictDetail', { spent: money(v.spent), total: money(v.limit) });
  const headline = over
    ? t(plan ? 'dashboard.verdictOverPlan' : 'dashboard.verdictOver', { amount: money(-v.left) })
    : t(plan ? 'dashboard.verdictLeftPlan' : 'dashboard.verdictLeft', { amount: money(v.left) });
  return (
    <div className="max-w-xl">
      {/* Over the limit flips to an inverted block, so it never reads like the on-track line. */}
      <p className={`text-lg font-semibold text-balance sm:text-xl ${over ? c.over : c.text}`}>
        {headline}
        <Hint text={t(plan ? 'dashboard.planBasis' : 'dashboard.budgetHint')} />
      </p>
      <div
        className={`relative mt-3 h-2 w-full rounded-sm ${c.track}`}
        role="progressbar"
        aria-label={t(plan ? 'dashboard.verdictMeterPlan' : 'dashboard.verdictMeter')}
        aria-valuemin={0}
        aria-valuemax={Math.max(100, pct)}
        aria-valuenow={pct}
        aria-valuetext={`${pct} % · ${detail}`}
      >
        <div className={`absolute inset-y-0 left-0 rounded-l-sm ${c.fill}`} style={{ width: `${spentAt}%` }} />
        {over && (
          <div
            className="absolute inset-y-0 right-0 rounded-r-sm"
            style={{ left: `${limitAt}%`, background: `repeating-linear-gradient(135deg, ${c.hatch} 0 3px, transparent 3px 6px)` }}
          />
        )}
        {/* The limit itself, standing proud of the bar. */}
        <div className={`absolute -inset-y-1 w-0.5 -translate-x-1/2 ${c.fill}`} style={{ left: `${limitAt}%` }} aria-hidden />
      </div>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
        <span className="tabular-nums">{detail}</span>
        {children}
      </p>
    </div>
  );
}

/**
 * Sets, changes or removes the personal monthly budget. Lives on the Budget page, next to the verdict it drives.
 * `error` is set when the last amount sent was zero or unreadable, so the field says why nothing changed.
 */
export function PersonalBudgetForm({ budget, back, error = false, t }: { budget: PersonalBudget | null; back: string; error?: boolean; t: TFunction }) {
  return (
    <form action={savePersonalBudgetAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="back" value={back} />
      <label className="block w-40">
        <span className="label">{t('dashboard.budgetAmount')} (€)</span>
        <AmountInput
          name="amount"
          required
          defaultValue={budget ? toInputDecimal(budget.amount) : ''}
          aria-invalid={error || undefined}
          aria-describedby={error ? 'personal-budget-error' : undefined}
          className="input tabular-nums"
        />
      </label>
      <SubmitButton className="btn-primary">{t('common.save')}</SubmitButton>
      {budget && (
        <ConfirmButton formAction={removePersonalBudgetAction} message={t('dashboard.budgetRemoveConfirm')} className="btn-ghost">
          {t('dashboard.budgetRemove')}
        </ConfirmButton>
      )}
      {error && (
        <p id="personal-budget-error" role="alert" className="basis-full text-sm font-medium text-negative">
          {t('dashboard.budgetAmountError')}
        </p>
      )}
      <p className="muted basis-full text-xs">{t('dashboard.budgetHint')}</p>
    </form>
  );
}
