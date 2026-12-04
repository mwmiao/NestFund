# Plan 046: A saved JSON backup can be imported straight from the list

> **Executor instructions**: Follow step by step and run every verification. On any "STOP condition", stop and report.
> When done, update this plan's row in `plans/README.md` unless a reviewer maintains it.
>
> **Drift check (run first)**: `git diff --stat 4cfcea6..HEAD -- src/app/backup-actions.ts src/app/settings/backup/page.tsx src/lib/backup.ts src/i18n/locales`
> Plans 044 (a reset link near the end of the backup page, new `setup` strings) and 045 (`backup.ts`, `backup` strings)
> are expected differences. Any other mismatch with the excerpts is a STOP.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none (run after 045)
- **Category**: direction
- **Planned at**: commit `4cfcea6`, 2026-12-04

## Why this matters

Settings › Backup lists the saved `.json` backups, but the only thing you can do is download one. To import it you must
then upload the same file again. One button should open the normal import preview for it.

## Current state

`src/app/settings/backup/page.tsx`, inside the backup list:

```tsx
{b.name.endsWith('.json') ? (
  <a href={`/api/backup/file?name=${encodeURIComponent(b.name)}`} className="link" download>
    {t('backup.download')}
  </a>
) : (
  <span className="muted text-xs">{t('backup.volumeOnly')}</span>
)}
```

`src/app/backup-actions.ts`:

```ts
// Matches the 10 MB request-body limit of server actions (next.config.ts).
const MAX_IMPORT_BYTES = 9 * 1024 * 1024;
...
/** Step 1 of an import: only stores the upload. Nothing in the database changes until the preview is confirmed. */
export async function stageImportAction(fd: FormData) {
  const file = fd.get('file');
  const back = '/settings/backup';
  if (await tooMany('import-stage', 20, 10 * 60 * 1000)) redirect(`${back}?importError=rate`);
  ...
  const token = stageImport(kind, await file.text());
  redirect(`/settings/backup/import?token=${token}`);
}
```

`src/lib/backup.ts` already has the safe name lookup:

```ts
export function backupJsonPath(name: string): string | null {
  if (!BACKUP_NAME.test(name) || !name.endsWith('.json')) return null;
  const file = path.join(BACKUP_DIR, name);
  return fs.existsSync(file) ? file : null;
}
```

Both locale files have `backup.importErrors.file` saying files can be "up to 25 MB" / "até 25 MB"; the real limit is 9 MB.

An import is **additive**: it creates and updates, never deletes. The button must be labelled "import", not "restore".

## Commands you will need

| Purpose | Command | Expected |
|---|---|---|
| Type check | `npm run typecheck` | exit 0 |
| Tests | `npm test` | all pass |

Never run `npm run dev` (real database). Browser checks use the `nestfund-throwaway` entry of `.claude/launch.json`.

## Scope

**In scope**: `src/app/backup-actions.ts`, `src/app/settings/backup/page.tsx`, both locale files,
`tests/saved-backup-import.test.ts` (create).

**Out of scope**: `.db` copies (plan 047), `src/lib/backup.ts`, the preview page, the download route.

## Git workflow

Branch `advisor/046-import-saved-backup`; plain imperative commit messages; do not push.

## Steps

### Step 1: Add the action

In `backup-actions.ts`, import `fs from 'node:fs'` and `backupJsonPath`:

```ts
/** Opens the normal import preview for a backup already in the data volume. Writes nothing to the database. */
export async function stageSavedBackupAction(fd: FormData) {
  const back = '/settings/backup';
  if (await tooMany('import-stage', 20, 10 * 60 * 1000)) redirect(`${back}?importError=rate`);
  const file = backupJsonPath(String(fd.get('name') ?? ''));
  if (!file) redirect(`${back}?importError=file`);
  const token = stageImport('json', fs.readFileSync(file, 'utf8'));
  redirect(`/settings/backup/import?token=${token}`);
}
```

The 9 MB limit does not apply: nothing travels through the request body.

### Step 2: Add the button

Beside the download link (only for `.json`), wrap both in `<span className="flex items-center gap-3">` and add:

```tsx
<form action={stageSavedBackupAction}>
  <input type="hidden" name="name" value={b.name} />
  <SubmitButton className="link">{t('backup.importSaved')}</SubmitButton>
</form>
```

Locales: `backup.importSaved` = "Preview import" / "Pré-visualizar importação". In `backup.importErrors.file` replace
25 MB with 9 MB in both languages.

**Verify**: `npm run typecheck && npm test` → exit 0.

### Step 3: Test

Create `tests/saved-backup-import.test.ts`: temp `DATA_DIR` before imports; mock `next/navigation` (`redirect` throws
`new Error('REDIRECT ' + url)`), `next/cache`, and `@/lib/rate-limit` (`tooMany` resolves `false`). Cases:
1. after `createBackupNow()`, calling the action with the returned `json` name redirects to
   `/settings/backup/import?token=<uuid>` and `readStaged(token)` returns kind `json` with the file's content;
2. names `../nestfund.db`, a `.db` backup name, and a non-existent name all redirect to `?importError=file`.

**Verify**: `npx vitest run tests/saved-backup-import.test.ts` → all pass.

## Done criteria

- [ ] `npm run typecheck` and `npm test` exit 0, new tests pass
- [ ] `git grep -n "25 MB" src/i18n` finds nothing
- [ ] Only in-scope files changed; `plans/README.md` row updated

## STOP conditions

- `backupJsonPath` or `stageImport` differ from the description above.
- The change seems to require loosening the `BACKUP_NAME` pattern.

## Maintenance notes

Plan 047 adds a different button for `.db` copies in the same list.
