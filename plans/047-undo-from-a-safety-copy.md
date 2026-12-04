# Plan 047: A reset or an import can be undone inside the app

> **Executor instructions**: Follow step by step and run every verification. This plan replaces live data: do not skip
> tests or reorder steps. On any "STOP condition", stop and report. When done, update this plan's row in
> `plans/README.md` unless a reviewer maintains it.
>
> **Drift check (run first)**: `git diff --stat 4cfcea6..HEAD -- src/lib/backup.ts src/lib/schema.ts src/lib/db.ts src/lib/uploads.ts src/app/backup-actions.ts src/app/actions.ts src/app/setup/page.tsx src/app/settings/backup/page.tsx tests/reset-action.test.ts`
> Expected differences come from plans 044 (reset errors, `ConfirmButton validate`), 045 (export fields) and 046
> (`stageSavedBackupAction`, list buttons). Any other mismatch is a STOP.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: HIGH (writes over the live database)
- **Depends on**: plans/044, plans/046
- **Category**: direction
- **Planned at**: commit `4cfcea6`, 2026-12-04

## Why this matters

Reset, import and rule application each save a full `.db` copy first, but the screen only says "full copy, stays in the
data volume". Undoing means stopping the container and running Docker commands from the README. A reset saves no JSON,
so there is nothing in the app that can bring the data back. This plan adds "Restore" for `.db` copies, with a preview,
a safety copy of the current state, and a one-click "Undo" right after a reset or an import.

## Current state

- `src/lib/db.ts`: exports `DATA_DIR`, `UPLOADS_DIR`, `BACKUP_DIR`, `getDb()`; the live connection is kept in
  `globalThis.__nestfundDb`, with `journal_mode = WAL` and `foreign_keys = ON`.
- `src/lib/schema.ts`: exports `SCHEMA`, `MIGRATIONS`, `migrate(db, { backupDir? })`. `getDb()` runs
  `db.exec(SCHEMA)` then `migrate`. Current `user_version` is `MIGRATIONS.length + 1`.
  Tables: `settings, categories, budget_items, month_budgets, transactions, goals, snapshots, category_rules,
  interest_credits, month_income, t212_history`. `transactions.parent_id` references `transactions(id)`.
- `src/lib/backup.ts`: `const BACKUP_NAME = /^nestfund-[A-Za-z0-9._-]+\.(db|json)$/;` `const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');`
  `listBackups(limit = 12)`, `pruneBackups()` groups files by name without the timestamp (so a new kind is pruned on its own).
- `src/lib/uploads.ts`: `snapshotUploadsTo(dest, uploadsDir = UPLOADS_DIR)` hard-links (or copies) every file of
  `uploadsDir` into `dest`, skipping names that already exist. Receipts are only created or unlinked, never rewritten.
- Safety copies: `nestfund-before-reset-<stamp>.db` (receipts moved to `…-<stamp>-uploads/`),
  `nestfund-before-import-…db`, `nestfund-before-rule-…db`, `nestfund-v<N>-before-migration-…db`, and
  `nestfund-backup-…` / `nestfund-auto-…` (both with `-uploads/` folders).
- `src/app/actions.ts` `resetDataAction` ends `redirect('/setup?reset=1')` after
  `const safetyCopy = repo.resetData();` (a full path). `path` is already imported there.
- `src/app/backup-actions.ts` `confirmImportAction` ends:
  ```ts
  const { created, updated } = applyRestore(result.plan, result.fileTransactions);
  ...
  redirect(`/settings/backup?imported=${created}-${updated}`);
  ```
  `applyRestore` also returns `backup` (the file name of the safety copy).
- Query results are cached by `dataVersion()` (`src/lib/cache.ts`), which includes SQLite `total_changes()`, so writes
  through the live connection invalidate the cache by themselves.

**Chosen design (do not replace it with file copying)**: never close or overwrite the live database file. Instead,
copy the chosen backup to a temp file, upgrade that temp copy to the current schema, `ATTACH` it to the live
connection, and replace the rows of every table inside **one transaction**. A failure rolls everything back.

Conventions: pages need `export const generateMetadata = pageTitle('<key>')` (a test enforces it); all strings in both
locale files; server actions rate-limit with `tooMany(name, max, windowMs)` from `@/lib/rate-limit`.

## Commands you will need

| Purpose | Command | Expected |
|---|---|---|
| Type check | `npm run typecheck` | exit 0 |
| Tests | `npm test` | all pass |
| Focus | `npx vitest run tests/db-restore.test.ts` | all pass |

Never run `npm run dev` (real database). Browser checks use the `nestfund-throwaway` entry of `.claude/launch.json`.

## Scope

**In scope**: `src/lib/db-restore.ts` (create), `src/lib/backup.ts` (add one exported helper),
`src/app/backup-actions.ts`, `src/app/actions.ts` (redirect of `resetDataAction` only),
`src/app/settings/backup/page.tsx`, `src/app/settings/backup/restore/page.tsx` (create), `src/app/setup/page.tsx`,
both locale files, both READMEs (restore section), `tests/db-restore.test.ts` (create), `tests/reset-action.test.ts`.

**Out of scope**: uploading or downloading `.db` files (they hold the encrypted Trading 212 key; keep them in the
volume), `src/lib/schema.ts`, `src/lib/db.ts`, Trading 212 code, the JSON import.

## Git workflow

Branch `advisor/047-restore-safety-copy`; commit per step; plain imperative messages; do not push.

## Steps

### Step 1: Name lookup

In `backup.ts` add next to `backupJsonPath`:

```ts
/** Path of a database copy in the data volume, or null. Same name check as the downloads. */
export function backupDbPath(name: string): string | null {
  if (!BACKUP_NAME.test(name) || !name.endsWith('.db')) return null;
  const file = path.join(BACKUP_DIR, name);
  return fs.existsSync(file) ? file : null;
}
```

### Step 2: `src/lib/db-restore.ts` (`import 'server-only'`)

```ts
export const RESTORE_TABLES = ['settings', 'categories', 'budget_items', 'month_budgets', 'transactions', 'goals',
  'snapshots', 'category_rules', 'interest_credits', 'month_income', 't212_history'] as const;
export type RestoreError = 'missing' | 'unreadable' | 'newer';
```

- `prepareCopy(name)`: `backupDbPath` (else `missing`); copy to `DATA_DIR/imports/restore-<uuid>.db` (create the
  folder); open with `better-sqlite3`; **before changing anything** require `pragma quick_check` = `ok` and tables
  `settings`, `categories`, `transactions` in `sqlite_master` (else `unreadable`); if
  `user_version > MIGRATIONS.length + 1` → `newer`; then `exec(SCHEMA)` and `migrate(copy)` (no `backupDir`); close.
  Any thrown error → `unreadable`. A helper `discard(tmp)` removes the temp file and its `-wal` / `-shm`.
- `inspectCopy(name)`: prepares, counts rows of `transactions, snapshots, categories, goals, budget_items` in the copy
  and in the live database, reports whether the copy has a `settings` row `t212`, and the number of files in the
  `-uploads` folder next to the original; always discards the temp file.
- `restoreCopy(name)`: 
  1. `prepareCopy`;
  2. safety copy of the current state: `VACUUM INTO BACKUP_DIR/nestfund-before-restore-<stamp>.db`, then
     `snapshotUploadsTo(<same path with .db replaced by -uploads>)`;
  3. if the chosen backup has a `-uploads` folder, `snapshotUploadsTo(UPLOADS_DIR, thatFolder)` (adds missing receipts,
     never deletes one);
  4. `ATTACH DATABASE ? AS src` (outside a transaction), then in one `db.transaction`:
     `db.pragma('defer_foreign_keys = ON')`; `DELETE FROM main.<t>` for all tables in reverse order of
     `RESTORE_TABLES`; for each table in order, take the column names present in **both** `main` and `src`
     (`SELECT name FROM pragma_table_info(?, ?)`) and `INSERT INTO main.<t> (cols) SELECT cols FROM src.<t>`; for
     `settings` add `WHERE key != 't212_lock'`;
  5. `finally`: `DETACH DATABASE src` if attached, discard the temp file.
  An error thrown while attaching or inside the transaction (including a foreign-key failure at commit) is caught and
  returned as `unreadable`; the live rows stay as they were.
  Returns `{ ok: true, safety: <file name> } | { ok: false, error: RestoreError }`. Table and column names come only
  from the constant list and SQLite itself, never from user input.

**Verify**: `npm run typecheck` → exit 0.

### Step 3: Tests, before any UI

`tests/db-restore.test.ts` (temp `DATA_DIR` before imports; pattern `tests/interest-db.test.ts`):
1. seed a custom category, a transaction in it, a recurring parent with a child (`parent_id`), a snapshot, a goal, a
   rule, a setting, and a file in `UPLOADS_DIR`; `const s = repo.resetData(); moveUploadsTo(s.replace(/\.db$/, '-uploads'))`;
   `restoreCopy(path.basename(s))` → every table's `SELECT * ORDER BY 1` equals the pre-reset rows (ignoring
   `t212_lock`), and the receipt is back;
2. the `safety` copy of that restore exists, and restoring it returns to the empty state;
3. `RESTORE_TABLES` equals the set of table names created by `SCHEMA` on a `:memory:` database;
4. a text file named `nestfund-bad.db` in `BACKUP_DIR` → `unreadable`, live rows untouched;
5. a copy with `user_version` set to `MIGRATIONS.length + 5` → `newer`, untouched;
6. a copy made in the old shape (drop table `interest_credits`, `user_version = 2`) restores successfully;
7. a copy whose data breaks a foreign key (insert with `foreign_keys = OFF` a transaction with `category_id = 999`)
   → returns `unreadable` (catch the commit error) and live rows are untouched;
8. names `../x.db` and `nestfund-none.db` → `missing`.
9. after a restore, `fs.readdirSync(DATA_DIR/imports)` holds no `restore-*` file.

**Verify**: `npx vitest run tests/db-restore.test.ts` → all pass.

### Step 4: Preview page and action

- `src/app/settings/backup/restore/page.tsx`, `searchParams: { name?: string }`: call `inspectCopy`; on error
  `redirect('/settings/backup?restoreError=<code>')`. Show the file name, a two-column table "in this copy / now" for
  the five counts, receipts count, a line about the Trading 212 connection, a warning that **everything entered after
  the copy will be replaced**, and a form with hidden `name`, a `required` checkbox `confirm`, and
  `<ConfirmButton validate message={t('backup.restoreAsk')} …>`; plus a Cancel link to `/settings/backup`.
  Follow the layout of `src/app/settings/backup/import/page.tsx`.
- `restoreDbAction` in `backup-actions.ts`: require `confirm=1` (else back to the preview); `tooMany('restore-db', 6,
  10 * 60 * 1000)` → `restoreError=rate`; call `restoreCopy`; on success `revalidatePath('/', 'layout')` and
  `redirect('/settings/backup?restored=1&copy=<safety>')`.
- Backup page: for `.db` rows add a `Link` "Restore…" to `/settings/backup/restore?name=…` next to the existing text.
  Show a success alert for `restored` and a danger alert for `restoreError`.

### Step 5: One-click undo

- `resetDataAction`: `redirect(`/setup?reset=1&copy=${encodeURIComponent(path.basename(safetyCopy))}`)`.
- `confirmImportAction`: append `&copy=${encodeURIComponent(backup)}` to its redirect.
- On `/setup` (after reset), `/settings/backup` (after import or restore): when `copy` matches
  `/^nestfund-[A-Za-z0-9._-]+\.db$/`, add inside the success alert a link `t('backup.undo')` to the restore preview of
  that copy.
- Update case 3 of `tests/reset-action.test.ts` to match `/setup?reset=1&copy=nestfund-before-reset-`.

Locales, group `backup` (write natural pt-PT, "tu" form): `restore` ("Restore…"), `restoreTitle` ("Restore a database
copy"), `restoreWarn` ("Everything entered after this copy will be replaced. The current state is saved first."),
`restoreConfirm` ("I understand the current data will be replaced"), `restoreAsk` ("Replace the current data with this
copy?"), `restoreButton` ("Restore this copy"), `restored` ("Copy restored. The previous state was saved first."),
`undo` ("Undo"), `inCopy` ("In this copy"), `now` already exists as a button label so use `current` ("Current"),
`restoreReceipts` ("{n} receipts saved with this copy"), `restoreT212` ("Includes a Trading 212 connection"),
`restoreErrors.missing|unreadable|newer|rate`.

### Step 6: README

In both READMEs, "Restore a full database copy": lead with the in-app way; keep the Docker commands as the fallback for
when the app does not start.

**Verify**: `npm run typecheck && npm test` → exit 0.

### Step 7: Browser check (throwaway server)

Add a transaction → Settings › reset → click "Undo" → confirm → the transaction is back. Check at 375 px that the list
row does not overflow. If you cannot use a browser, say so in your report.

## Done criteria

- [ ] `npm run typecheck`, `npm test` exit 0; `tests/db-restore.test.ts` covers the 9 cases
- [ ] `git grep -n "copyFileSync" src/lib/db-restore.ts` shows copies only **to** the temp file, never onto `nestfund.db`
- [ ] Only in-scope files changed; `plans/README.md` row updated

## STOP conditions

- `ATTACH`, `defer_foreign_keys` or `pragma_table_info(?, ?)` do not behave as described with the installed
  `better-sqlite3`. Do not fall back to overwriting the live file.
- Test 1 or 7 cannot be made to pass after two attempts.
- You find another place that holds user data outside these tables, the `settings` table and `uploads/`.

## Maintenance notes

- A new table must be added to `RESTORE_TABLES` (test 3 fails otherwise).
- A Trading 212 sync running during a restore could write its result over the restored connection state; acceptable for
  a single user, revisit if syncs become frequent.
- Restoring a copy taken on another installation brings an encrypted key that only that install's `secret.key` /
  `NESTFUND_SECRET` can read; the app then asks for the key again.
- Reviewer: check the safety copy is written before the first `DELETE`.
