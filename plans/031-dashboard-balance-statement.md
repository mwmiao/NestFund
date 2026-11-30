# Plan 031: Dashboard as a balance statement (serif figures, double-rule total, dotted-leader account rows)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 2352233..HEAD -- src/app/page.tsx src/components/dashboard/AccountsPanel.tsx src/components/ui.tsx`
> Plan 029 is expected to have changed `ui.tsx` (`PageHeader`). If anything else changed, compare the
> "Current state" excerpts against the live code; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: plans/029-ledger-design-foundation.md (needs `.figure`, `.total`, `.eyebrow`, `brass`)
- **Category**: direction (product identity)
- **Planned at**: commit `2352233`, 2026-11-30

## Why this matters

The dashboard is the first screen and currently reads like a SaaS template: a big sans-serif number, round
pastel letter avatars, rounded pill progress bars. A personal-finance product should look like what people already
trust for money: a statement. This plan turns the top block into a "balance" (serif figure, double brass rule under
the total, vertical rules between the three monthly totals) and the account list into statement lines
(`Banco CTT ........ 1.348,20 €`) with a thin colour tab instead of a letter bubble.

## Current state

- `src/app/page.tsx` (dashboard; server component). The title and the hero block:

```tsx
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">{t('dashboard.title')}</h1>
```

```tsx
      <section className="card mb-4 grid gap-6 lg:grid-cols-[1.3fr_2fr] lg:items-end">
        <div>
          <div className="eyebrow">{t('dashboard.netWorth')}</div>
          <div className="mt-1 text-[2.25rem] font-semibold leading-tight tracking-tight tabular-nums sm:text-display">{money(netWorth)}</div>
          <div className="muted mt-1 text-xs">{t('dashboard.netWorthHint')}</div>
        </div>
        <dl className="grid grid-cols-3 gap-3 border-t border-line pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <div>
            <dt className="eyebrow">{t('dashboard.spentMonth')}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">{money(spent)}</dd>
            ...
```
  (the other two `<div>`s have the same structure with `savedMonth` — class `text-positive` on the figure — and
  `canSpend` with the `Hint`, the conditional `text-negative`, and the "set income" link).
- `src/components/dashboard/AccountsPanel.tsx` (client component). Each account row (inside
  `<ul className="-my-1 divide-y divide-line/70">`):

```tsx
                <Link href={`/transactions?account=${row.id}`} className="-ml-2 flex min-w-0 flex-1 items-center gap-3 rounded-control px-2 py-2 transition hover:bg-raised/60">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold" style={{ background: `${meta.color}1f`, color: meta.color }} aria-hidden>
                    {accountName(row.id, t).charAt(0)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-snug">{accountName(row.id, t)}</span>
                    <span className="muted block truncate text-xs">{t(`accounts.purpose.${row.id}`)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={`block text-sm font-semibold tabular-nums ${row.balance < 0 ? 'text-negative' : ''}`}>
                      {row.balanceText || <span className="muted font-normal">{t('accounts.noCheckIn')}</span>}
                    </span>
                    {row.extraText && <span className={`block text-xs tabular-nums ${toneClass[row.extraTone ?? 'muted']}`}>{row.extraText}</span>}
                  </span>
                </Link>
```
  and, further down, the inline "update balance" panel: `<div className="mb-2 ml-12 rounded-control border border-line bg-raised/50 p-3">`.
- `src/components/ui.tsx`: `Stat` (label + `text-xl font-semibold tabular-nums` value) and `ProgressBar`
  (`rounded-full` track `bg-raised` with `h-1.5`/`h-2`, fill `rounded-full`, `role="progressbar"` and ARIA attributes —
  keep the ARIA and the `value`/`color`/`tone`/`size` props exactly).
- After plan 029: `.figure` (serif, lining + tabular numerals), `.total` (brass double underline), `.eyebrow` (small
  caps), `brass` colour, `border-line` is the tan ruled-line colour.
- Conventions: components receive already-formatted strings from the server (`money(...)`); do not add formatting
  logic to client components. No new i18n keys are needed in this plan.

## Commands you will need

| Purpose   | Command             | Expected on success |
|-----------|---------------------|---------------------|
| Typecheck | `npm run typecheck` | exit 0              |
| Tests     | `npm test`          | all pass            |
| Preview   | launch config `nestfund-throwaway` (port 7788) | `/` renders |

## Scope

**In scope**:
- `src/app/page.tsx` (the `<h1>` class and the hero `<section>` only)
- `src/components/dashboard/AccountsPanel.tsx` (the account row markup and the `ml-12` offset only)
- `src/components/ui.tsx` (`Stat` value class and `ProgressBar` shape only)

**Out of scope** (do NOT touch):
- Data fetching, props, i18n keys, the quick-transfer form, the inline balance form logic.
- `GoalsCard.tsx`, `MonthBudgetCard.tsx`, `InvestmentsCard.tsx`, `IncomeCard.tsx` (they inherit the new tokens;
  restyling them is a follow-up).
- `ProgressBar`'s props/ARIA; `TransactionList.tsx` (plan 032).

## Git workflow

- Branch: `advisor/031-dashboard-statement`; short imperative commits; do NOT push or open a PR.

## Steps

### Step 1: Dashboard title

In `src/app/page.tsx` change the h1 class to `font-serif text-2xl font-semibold tracking-tight sm:text-[1.9rem]`.

### Step 2: The balance block

Replace the hero `<section>` with this structure (keep every existing expression and condition inside; only classes
and the wrappers change):

- `<section className="card mb-4 grid gap-6 lg:grid-cols-[1.3fr_2fr] lg:items-end">` stays.
- First column: the figure `<div>` becomes
  `<div className="figure total mt-1 text-[2.4rem] font-semibold leading-tight tracking-tight sm:text-[2.9rem]">{money(netWorth)}</div>`
  (note: `.figure` already gives tabular numerals; drop `tabular-nums` and `sm:text-display`). Add `pb-1` to the
  wrapper `div` so the double underline is not clipped.
- Second column: the `<dl>` becomes
  `<dl className="grid grid-cols-3 divide-x divide-line border-t border-line pt-4 lg:border-l lg:border-t-0 lg:pl-0 lg:pt-0">`
  and each of its three child `<div>`s gets `className="px-3 first:pl-0 lg:first:pl-6"` (rules between the totals,
  like the columns of a statement).
- Each of the three `<dd>` figures: replace `font-semibold tabular-nums` with `figure font-semibold` and keep the
  existing size and tone classes (`text-lg ... sm:text-xl` → `text-lg ... sm:text-[1.4rem]`), including
  `text-positive` on "saved" and the conditional `text-negative` on "can spend".

**Verify**: `npm run typecheck` → exit 0.

### Step 3: Account rows as statement lines

In `AccountsPanel.tsx` replace the inside of the row `Link` (the avatar span, the name/purpose span and the balance
span) with:

```tsx
                  <span aria-hidden className="w-1 self-stretch rounded-full" style={{ background: meta.color }} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="text-sm font-medium leading-snug">{accountName(row.id, t)}</span>
                      <span aria-hidden className="mb-1 min-w-4 flex-1 border-b border-dotted border-line" />
                      <span className={`figure shrink-0 text-[0.95rem] font-semibold ${row.balance < 0 ? 'text-negative' : ''}`}>
                        {row.balanceText || <span className="muted font-sans text-sm font-normal">{t('accounts.noCheckIn')}</span>}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-baseline justify-between gap-3 text-xs">
                      <span className="muted truncate">{t(`accounts.purpose.${row.id}`)}</span>
                      {row.extraText && <span className={`shrink-0 tabular-nums ${toneClass[row.extraTone ?? 'muted']}`}>{row.extraText}</span>}
                    </span>
                  </span>
```

Change the inline update panel's `ml-12` to `ml-4` (it used to line up under the avatar; the colour tab is narrower).
The `Link`'s own classes stay (`-ml-2 flex min-w-0 flex-1 items-center gap-3 ...`).

**Verify**: `npm run typecheck` → exit 0. `grep -n "charAt(0)" src/components/dashboard/AccountsPanel.tsx` → no matches.

### Step 4: Square-ish progress bars and serif stat figures

In `src/components/ui.tsx`:

- `ProgressBar`: outer div class `rounded-full` → `rounded-sm ring-1 ring-inset ring-line/70`; the inner fill
  `rounded-full` → `rounded-sm`. Nothing else (keep ARIA, `style`, sizes).
- `Stat`: value class `font-semibold tabular-nums tracking-tight` → `figure font-semibold tracking-tight`.

**Verify**: `npm test` → all pass.

### Step 5: Look at it

With the `nestfund-throwaway` preview open `/` in dark and light, at 1280 px and 375 px, with sample data (use the
app's sample-data path from Setup if the page is empty). Confirm: serif net-worth figure with a brass double
underline that is not clipped; three monthly totals separated by thin vertical rules (no wrapping/overflow at 375 px
— if "Ainda podes gastar" wraps badly, reduce the `sm:text-[1.4rem]` only, not the structure); account rows read
`name ····· balance` with the purpose line below and a coloured tab at the left; open one account's pencil
(inline edit) and confirm the form is aligned under the row; goal/budget bars are flat-ended. Take a desktop and a
mobile screenshot for your report.

## Test plan

- No new unit test: presentation only. Existing tests must pass unchanged.
- Manual check in Step 5 covers: negative balance (`text-negative`), account without a check-in (shows the muted
  "no check-in" text), Trading 212 row with the gain line (`extraText`).

## Done criteria

- [ ] `npm run typecheck` exits 0; `npm test` exits 0
- [ ] `grep -n "total" src/app/page.tsx` shows the `figure total` figure; `grep -n "border-dotted" src/components/dashboard/AccountsPanel.tsx` matches
- [ ] `grep -n "rounded-full" src/components/ui.tsx` shows no match inside `ProgressBar`
- [ ] Only the three in-scope files modified
- [ ] `plans/README.md` status row updated

## STOP conditions

- The hero or row markup differs from the excerpts (drift).
- At 375 px the monthly totals cannot fit three-across without truncating a figure and the size tweak does not fix it
  (report with a screenshot instead of changing the grid).
- A test fails because it asserts on `ProgressBar`/`Stat` markup.

## Maintenance notes

- Any new money figure in a card should use `.figure`; ordinary counts/dates stay sans.
- The dotted leader is decorative (`aria-hidden`); screen readers still read name, balance, purpose in order.
- Deferred on purpose: restyling `GoalsCard`, `MonthBudgetCard`, `InvestmentsCard` and `IncomeCard` internals, and
  charts (colours come from data props; see plan 032 for the palette).
