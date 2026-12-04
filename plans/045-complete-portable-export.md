# Plan 045: A JSON export, imported into a fresh install, gives the same data and balances back

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before moving on. If anything in "STOP conditions" occurs, stop and report; do not improvise. When done, update
> this plan's row in `plans/README.md`, unless a reviewer dispatched you and said they maintain it.
>
> **Drift check (run first)**: `git diff --stat 4cfcea6..HEAD -- src/lib/backup.ts src/lib/backup-format.ts src/lib/import-plan.ts src/app/settings/backup/import/page.tsx src/lib/types.ts src/lib/repo.ts tests/backup.test.ts`
> Changes made by plan 044 do not touch these files. On a mismatch with the excerpts below, STOP.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: MED (backup file format; old files must keep importing)
- **Depends on**: none (run after 044 to avoid locale conflicts)
- **Category**: bug
- **Planned at**: commit `4cfcea6`, 2026-12-04

## Why this matters

The README and UI present "Export JSON" as a complete, restorable backup. It is not:

| Lost today | Effect after import |
|---|---|
| `snapshots.created_at` | Movements logged later on the same day as a balance check-in stop counting, so **balances change** |
| table `month_income` | Days worked, daily rates, "confirmed" flags and pay dates vanish; the dashboard says income is not defined |
| `category_rules.enabled` | Disabled rules come back enabled |
| table `interest_credits` | Booked interest is recalculated with whatever settings the new install has |
| settings `interest`, `hidden_accounts`, `notifications`, `backup_schedule`, `onboarding` | Preferences are lost |
| `transactions.created_at`, `last_generated`, `parent_id` | Same-day ordering changes; a recurring series whose latest occurrence was edited can be **generated twice** |

## Current state

- `src/lib/backup-format.ts` — pure format, validation and import planner (no I/O).
- `src/lib/backup.ts` — `readBackupData()` (export), `applyRestore()` (import).
- `src/lib/import-plan.ts` — builds the plan from a staged file (no change expected).
- `src/app/settings/backup/import/page.tsx` — preview page.
- `src/lib/schema.ts` — table definitions (read only).

`backup-format.ts`:

```ts
export const BACKUP_VERSION = 1;                      // line 8
export const emptyData = (): BackupData => ({ categories: [], transactions: [], snapshots: [], goals: [], budgetItems: [], monthBudgets: [], t212History: [], rules: [], profile: null });
// validation: cleanX(r: unknown): Cleaned<BX>; bad entries are dropped and reported, never repaired
if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) return { ok: false, error: 'newerVersion' };
export const SECTIONS = ['categories', 'transactions', 'snapshots', 'goals', 'budgetItems', 'monthBudgets', 't212History', 'rules'] as const;
// planRestore(file, current): "Nothing is ever deleted"; transactions/snapshots/rules/t212 days are create-or-ignore;
// categories, goals, budget lines, month budgets and the profile can be updated, with the changed field names listed.
```

`backup.ts`, `readBackupData` (excerpt):

```ts
data.snapshots = listSnapshots()
  .filter((s) => inRange(s.date, period))
  .map((s) => ({ date: s.date, account: s.account, value: s.value, invested: s.invested, notes: s.notes }));
...
data.rules = listRules().flatMap((r) => {
  const cat = ref(r.categoryId);
  return cat ? [{ text: r.text, account: r.account, category: cat }] : [];
});
data.profile = Object.fromEntries(Object.entries(getProfile()).filter(([, v]) => typeof v === 'number'));
```

`backup.ts`, `applyRestore` (excerpts):

```ts
// A recurring series resumes after the latest occurrence already present in the file, so nothing is generated twice.
let last: string | null = t.recurring ? t.date : null;
if (t.recurring) for (const o of fileTransactions) if (o.date > (last as string) && txKey({ ...o, date: t.date }) === txKey(t)) last = o.date;
insertTx.run(t.date, c(t.amount), t.type, t.description, idOf(t.category), ..., last);
...
const insertSnap = db.prepare('INSERT INTO snapshots (date, account, value, invested, notes) VALUES (?, ?, ?, ?, ?)');
...
db.prepare('INSERT INTO category_rules (sort, enabled, match_text, account, category_id) VALUES (?, 1, ?, ?, ?)').run(sort, r.text, r.account, categoryId);
```

Why `created_at` matters, `src/lib/calc.ts:246-248`:

```ts
// Same-day movements count only if they were logged after the balance was recorded.
const isAfter = (t: TxLike) =>
  !!snap && (t.date > snap.date || (t.date === snap.date && !!snap.createdAt && !!t.createdAt && t.createdAt > snap.createdAt));
```

Other facts you need:
- `accountBalances()` (`src/lib/repo.ts`) calls `materializeInterest()`, which inserts missing rows in
  `interest_credits` (`UNIQUE(account, month)`, never edited afterwards). `buildBackupFile` calls it before
  `readBackupData`.
- Settings are JSON in table `settings(key, value)`; helpers `getSetting` / `setSetting` in `src/lib/db.ts`.
- `getInterestConfig()` in `src/lib/interest-repo.ts` clamps: annualRate 0–0.2, taxRate 0–0.6, depositLagDays and
  withdrawalLagDays 0–3. `InterestConfig` is defined in `src/lib/interest.ts`.
- Notification preference keys: `PREF_KEYS` from `src/lib/notifications-calc.ts` (pure module).
- Backup schedule values: `'off' | 'daily' | 'weekly'`.
- `ONBOARDING_STEPS = ['balances','income','fixed','goals']` is declared in `src/lib/repo.ts` (server-only).
- The `settings` rows `t212` and `t212_lock` hold the broker connection and **must never be exported or imported**.

Conventions: amounts in the file are euros, the database stores cents (`c()` / `e()` helpers in `backup.ts`); category
references use `ref`, never database ids; all strings exist in both locale files (a test checks key parity).

## Commands you will need

| Purpose | Command | Expected |
|---|---|---|
| Type check | `npm run typecheck` | exit 0 |
| All tests | `npm test` | all pass |
| Focus | `npx vitest run tests/backup` | all pass |

Never run `npm run dev` (it opens the owner's real database). Tests must set `process.env.DATA_DIR` to a temp folder
before importing app modules; follow `tests/interest-db.test.ts`.

## Scope

**In scope**: `src/lib/backup-format.ts`, `src/lib/backup.ts`, `src/lib/types.ts` and `src/lib/repo.ts` (only to move
`ONBOARDING_STEPS`), `src/app/settings/backup/import/page.tsx`, both locale files, `README.md`, `README.en-US.md`
(backup section only), `tests/backup.test.ts`, `tests/backup-roundtrip.test.ts` (create).

**Out of scope**: receipts/attachments (a separate decision; do not export `attachment`), the Trading 212 connection,
`notifications_dismissed`, `src/lib/schema.ts` (no schema change), `src/lib/tx-csv.ts` and CSV exports.

## Git workflow

Branch `advisor/045-complete-export`; one commit per step is fine; plain imperative messages. Do not push.

## Steps

### Step 1: Write the failing round-trip test first

Create `tests/backup-roundtrip.test.ts`. Pin the clock with
`vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-04T12:00:00'))`.

Seed (use `repo` functions where one exists, SQL where `created_at` must be controlled):
- a custom category; a budget on a built-in category;
- a balance check-in on `revolut` dated 2026-12-02 with `created_at '2026-12-02 10:00:00'`, and a purchase on the same
  date with `created_at '2026-12-02 11:00:00'`;
- a recurring monthly transaction dated 2026-10-03 plus its generated occurrence (call `repo.materializeRecurring()`),
  then change the amount of the **latest** occurrence with SQL;
- a Trade Republic deposit dated 2026-10-10 (so `accountBalances()` books interest);
- `repo.saveMonthIncome('2026-11', {...})` with days worked and `salaryConfirmed: true`;
- a goal, a fixed budget line;
- two rules, one disabled (`saveRule`, `setRuleEnabled` from `rules-repo`);
- `saveInterestConfig` with `annualRate: 0.025`, `repo.saveHiddenAccounts(['cash'])`, `saveNotificationPrefs` with one
  `true`, `saveBackupSchedule('daily')`, `repo.updateOnboarding({ dismissed: true })`.

Then: `const before = { data: readBackupData(null), balances: repo.accountBalances() }` (call `accountBalances()`
before `readBackupData`), `const text = JSON.stringify(buildBackupFile(null))`, `repo.resetData()`, delete the settings
rows `interest`, `hidden_accounts`, `notifications`, `backup_schedule` (to imitate a new install),
`const r = buildImportPlan('json', text)`, `applyRestore(r.plan, r.fileTransactions)`, then `repo.materializeRecurring()`.

Assert: `repo.accountBalances()` equals `before.balances` for every account's `balance` and `invested`;
`readBackupData(null)` deep-equals `before.data`; importing the same `text` again plans 0 creates and 0 updates
(`planTotals`).

**Verify**: `npx vitest run tests/backup-roundtrip.test.ts` → **fails** (balances or data differ). If it passes, STOP.

### Step 2: Extend the format

In `backup-format.ts`:
- `BACKUP_VERSION = 2`. Version 1 files must still validate: every new field is optional on input.
- `BTransaction`: add **optional** `createdAt?: string | null`, `lastGenerated?: string | null`, `series?: string | null`.
- `BSnapshot`: optional `createdAt?: string | null`. `BRule`: optional `enabled?: boolean`.
- New `BMonthIncome` with the fields of `MonthIncome` in `src/lib/types.ts`.
- New `BInterestCredit { account, month, creditDate, opening, deposits, withdrawals, gross, tax, net, closing, annualRate, taxRate }`.
- New `BSettings { interest?: InterestConfig; hiddenAccounts?: string[]; notifications?: Record<string, boolean>; backupSchedule?: string; onboarding?: { done: string[]; dismissed: boolean } }`.
- `BackupData`: add `monthIncomes: BMonthIncome[]`, `interestCredits: BInterestCredit[]`, `settings: BSettings | null`;
  update `emptyData()`.

Move `ONBOARDING_STEPS` and `OnboardingStep` to `src/lib/types.ts`; keep `repo.ts` exporting both
(`export { ONBOARDING_STEPS, type OnboardingStep } from './types'` plus a local import).

Validation:
- timestamps must match `/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/`, otherwise `null`;
- `lastGenerated` must pass `isISODate`, otherwise `null`; `series` is `optText`;
- rule `enabled` is `r.enabled !== false`;
- month income: valid `month`; numbers through `money`, nullable ones stay `null`; booleans `=== true`; dates through
  `isISODate` or `null`;
- interest credit: `account` in `ACCOUNT_IDS`, `isMonth(month)`, `isISODate(creditDate)`, all amounts via `money`,
  rates finite numbers; otherwise reported invalid;
- settings: build a **new object from a whitelist** of the five keys above, with the ranges listed in "Current state";
  drop unknown keys and invalid values; if nothing remains, `null`. A non-null `settings` counts as 1 in the `empty` check.

Planner:
- add `'monthIncomes'` and `'interestCredits'` to `SECTIONS`;
- month incomes: match by `month`; create if missing; update (list changed fields) if different;
- interest credits: match by `account|month`; create or ignore, never update;
- `RestorePlan.settings: { changes: string[]; value: BSettings } | null`: keys present in the file whose
  `JSON.stringify` differs from `current.settings?.[key]`;
- `planTotals` counts a non-null `settings` as one update, like `profile`.
- `snapKey`, `txKey` and `ruleKey` stay exactly as they are (matching must not depend on timestamps or `enabled`).

**Verify**: `npm run typecheck` may fail only in `backup.ts` and the preview page; `npx vitest run tests/backup.test.ts` → pass.

### Step 3: Export the new data

In `readBackupData`:
- transactions: `createdAt: t.createdAt ?? null`; read `last_generated` and `parent_id` with one SQL query
  (`SELECT id, last_generated, parent_id FROM transactions`) because `Transaction` has no `lastGenerated`.
  `lastGenerated` only for rows with `recurring`. `series`: assign labels `s1`, `s2`, … in the order series first appear
  in the exported (oldest first) list; a recurring parent and its children share the label; others `null`;
- snapshots `createdAt`; rules `enabled`;
- `monthIncomes` from `listMonthIncomes()`, filtered with `monthInRange`;
- `interestCredits` with SQL `SELECT * FROM interest_credits ORDER BY month, account`, cents converted with `e()`,
  filtered with `inRange(creditDate, period)`;
- `settings`: include a key **only when its row exists** (`getSetting(key) != null`), reading through the existing
  getters (`getInterestConfig`, `getHiddenAccounts`, `getNotificationPrefs`, `getBackupSchedule`, `getOnboarding`);
  `null` when no key exists. If importing `notifications.ts` or `backup-schedule.ts` into `backup.ts` creates an import
  cycle (`backup-schedule.ts` imports `backup.ts`), read that row with `getSetting` and validate it in place instead.

### Step 4: Apply it

In `applyRestore`, inside the existing transaction:
- insert transactions with `created_at` = `COALESCE(?, datetime('now'))`; `last_generated` = `t.lastGenerated` when the
  transaction is recurring and the field is set, else the existing heuristic (keep it for version 1 files);
- remember `series label -> new id` for created recurring rows; after all inserts, set `parent_id` on created
  non-recurring rows whose label is in that map;
- snapshots: insert `created_at` (may be `NULL`);
- rules: insert `enabled` as `r.enabled === false ? 0 : 1`;
- month incomes: upsert into `month_income` (amounts through `c()`, `NULL` preserved);
- interest credits: `INSERT OR IGNORE`;
- settings: for each key in `plan.settings.changes`, `INSERT OR REPLACE INTO settings` under
  `interest`, `hidden_accounts`, `notifications`, `backup_schedule`, `onboarding`; count one update.

**Verify**: `npx vitest run tests/backup-roundtrip.test.ts` → passes. `npm test` → all pass.

### Step 5: Preview page and words

- `describe()` in the preview page: `monthIncomes` → `String(o.month)`; `interestCredits` → `` `${o.month} · ${money(Number(o.net))}` ``.
- Render a card for `plan.settings` like the existing `plan.profile` card, listing translated key names.
- Locales, group `backup`: `sections.monthIncomes` ("Monthly income" / "Rendimento mensal"), `sections.interestCredits`
  ("Interest credits" / "Juros creditados"), `settingsCard` ("Settings" / "Definições"), and `fields` entries for
  `normalDays`, `holidayDays`, `salaryPerDay`, `mealPerDay`, `salaryConfirmed`, `mealConfirmed`, `expectedSalary`,
  `expectedMeal`, `salaryExpectedDate`, `salaryPaidDate`, `mealExpectedDate`, `mealPaidDate`, `interest`,
  `hiddenAccounts`, `notifications`, `backupSchedule`, `onboarding`.
- Both READMEs, "Backup and restore": say the JSON holds records and preferences, and does **not** hold receipts or the
  Trading 212 key.

### Step 6: Add focused tests to `tests/backup.test.ts`

(a) a version 1 file still validates and plans; (b) a `settings` object containing `t212` and `apiKey` keys comes out
without them; (c) an invalid `createdAt` becomes `null`, the record is kept; (d) `version: 3` → `newerVersion`.
Update the existing `wrap({}, 99)` expectations only if they need it.

**Verify**: `npm run typecheck && npm test` → exit 0.

## Done criteria

- [ ] `npm run typecheck` and `npm test` exit 0
- [ ] `tests/backup-roundtrip.test.ts` exists, passes, and compares balances, data and a second import
- [ ] `git grep -n "'t212'" src/lib/backup.ts src/lib/backup-format.ts` finds nothing
- [ ] Only in-scope files changed; `plans/README.md` row updated

## STOP conditions

- The round-trip test still differs after step 4 in a field not listed in this plan: report the field.
- Making it pass seems to need a schema change or a change to `calc.ts` / `interest.ts`.
- Excerpts do not match the code.

## Maintenance notes

- Any new table or user setting must be added to `readBackupData`, `planRestore`, `applyRestore` and the round-trip test.
- Version 2 files are refused by older releases (`newerVersion`). That is deliberate: an old release would drop the new
  data silently. The owner can choose to stay on version 1 instead.
- Known remaining gaps: receipts; a built-in category that was renamed or deleted reappears after reset + import.
- Plan 049 relies on the optional `createdAt` on `BTransaction`.
