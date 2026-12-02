# Plan 039: Remove side stripes and nested boxes; one number style; theme-aware charts

> **Executor instructions**: Follow step by step, verify each step, STOP on the listed conditions, then update the row
> in `plans/README.md`.
>
> **Drift check**: `git diff --stat 3ee86b5..HEAD -- src/components src/app/reports src/app/portfolio`
> Changes from plans 035–038 are expected; the excerpts below must still match.

## Status
- **Priority**: P2 · **Effort**: M · **Risk**: LOW · **Depends on**: 035, 038
- **Category**: direction · **Planned at**: commit `3ee86b5`, 2026-12-02

## Why this matters
Repeated card-and-label patterns make the app look generated: coloured side stripes, four identical stat cards, a box
inside the portfolio card, big numbers in two different styles, and hard-coded chart colours that ignore the theme.

## Current state
- `TransactionList.tsx:66` and `AccountsPanel.tsx:150`: `<span aria-hidden className="w-1 self-stretch rounded-full" style={{ background: … }} />`.
- `AccountsPanel.tsx:154`: dotted leader `<span aria-hidden className="mb-1 min-w-4 flex-1 border-b border-dotted border-line" />`.
- `app/reports/page.tsx:111-116`: `<div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">` of four `<Stat>` (boxed).
- `components/ui.tsx` `Stat({label,value,hint,tone,boxed=true})`.
- `T212LiveStatus.tsx:85`: `<div className="mb-4 flex … rounded-xl border border-line px-3 py-2 text-sm" data-testid="t212-live">`.
- `portfolio/page.tsx:62`, `InvestmentsCard.tsx:35`, `IncomeCard.tsx:53,60,67,72`: big numbers use `tabular-nums`
  without `figure`.
- Hard-coded series colours: `reports/page.tsx:213-237` (`#3a8a62`, `#4482a7`, `#6077be`), `HistoryView.tsx:97-124`
  (same plus `#9467c1`, `#52525b`), `EtfSimulator.tsx:28-29`, `HouseSimulator.tsx:124-125`, `portfolio/page.tsx:123`
  (`#8b8b96`), `Charts.tsx:32-33,179` (`#71717a` axis, grid, cursor).
- Non-theme radii: `rounded-xl`, `rounded-lg`, `rounded-[0.6rem]` in `ReportTabs.tsx`, `TransactionForm.tsx`,
  `Charts.tsx`, `T212LiveStatus.tsx`, `settings/page.tsx`, `setup/page.tsx`, `categories/page.tsx`,
  `FixedExpensesForm.tsx`, `EtfSimulator.tsx`, `HouseSimulator.tsx`, `LanguageSwitcher.tsx`, file inputs
  (`file:rounded-lg`) in `ImportCsvForm.tsx`, `settings/backup/page.tsx`, `TransactionForm.tsx`.
- Category and account identity colours are data (`c.color`, `ACCOUNTS[id].color`): leave them.

## Commands
`npm run typecheck`, `npm test` → pass. Browser: throwaway server only.

## Scope
**In**: the files named above, `globals.css` (add chart tokens).
**Out**: `ACCOUNTS` and category colours, `seed.ts`, the `rounded-full` on dots, toggles, spinners and badge counters;
`TransactionForm` account picker (plan 042).

## Steps
1. Stripes → squares: in both lists use `<span aria-hidden className="h-3 w-3 shrink-0" style={{ background: … }} />`.
   Delete the dotted leader and give the name span `flex-1`. **Verify**: `grep -rn "w-1 self-stretch" src` → nothing.
2. In `ui.tsx` add `StatBand({ children })`: `<dl className="mb-4 grid grid-cols-2 border-y-2 border-ink lg:grid-cols-4">`,
   and make `Stat` with `boxed={false}` render `<div className="p-3"><dt className="eyebrow">…</dt><dd …>…</dd>…</div>`.
   Use it on reports. `grep -rn "<Stat" src` first and keep other callers rendering as before.
3. `T212LiveStatus` root: `mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line pb-3 text-sm`
   (keep `data-testid`).
4. Add `figure` to the big numbers listed.
5. Chart tokens in `globals.css`: add to each of the 8 palette blocks `--chart-1: var(--info); --chart-2: var(--positive);
   --chart-3: var(--accent); --chart-muted: var(--subtle);` (once in `:root` is enough if the others do not override).
   Replace the hard-coded colours with `'rgb(var(--chart-1))'` (value/Trading 212), `'rgb(var(--chart-2))'`
   (projected/balance/savings), `'rgb(var(--chart-3))'` (third series), `'rgb(var(--chart-muted))'` (invested,
   deposited, contributed, rest, axis, grid, cursor). Two series in one chart must use different tokens.
6. Replace the listed `rounded-xl` / `rounded-lg` / `rounded-[0.6rem]` with `rounded-control`.
   **Verify**: `grep -rnE "rounded-(xl|lg)|rounded-\[0\.6rem\]" src` → nothing;
   `grep -rnE "#(3a8a62|4482a7|6077be|52525b|8b8b96)" src/components/reports src/components/simulators src/app/reports/page.tsx src/app/portfolio` → nothing.
7. `npm test` → pass. Browser: `/reports`, `/reports/over-time`, `/portfolio`, `/simulators` (enter a house price) in
   Azulejo and Talão, dark and light: every chart line, bar and legend is visible and distinct.

## Done criteria
- [ ] typecheck, tests, both greps above clean; only in-scope files changed

## STOP conditions
- A chart renders blank or black with `rgb(var(--…))` colours: report which, do not revert silently.

## Maintenance notes
New charts should use the chart tokens. Chart data tables (accessibility) must be left intact.
