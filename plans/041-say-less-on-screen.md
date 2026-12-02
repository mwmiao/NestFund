# Plan 041: Say less on screen: explanations move behind "i" hints

> **Executor instructions**: Follow step by step, verify each step, STOP on the listed conditions, then update the row
> in `plans/README.md`.
>
> **Drift check**: plan 038 must be in your branch (`test -f src/components/dashboard/Hero.tsx`), else STOP.

## Status
- **Priority**: P3 · **Effort**: S · **Risk**: LOW · **Depends on**: 038, 039, 040
- **Category**: direction · **Planned at**: commit `3ee86b5`, 2026-12-02

## Why this matters
Nearly every figure carries a sentence of explanation, which reads as filler on a tool used daily by one person.

## Current state
- `app/layout.tsx:80`: footer `{t('app.disclaimer')}` on every desktop page. `app/simulators/page.tsx` already shows it
  as the page subtitle.
- The dashboard hero (plan 038) replaced `dashboard.netWorthHint`'s old line; check whether `Hero.tsx` shows it.
- `IncomeCard.tsx`: `<dd className="muted mt-0.5 text-xs">{t('income.totalHint')}</dd>`.
- `AccountsPanel.tsx`: each row shows `t(\`accounts.purpose.${row.id}\`)` under the name.
- `transactions/page.tsx`: `<p className="muted mt-4 text-xs">{t('tx.mealCardNote')} {t('tx.transferNote')}</p>`.
- `settings/page.tsx`: a three-item security list (`t212.securityStorage`, `securityReadOnly`, `securitySchedule`).
- `Hint` from `@/components/ui` takes `text` and renders an accessible "i" popover.

## Scope
**In**: the files above plus `Hero.tsx`. **Out**: locale text (keys are reused), error messages, empty states, the
simulator disclaimer, and `accounts.purpose` on the portfolio and setup pages.

## Steps
1. Remove the footer in `layout.tsx`; add the disclaimer as a last `<p className="muted mt-6 text-xs">` on Settings.
2. Net worth explanation: `<Hint text={t('dashboard.netWorthHint')} />` after the hero label, no visible line.
3. Income total: remove the `dd`; put `<Hint text={t('income.totalHint')} />` after its `dt` label.
4. `AccountsPanel`: remove the purpose line; keep `row.extraText`, shown under the name only when present.
5. Transactions: replace the paragraph with `<p className="muted mt-4 text-xs">{t('tx.transferNote')}<Hint text={t('tx.mealCardNote')} /></p>`.
6. Settings security list: wrap in `<details className="mt-5 border-t border-line pt-3 text-xs"><summary>` using the
   `t212.securityReadOnly` text as the summary and the other two as the list items.
7. **Verify**: `npm run typecheck && npm test` → pass. Browser at 375px: hints open and stay inside the screen.

## Done criteria
- [ ] `grep -n "app.disclaimer" src/app/layout.tsx` → nothing; typecheck and tests pass; only in-scope files changed

## STOP conditions
- A locale-key test fails because a key is now unused.

## Maintenance notes
New explanations should default to a `Hint`, not a permanent line.
