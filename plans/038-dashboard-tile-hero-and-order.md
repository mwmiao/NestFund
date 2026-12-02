# Plan 038: Dashboard opens with a tile hero sized by balance, and daily information comes first

> **Executor instructions**: Follow step by step, verify each step, STOP on the listed conditions, then update the row
> in `plans/README.md`.
>
> **Drift check**: `git diff --stat 3ee86b5..HEAD -- src/app/page.tsx src/components/dashboard src/components/income`
> Expected changes so far: none (035–037 do not edit these). Compare excerpts on any difference.

## Status
- **Priority**: P1 · **Effort**: M · **Risk**: MED (setup mode shares the layout)
- **Depends on**: 035 · **Category**: direction · **Planned at**: commit `3ee86b5`, 2026-12-02

## Why this matters
The dashboard is a stack of identical bordered cards. Monthly income details (rarely change) sit second; recent
transactions sit last. The Azulejo design opens with one blue block (total and what is left to spend) over a row of
coloured account tiles whose width follows the balance.

## Current state (`src/app/page.tsx`)
- Lines 94–98: `<h1>` + `<MonthPicker>`. Lines 100–112: alerts. Line 114: `{setupMode && <SetupPanel …/>}`.
- Lines 117–149: `<section className="card mb-4 grid …">` with `eyebrow` net worth (`<span className="total">{money(netWorth)}</span>`),
  hint `dashboard.netWorthHint`, and a three-column `<dl>`: spent (`s.mealCardSpent` note), saved (`ofPlanned` note),
  can spend (`hasIncome ? money(s.realAvailable) : '—'`, `<Hint text={t('dashboard.canSpendHint')} />`, link
  `dashboard.setIncome` to `/budget?m=${month}#income` when `!hasIncome && !setupMode`, red when negative).
- Line 151: `{show.incomeCard && <IncomeCard …/>}`. Lines 153–160: grid `lg:grid-cols-5` with `AccountsPanel`
  (`lg:col-span-3`, or 5 when `wide`), `GoalsCard` (2), `MonthBudgetCard` (3), `InvestmentsCard` (2).
- Lines 163–175: recent transactions `<Card title={t('dashboard.recent')}>` with `TransactionList … compact`.
- `NET_WORTH_ACCOUNTS = ['ctt','revolut','trading212','traderepublic','cash','other']`; `visible = visibleAccounts()`;
  `balances[id].balance`. Names: `accountName(id, t)` from `@/lib/labels`.
- Tokens from plan 035: Tailwind `bg-hero text-on-hero`; per account CSS vars `--tile-<id>`, `--on-tile-<id>`.

## Commands
`npm run typecheck`, `npm test` → pass. Browser: throwaway server only, never `npm run dev`.

## Scope
**In**: `src/app/page.tsx`, `src/lib/tiles.ts` (new), `src/components/dashboard/Hero.tsx` (new),
`src/components/dashboard/MonthBudgetCard.tsx` and `src/components/income/IncomeCard.tsx` (classes only),
both locale files, `tests/tiles.test.ts` (new).
**Out**: `src/lib/calc.ts`, any money calculation, `AccountsPanel` internals (plan 039).

## Steps
1. `src/lib/tiles.ts`:
```ts
import type { AccountId } from '@/lib/types';
export interface Tile { id: AccountId; balance: number; grow: number }
/** Positive balances, largest first. `grow` is the share of the shown total, never below 0.12 so small accounts stay readable. */
export function accountTiles(rows: { id: AccountId; balance: number }[]): Tile[] {
  const shown = rows.filter((r) => r.balance > 0).sort((a, b) => b.balance - a.balance);
  const total = shown.reduce((s, r) => s + r.balance, 0);
  return shown.map((r) => ({ ...r, grow: Math.max(r.balance / total, 0.12) }));
}
```
2. `tests/tiles.test.ts`: empty input → `[]`; zero and negative balances dropped; sorted descending; a 1-euro account
   beside 10 000 gets `grow === 0.12`. **Verify**: `npm test` → pass.
3. `Hero.tsx` (server component). Props: `netWorth`, `tiles`, `spent`, `mealSpent`, `saved`, `savingsPlanned`,
   `canSpend: number | null` (null = no income), `showSetIncome`, `month`, `t`, `locale`.
   Markup: a `<section className="mb-4">` containing
   - a block `bg-hero text-on-hero p-5 sm:p-7 rounded-card`: label `dashboard.netWorth` (`text-sm`), the figure
     `figure text-[2.6rem] sm:text-6xl font-bold` wrapped in `<span className="total">`, then one sentence
     `text-lg`: if `canSpend === null` the new key `dashboard.noIncomeYet` plus (when `showSetIncome`) an underlined
     link; else new key `dashboard.freeToSpend` with `{amount}` (negative: `dashboard.overBy` with the absolute
     amount, prefixed by `<span aria-hidden>▲ </span>`). Keep the `Hint` with `dashboard.canSpendHint` after it.
   - when `tiles.length`: `<ul className="flex flex-wrap">`; each `<li style={{ flexGrow: tile.grow, flexBasis: '8rem' }}>`
     holds a `Link` to `/transactions?account=<id>` with
     `style={{ background: \`rgb(var(--tile-${id}))\`, color: \`rgb(var(--on-tile-${id}))\` }}`, class
     `block min-h-16 px-4 py-3`, account name (`text-sm`) over `figure text-xl font-bold`.
   - a plain line `flex flex-wrap gap-x-8 gap-y-1 border-b-2 border-ink py-3 text-sm`:
     "`dashboard.spentMonth`: **amount**" (append `ofWhichMeal` in `muted` when `mealSpent > 0`) and
     "`dashboard.savedMonth`: **amount**" (append `ofPlanned` when `savingsPlanned > 0`). No `eyebrow` classes.
   New keys: `dashboard.freeToSpend` (pt "Ainda podes gastar {amount} este mês", en "{amount} still free to spend this
   month"), `dashboard.overBy` (pt "Já passaste {amount} do disponível", en "{amount} over what was available"),
   `dashboard.noIncomeYet` (pt "Falta o rendimento deste mês.", en "This month's income is not set.").
4. In `page.tsx` replace lines 117–149 with `<Hero … tiles={accountTiles(NET_WORTH_ACCOUNTS.filter((a) => visible.includes(a)).map((id) => ({ id, balance: balances[id].balance })))} />`.
5. Reorder what follows. When **not** `setupMode`:
   grid `grid grid-cols-1 gap-4 lg:grid-cols-5` with, in this order: recent transactions Card (`lg:col-span-3`),
   `MonthBudgetCard` (change its class to `lg:col-span-2`), `AccountsPanel` (3), `GoalsCard` (2),
   `<div className="lg:col-span-3"><IncomeCard/></div>`, `InvestmentsCard` (2).
   When `setupMode`: keep today's behaviour (the `show.*` conditions), every item `lg:col-span-5` via a wrapper div,
   accounts first. Remove `mb-4` from `IncomeCard`'s root section and change its `sm:grid-cols-4` to `grid-cols-2`.
   Remove the separate recent card below the grid.
   **Verify**: `npm run typecheck` → exit 0.
6. Browser at 1280px and 375px with a few balances and transactions entered in the throwaway app: no horizontal
   scroll; tiles wrap; negative balance account is absent from tiles but listed under Accounts; a fresh database (setup
   mode) shows the checklist, hero with `0,00 €` and no tiles. Check all four themes.

## Done criteria
- [ ] typecheck and tests pass, including `tests/tiles.test.ts`
- [ ] `grep -n "divide-x" src/app/page.tsx` returns nothing; only in-scope files changed

## STOP conditions
- Showing a figure requires changing `calc.ts` or the meaning of any number.

## Maintenance notes
Meal card stays out of the tiles because it is not part of net worth. Reviewer: check negative "left to spend".
