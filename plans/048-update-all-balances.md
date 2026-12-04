# Plan 048: All account balances can be updated on one screen

> **Executor instructions**: Follow step by step and run every verification. On any "STOP condition", stop and report.
> When done, update this plan's row in `plans/README.md` unless a reviewer maintains it.
>
> **Drift check (run first)**: `git diff --stat 4cfcea6..HEAD -- src/app/actions.ts src/lib/repo.ts src/components/dashboard/AccountsPanel.tsx src/app/page.tsx`
> Plans 044, 045 and 047 changed `resetDataAction` and where `ONBOARDING_STEPS` is declared; that is expected.

## Status

- **Priority**: P2
- **Effort**: S–M
- **Risk**: LOW
- **Depends on**: none (run after 047)
- **Category**: direction
- **Planned at**: commit `4cfcea6`, 2026-12-04

## Why this matters

Entering real balances is the first thing to do after a reset and a recurring chore. Today the dashboard takes one
account at a time: pencil, type, save, page reload, repeat. One screen with a field per account does it in one save.

## Current state

- `src/components/dashboard/AccountsPanel.tsx`: header holds a "Transfer" button and a `Link` to `/portfolio`
  (`t('dashboard.seeAll')`); each row has an inline form posting to `saveSnapshotAction`.
- `src/app/actions.ts`:
  ```ts
  export async function saveSnapshotAction(fd: FormData) {
    const account = optAccount(fd, 'account') ?? 'trading212';
    const value = optNum(fd, 'value');
    if (value == null) return;
    ...
    repo.addSnapshot({ date: ..., account, value,
      // Only Trading 212 has a cost basis different from its balance.
      invested: account === 'trading212' ? (optNum(fd, 'invested') ?? value) : value, notes: ... });
  ```
  Helpers there: `str(fd, k)`, `refresh()`, and `parseMoney` from `@/lib/format`.
- `src/lib/repo.ts`: `accountBalances()` → `Record<AccountId, { account, balance, invested, since: string | null }>`;
  `addSnapshot({ date, account, value, invested, notes })` stamps `created_at`; `visibleAccounts()`.
- `src/app/page.tsx` decides whether Trading 212 is API-synced:
  ```ts
  const etf = etfSummary(balances.trading212, t212);   // etfSummary from '@/lib/portfolio', t212 = getT212Status() from '@/lib/t212'
  row.apiSynced = t212.connected && etf.source === 'api';
  ```
- `src/components/AmountInput.tsx`: `<AmountInput name signed? …>` validated amount field ("12,50"); `signed` allows a minus.
- `src/lib/flash.ts`: a redirect to `/?saved=1` shows the "Saved" toast.
- Page conventions: `PageHeader`, `Card`, `Alert` from `@/components/ui`; `AccountBadge`; `SubmitButton`;
  `export const generateMetadata = pageTitle('<key>')` (enforced by a test); `accountName(id, t)` from `@/lib/labels`;
  `formatMoney(v, locale)`; `toInputDecimal(v)`. Model the row layout on the `balances` step of `src/app/setup/page.tsx`.
- The service worker only stores an allow-list of pages (`PAGE_ALLOW` in `src/lib/sw-main.ts`); a new page is not
  cached, which is correct.

**Decisions**: fields start empty (the current value is the placeholder); only filled fields create a check-in; one
unreadable field means nothing is saved.

## Commands you will need

| Purpose | Command | Expected |
|---|---|---|
| Type check | `npm run typecheck` | exit 0 |
| Tests | `npm test` | all pass |

Never run `npm run dev` (real database). Browser checks use the `nestfund-throwaway` entry of `.claude/launch.json`.

## Scope

**In scope**: `src/lib/balance-update.ts` (create), `src/app/balances/page.tsx` (create), `src/app/actions.ts` (add one
action), `src/lib/repo.ts` (add `addSnapshots`), `src/components/dashboard/AccountsPanel.tsx` (one link), both locale
files, `tests/balance-update.test.ts` (create).

**Out of scope**: `saveSnapshotAction`, the inline per-account form, navigation components, the setup wizard,
`calc.ts`.

## Git workflow

Branch `advisor/048-update-all-balances`; plain imperative commit messages; do not push.

## Steps

### Step 1: Pure planner `src/lib/balance-update.ts`

```ts
export interface BalanceField { account: AccountId; value: string; invested?: string }
export interface CurrentBalance { balance: number; invested: number; since: string | null }
export type BalancePlan =
  | { ok: true; snapshots: { account: AccountId; value: number; invested: number }[] }
  | { ok: false; error: 'amount' | 'none' };
export function planBalanceUpdates(fields: BalanceField[], current: Record<AccountId, CurrentBalance>): BalancePlan
```

Rules, per field (strings trimmed, parsed with `parseMoney`):
- both empty → skipped;
- a non-empty string that does not parse → `{ ok: false, error: 'amount' }` for the whole request;
- for `trading212`: `value` = typed value or current balance; `invested` = typed invested (absolute value), else the
  current invested when `since` is set, else `value`. **A blank invested field must not overwrite the cost basis.**
- other accounts: `invested = value`; a typed `invested` is ignored;
- no snapshots at the end → `{ ok: false, error: 'none' }`.

`tests/balance-update.test.ts`: one case per rule above, plus `'1.500'` read as 1500 and a negative balance.

**Verify**: `npx vitest run tests/balance-update.test.ts` → all pass.

### Step 2: Save

`repo.ts`, after `addSnapshot`:

```ts
/** Several check-ins saved together: all or none. */
export function addSnapshots(list: Omit<Snapshot, 'id' | 'createdAt'>[]) {
  getDb().transaction(() => list.forEach(addSnapshot))();
}
```

`actions.ts`, new `saveAllBalancesAction(fd)`: accounts = `repo.visibleAccounts()` minus `trading212` when it is
API-synced (same test as the dashboard); fields `value_<account>` and `invested_trading212`; call
`planBalanceUpdates(fields, repo.accountBalances())`; on error `redirect('/balances?error=<code>')`; else
`repo.addSnapshots` with `date: todayISO()`, `notes: null`; `refresh()`; `redirect('/?saved=1')`.

### Step 3: Page `/balances`

One `Card` with a form. Per account: `AccountBadge`, last check-in date or "no check-in yet", and
`<AmountInput name={`value_${a}`} signed placeholder={current balance via toInputDecimal} aria-label={account name} />`.
For `trading212` add `invested_trading212` (unsigned) below it. An API-synced Trading 212 shows the balance and
`t('dashboard.apiSyncedHint')` without inputs. `autoFocus` on the first input; `enterKeyHint="done"`.
`SubmitButton` and a Cancel link to `/`. Show `Alert tone="danger"` for `?error=amount|none`.

Locales: new group `balances` in both files: `title` ("Update balances" / "Atualizar saldos"), `hint` ("Type only the
balances you want to record today. Blank fields stay as they are."), `lastCheckIn` ("Last check-in {date}"),
`errors.amount` ("One amount could not be read. Nothing was saved."), `errors.none` ("Type at least one balance.");
and `dashboard.updateAll` ("Update all" / "Atualizar todos").

### Step 4: Entry point

In `AccountsPanel.tsx`, in the header button group before the "see all" link:
`<Link href="/balances" className="link px-1">{t('dashboard.updateAll')}</Link>`.

**Verify**: `npm run typecheck && npm test` → exit 0.

### Step 5: Browser check (throwaway server, 375 px)

The dashboard card header does not overflow in pt-PT; filling two accounts and saving updates both and shows "Saved";
blank fields keep their values. If you cannot use a browser, say so.

## Done criteria

- [ ] `npm run typecheck` and `npm test` exit 0; planner tests pass
- [ ] Only in-scope files changed; `plans/README.md` row updated

## STOP conditions

- The excerpts do not match the code.
- The header link cannot fit at 375 px without restructuring `AccountsPanel` (report with a screenshot or description).

## Maintenance notes

A new account in `ACCOUNT_IDS` appears automatically. A home-screen shortcut to `/balances` was left out on purpose.
