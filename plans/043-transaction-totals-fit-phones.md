# Plan 043: Transaction summary totals fit on narrow phones

> **Executor instructions**: Follow step by step, verify each step, STOP on the listed conditions. Do not edit
> `plans/README.md`; the reviewer maintains it.
>
> **Drift check**: `git diff 82d4dae..HEAD -- src/app/transactions/page.tsx src/components/ui.tsx` should be empty.

## Status
- **Priority**: P1 · **Effort**: S · **Risk**: LOW · **Depends on**: 035–042 (branch `advisor/035-042-azulejo`)
- **Category**: bug · **Planned at**: commit `82d4dae`, 2026-12-02

## Why this matters
At 360px the three totals on `/transactions` overflow their boxes. "1.683,85 €" needs 88–115px (by theme) in a 67px
box, and in Caderneta and Talão the euro sign is hidden behind the next box. Money must never be cut or overlapped.

## Current state
`src/app/transactions/page.tsx`, about line 84:
```tsx
<div className={`mb-4 grid gap-3 ${meal > 0 ? 'grid-cols-3' : 'grid-cols-2'}`}>
  <Stat label={t('tx.outflow')} value={money(outflow)} />
  <Stat label={t('tx.inflow')} value={money(inflow)} tone="positive" />
  {meal > 0 && <Stat label={t('tx.mealCardTotal')} value={money(meal)} />}
</div>
```
`Stat` (`src/components/ui.tsx`) renders label, then value (`text-xl figure font-semibold sm:text-2xl`), in a `.card`
when `boxed` (default). It is also used by `reports/page.tsx` and `HistoryView.tsx`.

## Scope
**In**: `src/app/transactions/page.tsx`, `src/components/ui.tsx`. **Out**: every other `Stat` caller must look the
same; fonts, tokens, locales, calculations.

## Steps
1. Give `Stat` an optional prop `rowOnPhone?: boolean` (default false). When true, below `sm` the card is
   `flex flex-wrap items-baseline justify-between gap-x-3` (label left, figure right; the figure drops to its own
   line if both cannot fit) with tighter vertical padding (`py-2.5`); from `sm` up it looks exactly as today. The
   figure gets `whitespace-nowrap` and, in row mode, `ml-auto`; drop its `mt-1` below `sm` only.
2. In the page, use `grid-cols-1` below `sm` and the current column count from `sm` up
   (`sm:grid-cols-3` / `sm:grid-cols-2`, written as full class names), `gap-2 sm:gap-3`, and pass `rowOnPhone`.
3. Between 640px and 1023px check that three columns also fit; if a figure overflows there, move the column switch to
   `md` (and the row styles with it).
4. **Verify**: `npm run typecheck`, `npm test` (only accepted failure: the date-dependent one in
   `tests/interest-db.test.ts`), `npm run build`.
5. Browser, throwaway `DATA_DIR` only (never `npm run dev` as is, never the main checkout's `data/`):
   `/transactions` in all 4 palettes at 360, 375, 640, 768 and 1280px, with totals of about 1.683,85 € and with a
   temporary seven-figure expense (1.234.567,89 €) added to the throwaway database and removed afterwards. For every
   figure `scrollWidth <= clientWidth`, it lies inside its card, and the page has no horizontal scroll. Also look at
   Reports and History once to confirm they are unchanged.

## Done criteria
- [ ] typecheck, tests and build as above; only the two in-scope files changed
- [ ] No figure cut, overlapped or outside its card in any checked combination

## STOP conditions
- Fitting the figures would need a smaller font than `text-base` or abbreviating amounts.

## Maintenance notes
New summary rows with money should be checked at 360px in Caderneta and Talão, whose fonts are the widest.
