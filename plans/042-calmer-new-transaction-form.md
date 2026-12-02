# Plan 042: Calmer new-transaction form: account grid, one category control at a time, fewer chips

> **Executor instructions**: Follow step by step, verify each step, STOP on the listed conditions, then update the row
> in `plans/README.md`.
>
> **Drift check**: `git diff 3ee86b5..HEAD -- src/components/transactions/TransactionForm.tsx` should show only class
> changes (`rounded-*`). Anything else: compare excerpts, STOP on mismatch.

## Status
- **Priority**: P2 · **Effort**: M · **Risk**: MED (daily-use form; a lost field value would corrupt records)
- **Depends on**: 035, 039 · **Category**: direction · **Planned at**: commit `3ee86b5`, 2026-12-02

## Why this matters
On a phone the form shows five recent-purchase pills, six category pills plus a full category dropdown, and seven
account pills: about twenty targets before the date.

## Current state (`TransactionForm.tsx`)
- Lines 49–73 `AccountChips`: `role="radiogroup"` flex-wrap of `rounded-full` buttons, hidden input `name={name}`,
  active button filled with `ACCOUNTS[a].color` and white text.
- Line 151: `const recentChips = … ? recents.slice(0, 5) : [];`
- Lines 262–294: `chipCategories` chip row (`aria-pressed`, `.chip` / `.chip-active`), then
  `<select name="categoryId" value={categoryId} aria-label={t('tx.category')} className="input" …>` with
  `fitting` options and an `others` optgroup. Lines 244–261 show a suggestion button above them.
- `pickCategory(value)` sets the category and may set the account. Do not change it.

## Scope
**In**: `TransactionForm.tsx`, both locale files. **Out**: `actions.ts`, `tx-options.ts`, `tx-recent.ts`, field names,
the suggestion, recurring and attachment logic.

## Steps
1. `recents.slice(0, 5)` → `recents.slice(0, 3)` (the `datalist` keeps all).
2. Category: add `const [allCategories, setAllCategories] = useState(false)` and
   `const showSelect = allCategories || chipCategories.length === 0 || (!!categoryId && !chipCategories.some((c) => String(c.id) === categoryId))`.
   Keep the `<select name="categoryId">` **always rendered** (so its value always submits) and add `hidden` to its
   class when `!showSelect`. At the end of the chip row, when `!showSelect`, add
   `<button type="button" className="chip" onClick={() => setAllCategories(true)}>{t('tx.moreCategories')}</button>`.
   Locale: `tx.moreCategories` pt "Mais…", en "More…".
3. Accounts: replace the `AccountChips` markup with a `grid grid-cols-3 gap-px border border-line bg-line` radiogroup;
   each button `flex min-h-12 items-center gap-2 bg-surface px-2 text-left text-[13px] font-medium`, containing a 10px
   square of the account colour and the name (`truncate`). Active: no inline colour; classes `bg-brand-700 text-white`
   instead of `bg-surface`. Keep `type="button"`, `role="radio"`, `aria-checked`, the hidden input and `exclude`.
   If the grid has empty cells, wrap with `bg-surface` fillers or use `gap-1` without the background.
4. **Verify**: `npm run typecheck && npm test` → pass.
5. Browser (throwaway server, 375px): save an expense picking a chip category; save one picking a category through
   "More…"; save a transfer (destination required still works); edit a saved transaction whose category is not among
   the chips (select visible, correct value); "Save + new"; a recent chip fills category and account. After each, the
   list shows the right category and account.

## Done criteria
- [ ] typecheck and tests pass; `grep -n "rounded-full" src/components/transactions/TransactionForm.tsx` shows only dots/suggestion badge
- [ ] All six browser cases pass; only in-scope files changed

## STOP conditions
- Any saved transaction loses or changes its category or account.

## Maintenance notes
Reviewer: confirm the hidden `select` still carries the value on submit.
