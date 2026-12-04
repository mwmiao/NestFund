# Plan 049: A bank's CSV statement can be imported by choosing its columns

> **Executor instructions**: Follow step by step and run every verification. On any "STOP condition", stop and report.
> When done, update this plan's row in `plans/README.md` unless a reviewer maintains it.
>
> **Drift check (run first)**: `git diff --stat 4cfcea6..HEAD -- src/lib/csv.ts src/lib/backup.ts src/lib/backup-format.ts src/lib/import-plan.ts src/lib/categorize.ts src/app/transactions/page.tsx src/app/settings/backup/page.tsx`
> Differences from plans 044–047 are expected. `BTransaction` must have an optional `createdAt` (plan 045); if not, STOP.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED (bulk creation of transactions)
- **Depends on**: plans/045
- **Category**: direction
- **Planned at**: commit `4cfcea6`, 2026-12-04

## Why this matters

The fastest way to enter months of data is the bank's own export, but the current CSV import only accepts its own
column names, ignores the minus sign (money received becomes a purchase) and books everything to Banco CTT unless an
`account` column says otherwise. This adds a separate "bank statement" import: pick the account, confirm which columns
are date, description and amount, review every row, import.

No real bank file was available when planning, so nothing here may depend on one bank's layout: column names are only
used to **pre-select** the mapping.

## Current state

- `src/lib/csv.ts`: `detectDelimiter(text): ',' | ';'` (looks at the first line only);
  `parseCsv(input, delimiter = detectDelimiter(input)): string[][]` handles quotes, strips a BOM, drops blank rows.
- `src/lib/tx-csv.ts`: the app's own CSV format. Its header comment and behaviour stay unchanged.
- `src/lib/backup.ts`: `stageImport(kind, content)` / `readStaged(token)` / `discardStaged(token)` keep an upload in
  `DATA_DIR/imports`; `export type StagedKind = 'json' | 'csv';` and `readStaged` loops over `['json', 'csv']`
  (`discardStaged` too). `readBackupData()` returns current data. `applyRestore(plan, fileTransactions)` writes in one
  transaction after saving `nestfund-before-import-….db`, and returns `{ backup, created, updated }`.
- `src/lib/backup-format.ts`: `emptyData()`, `planRestore(file, current)`, `BTransaction` (`date, amount` positive
  euros, `type, description, category` ref or null, `subcategory, account, toAccount, paymentMethod, merchant, notes,
  recurring, recurrence`, optional `createdAt`), `categoryRef(c)`.
- `src/lib/import-plan.ts`: `buildImportPlan(kind, content)` handles `json` and `csv`.
- `src/lib/categorize.ts`: `normalize(text)`; `suggestCategory({ description, merchant, account, kind }, { rules, history, categories })`
  → `{ categoryId, source: 'rule' | 'history' | 'keyword', matched } | null`. `kind` is `'spending' | 'income' | 'transfer'`.
- `src/lib/rules-repo.ts`: `listRules()`, `historyHints()`. `src/lib/repo.ts`: `listCategories()`, `listTransactions()`, `visibleAccounts()`.
- `src/lib/format.ts`: `parseMoney` reads `1.234,56`, `1,234.56`, `-12,50`; strips `€` and spaces; rejects `+`.
- `src/lib/dates.ts`: `isISODate`, `parseFlexibleDate` (ISO or `DD/MM/YYYY`, `-` or `.`).
- `src/app/backup-actions.ts`: `MAX_IMPORT_BYTES = 9 * 1024 * 1024`; `tooMany(...)` pattern.
- Balances: `accountBalance` (`src/lib/calc.ts`) counts a movement on the same day as a balance check-in only when its
  `createdAt` is later than the check-in's. Imported bank rows must therefore get `createdAt: `${date} 00:00:00``, so a
  balance already recorded that day is not changed twice.
- The app's rule: category suggestions are not applied silently. Here every row shows its category in the preview, and
  only the user's own rules are applied unless they tick a box for history and known names.

Conventions: pages have `generateMetadata = pageTitle(key)`; strings in both locale files; UI parts `PageHeader`,
`Card`, `Alert`, `SubmitButton`; see `src/app/settings/backup/import/page.tsx`.

## Commands you will need

| Purpose | Command | Expected |
|---|---|---|
| Type check | `npm run typecheck` | exit 0 |
| Tests | `npm test` | all pass |
| Focus | `npx vitest run tests/bank-csv` | all pass |

Never run `npm run dev` (real database). Browser checks use the `nestfund-throwaway` entry of `.claude/launch.json`.
Use only invented statement data in tests; never read the owner's files or `data/`.

## Scope

**In scope**: `src/lib/bank-csv.ts` (create), `src/lib/csv.ts` (widen the delimiter parameter to `string`),
`src/lib/backup.ts` (add staged kind `bank`), `src/lib/import-plan.ts` (reject kind `bank`),
`src/app/bank-import-actions.ts` (create), `src/app/transactions/import/page.tsx` (create),
`src/app/transactions/page.tsx` and `src/app/settings/backup/page.tsx` (one link each), both locale files, both READMEs,
`tests/bank-csv.test.ts` and `tests/bank-import-db.test.ts` (create).

**Out of scope**: `tx-csv.ts` and its behaviour, XLS/OFX/PDF files, detecting transfers between own accounts, currency
conversion, bank fee/state columns, saved mapping presets.

## Git workflow

Branch `advisor/049-bank-import`; commit per step; plain imperative messages; do not push.

## Steps

### Step 1: Pure parser `src/lib/bank-csv.ts`

```ts
export interface BankMapping { header: number; date: number; description: number; amount: number | null; debit: number | null; credit: number | null; flip: boolean }
export interface BankRow { row: number; date: string; amount: number /* positive */; direction: 'out' | 'in'; description: string }
export interface BankInvalid { row: number; reason: 'date' | 'amount' | 'description' }
export function decodeStatement(bytes: ArrayBuffer): string
export function readBankTable(text: string): { delimiter: string; rows: string[][]; guess: BankMapping | null }
export function parseBankRows(rows: string[][], mapping: BankMapping): { rows: BankRow[]; invalid: BankInvalid[] }
export function findPossibleDuplicates(parsed: BankRow[], existing: BTransaction[], account: AccountId): Set<number>
export const MAX_BANK_ROWS = 2000;
```

- `decodeStatement`: `new TextDecoder('utf-8', { fatal: true })`; on failure `new TextDecoder('windows-1252')`
  (Portuguese banks often export it). Strip a leading BOM.
- `readBankTable`: try delimiters `';'`, `'\t'`, `','`; use the first for which a header row is found within the first
  30 rows. A header row has a date column and (an amount column, or debit/credit columns). If none, use
  `detectDelimiter` and `guess: null`.
- Header aliases, compared after `normalize()`: date: `data`, `date`, `data mov`, `data movimento`, `data operacao`,
  `data lancamento`, `completed date`, `started date`, `booking date`; description: `descricao`, `description`,
  `descritivo`, `movimento`, `payee`, `details`; amount: `montante`, `valor`, `amount`, `importancia`; debit: `debito`,
  `debit`; credit: `credito`, `credit`. Prefer the first alias in each list. Columns such as `saldo`/`balance` are never
  an amount.
- Dates: cut at the first space or `T`; accept `parseFlexibleDate` and `YYYY/MM/DD`.
- Amounts: replace `−` with `-`, drop a leading `+` and a trailing `EUR`, then `parseMoney`. With a single amount
  column: negative → `out`, positive → `in`; `flip` reverses it (card statements list purchases as positive). With
  debit/credit: the filled one decides, sign ignored. Zero, both or neither → invalid `amount`.
- Identical rows are **kept** (two equal coffees are real).
- `findPossibleDuplicates`: key = `date | amount.toFixed(2) | direction`; existing transactions count when
  `account` is the debited account (`out`: types purchase/expense/payment/transfer with `account`) or the credited one
  (`in`: income with `account`, or transfer with `toAccount`). Match as a multiset: one existing record flags one row.

`tests/bank-csv.test.ts` (invented data): semicolon file with 3 preamble lines and `Data Mov.;Descrição;Montante;Saldo`
with `-12,50` and `1.500,00`; comma file with `Started Date,Description,Amount` and `2026-11-03 14:22:10`;
debit/credit file; `flip`; windows-1252 bytes with `ç`; invalid rows reported with row numbers; two identical rows kept;
duplicates multiset (two equal rows, one existing → one flagged); no recognisable header → `guess === null`.

**Verify**: `npx vitest run tests/bank-csv.test.ts` → all pass; `npm test` → all pass.

### Step 2: Staging and actions

- `backup.ts`: `StagedKind = 'json' | 'csv' | 'bank'`, include `'bank'` in both loops. `import-plan.ts`: at the top of
  `buildImportPlan`, `if (kind === 'bank') return { ok: false, error: 'noHeader' };`.
- `bank-import-actions.ts`:
  - `stageBankAction(fd)`: rate limit `import-stage` (20 / 10 min); file required, ≤ 9 MB, name ends `.csv` or `.txt`;
    stage `decodeStatement(await file.arrayBuffer())` as `bank`; redirect `/transactions/import?token=…&account=…`.
  - `confirmBankImportAction(fd)`: rate limit `import-confirm` (10 / 10 min); read the staged text again, rebuild rows
    from the hidden mapping fields; keep rows whose number is in `fd.getAll('include')`; refuse more than
    `MAX_BANK_ROWS`. Build each `BTransaction`: `type` = `income` if `in`, else `purchase`; `account` = chosen account;
    `description` clamped with `clampText(…, MAX_TEXT.description)`; `paymentMethod: 'other'`; others null/false;
    `createdAt: `${date} 00:00:00``; `category` from step 3's helper. Then
    `const plan = planRestore(emptyData(), readBackupData(null)); plan.transactions.create = selected;`
    `applyRestore(plan, selected)` — do not pass them through `planRestore`, which would drop rows the user explicitly
    ticked. `discardStaged`, `revalidatePath('/', 'layout')`, redirect `/settings/backup?imported=<n>-0&copy=<backup>`.
    With nothing selected, return to the preview with `error=none`.

### Step 3: Categories

One shared function (in `bank-import-actions.ts`'s helper module or `bank-csv.ts` if it stays pure):
`categoryFor(row, account, ctx, useHints)` calling `suggestCategory` with `merchant: ''`,
`kind: row.direction === 'in' ? 'income' : 'spending'`; return the category only when `source === 'rule'` or
`useHints`; map the id to `categoryRef`. The preview and the confirm action must call the same function.

### Step 4: Page `/transactions/import`

- No `token`: a form (`stageBankAction`) with an account `<select>` (from `visibleAccounts()`) and a file input.
- With `token`: if `readStaged(token)` is missing or not `bank`, redirect to `/transactions/import?error=expired`.
  A `method="get"` form (keeping `token`) with selects for account, header row (first 30 rows, shown as text), date,
  description, amount, debit, credit, a "reverse the signs" checkbox and a "also fill categories from my history and
  known names" checkbox, and an "Update preview" button. Query values override the guess.
- Preview inside a second form (`confirmBankImportAction`, with hidden copies of every mapping value): a list of rows,
  each with a checkbox `include` (value = row number), date, description, signed amount, "Income"/"Spending", category.
  Rows in `findPossibleDuplicates` start **unchecked** with a "possible duplicate" label. Above the list: counts
  (selected by default, duplicates, unreadable) and a note: "Movements dated before your last balance check-in do not
  change the current balance. Transfers between your own accounts appear as spending or income: untick them and log
  them as transfers." List invalid rows below. More than `MAX_BANK_ROWS` rows: show an error asking to split the file.
- Add a link "Import a bank statement" in the import/export `<details>` of `/transactions` and in the Import card of
  `/settings/backup`.
- Locales: a new group `bank` in both files for every string above (natural pt-PT, "tu" form).

### Step 5: Database test

`tests/bank-import-db.test.ts` (temp `DATA_DIR`; mock `next/navigation`, `next/cache`, `@/lib/rate-limit` — redirect
throws `new Error('REDIRECT ' + url)`):
1. stage a two-row statement, confirm with both rows → 2 transactions, types `purchase` and `income`, a
   `nestfund-before-import-` copy exists, the staged file is gone;
2. with a balance check-in on the same date recorded beforehand, `accountBalances()` for that account is unchanged;
3. only ticked rows are created;
4. a rule's category is applied; a keyword-only match (`Lidl` with no rule) is not unless hints are on.

**Verify**: `npm run typecheck && npm test` → exit 0.

### Step 6: README and browser check

Add one row about bank statements to the table in "Backup and restore" in both READMEs. In the throwaway server at
375 px, import an invented 5-row file and re-upload it: all rows are now flagged as possible duplicates.

## Done criteria

- [ ] `npm run typecheck`, `npm test` exit 0; both new test files pass
- [ ] `git diff 4cfcea6..HEAD --stat -- src/lib/tx-csv.ts` shows no change from this plan
- [ ] Only in-scope files changed; `plans/README.md` row updated

## STOP conditions

- `TextDecoder('windows-1252')` throws in this Node version.
- `applyRestore` changes records other than the new transactions when given a plan with only `transactions.create`.
- The owner supplies a real statement whose layout this mapping cannot express (report the column names, not the data).

## Maintenance notes

- Ask the owner to try their own bank exports; likely follow-ups are saved mapping per account, a fee column (Revolut),
  skipping non-completed rows, and pairing transfers.
- Booked interest credits are never recalculated, so importing old Trade Republic movements does not change past months.
