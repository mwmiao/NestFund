# Plan 044: "Delete all data" never does nothing without saying why

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before moving to the next step. If anything in "STOP conditions" occurs, stop and report; do not improvise.
> When done, update this plan's row in `plans/README.md`, unless a reviewer dispatched you and said they maintain it.
>
> **Drift check (run first)**: `git diff --stat 4cfcea6..HEAD -- src/components/ConfirmButton.tsx src/app/actions.ts src/app/setup/page.tsx src/app/settings/backup/page.tsx src/i18n/locales`
> If an in-scope file changed, compare the "Current state" excerpts with the live code; on a mismatch, STOP.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `4cfcea6`, 2026-12-04

## Why this matters

The owner wants to be able to reset the app quickly. Today the reset button can do nothing, with no message:

1. The button is a `ConfirmButton`, which always sets `formNoValidate`. That skips the `required` check on the "I
   understand" checkbox. The user confirms a browser dialog, the server sees no `confirm=1`, and silently reloads.
2. The 4th reset within an hour is refused with the same silent reload.

After this plan the user always sees why nothing happened, the limit is higher, and the Backup page links to reset.

## Current state

`src/components/ConfirmButton.tsx` (whole component):

```tsx
export function ConfirmButton({ children, className = 'btn-danger', formAction, message }: { ... }) {
  const { t } = useI18n();
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      formAction={formAction}
      formNoValidate
      className={className}
      onClick={(e) => {
        if (!window.confirm(message ?? t('common.confirmDelete'))) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
```

`formNoValidate` is deliberate for delete buttons placed inside edit forms (deleting must work while a field is
invalid). **The default behaviour must not change.**

`src/app/actions.ts`, `resetDataAction`:

```ts
export async function resetDataAction(fd: FormData) {
  if (str(fd, 'confirm') !== '1' || (await tooMany('reset-data', 3, 60 * 60 * 1000))) redirect('/setup#reset');
  const safetyCopy = repo.resetData();
  // Receipts are moved next to the safety copy (not deleted), so restoring the .db plus moving the folder back is a full undo.
  moveUploadsTo(safetyCopy.replace(/\.db$/, '-uploads'));
  refresh();
  redirect('/setup?reset=1');
}
```

`src/app/setup/page.tsx`: the page reads `searchParams: Promise<{ step?: string; reset?: string }>` and ends with:

```tsx
      <section id="reset" className="mt-10 rounded-card border border-negative/30 p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-negative">{t('setup.resetTitle')}</h2>
        <p className="muted mt-1 text-sm">{t('setup.resetHint')}</p>
        <form action={resetDataAction} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="confirm" value="1" required className="h-4 w-4 accent-rose-600" />
            {t('setup.resetConfirm')}
          </label>
          <ConfirmButton className="btn border border-negative/40 text-negative hover:bg-negative/10">
            {t('setup.resetButton')}
          </ConfirmButton>
        </form>
      </section>
```

Conventions:
- Alerts use `<Alert tone="danger">` from `@/components/ui`.
- Every user-facing string exists in both `src/i18n/locales/pt-PT.json` and `en-US.json`; a test
  (`tests/utils.test.ts`, "pt-PT and en-US have the same keys") enforces it. pt-PT uses European Portuguese, "tu" form.
- Small pure helpers for URL error codes live in `src/lib/`, see `src/lib/tx-form-error.ts` and its test
  `tests/tx-form-error.test.ts`.
- Tests that need a database set `process.env.DATA_DIR` to a temp folder **before** importing app modules, see
  `tests/routes.test.ts` and `tests/interest-db.test.ts`.

## Commands you will need

| Purpose | Command | Expected |
|---|---|---|
| Type check | `npm run typecheck` | exit 0 |
| All tests | `npm test` | all pass (850 at planning time, plus new ones) |
| One file | `npx vitest run tests/reset-action.test.ts` | all pass |

**Never run `npm run dev`**: it opens the owner's real `data/nestfund.db`. For a browser check use the
`nestfund-throwaway` entry in `.claude/launch.json` (port 7788, temp `DATA_DIR`).

## Scope

**In scope**: `src/components/ConfirmButton.tsx`, `src/lib/reset-error.ts` (create), `src/app/actions.ts`
(`resetDataAction` only), `src/app/setup/page.tsx`, `src/app/settings/backup/page.tsx`, both locale files,
`tests/reset-action.test.ts` (create).

**Out of scope**: `src/lib/seed.ts` and `repo.resetData` (what a reset deletes is unchanged); other users of
`ConfirmButton`; `src/lib/security.ts` and `src/lib/rate-limit.ts`.

## Git workflow

Branch `advisor/044-reset-feedback`. Commit messages are one plain imperative sentence, like
`Pin the clock in the interest tests so they no longer depend on the date`. Do not push or open a PR.

## Steps

### Step 1: Let `ConfirmButton` validate the form when asked

Add an optional prop `validate?: boolean` (default `false`). Set `formNoValidate={!validate}`. In `onClick`, before the
confirm dialog:

```ts
if (validate && e.currentTarget.form && !e.currentTarget.form.reportValidity()) {
  e.preventDefault();
  return;
}
```

Update the doc comment to say what `validate` is for.

**Verify**: `npm run typecheck` → exit 0.

### Step 2: Create `src/lib/reset-error.ts`

```ts
export const RESET_ERRORS = ['confirm', 'rate'] as const;
export type ResetError = (typeof RESET_ERRORS)[number];
export const asResetError = (v: string | undefined): ResetError | null => RESET_ERRORS.find((e) => e === v) ?? null;
export const resetErrorUrl = (error: ResetError) => `/setup?resetError=${error}#reset`;
export const RESET_ERROR_MESSAGE: Record<ResetError, string> = { confirm: 'setup.resetNeedsConfirm', rate: 'setup.resetTooMany' };
```

**Verify**: `npm run typecheck` → exit 0.

### Step 3: Report both refusals from the action

Replace the first line of `resetDataAction` with:

```ts
if (str(fd, 'confirm') !== '1') redirect(resetErrorUrl('confirm'));
// Each reset writes a full safety copy first, so this limit only guards against a stuck loop.
if (await tooMany('reset-data', 10, 60 * 60 * 1000)) redirect(resetErrorUrl('rate'));
```

Keep the order: an unconfirmed submit must not use up an attempt. Leave the rest unchanged.

### Step 4: Show the message and use validation on the setup page

- Add `resetError?: string` to the page's `searchParams` type.
- Inside `<section id="reset">`, above the form, render when `asResetError(sp.resetError)` is non-null:
  `<div className="mt-3"><Alert tone="danger">{t(RESET_ERROR_MESSAGE[...])}</Alert></div>`.
- Give the button `validate` and `message={t('setup.resetAsk')}`.
- Add `scroll-mt-20` to the section's classes.

Add to the `setup` group of both locale files:

| key | en-US | pt-PT |
|---|---|---|
| `resetAsk` | `Delete all data now? A safety copy is saved first.` | `Apagar todos os dados agora? Antes é guardada uma cópia de segurança.` |
| `resetNeedsConfirm` | `Nothing was deleted: tick the box to confirm.` | `Nada foi apagado: assinala a caixa para confirmar.` |
| `resetTooMany` | `Nothing was deleted: too many resets in the last hour. Try again later.` | `Nada foi apagado: demasiadas reposições na última hora. Tenta mais tarde.` |

### Step 5: Link to reset from the Backup page

In `src/app/settings/backup/page.tsx`, directly above the last paragraph (`{t('backup.readmeNote')}`), add:

```tsx
<p className="mb-3 text-sm">
  <Link href="/setup#reset" className="link text-negative">{t('setup.resetTitle')}</Link>
</p>
```

`Link` is already imported there.

**Verify**: `npm run typecheck && npm test` → exit 0.

### Step 6: Test the action

Create `tests/reset-action.test.ts`:
- temp `DATA_DIR` set before any app import; close `globalThis.__nestfundDb` and remove the folder in `afterAll`;
- `vi.mock('next/navigation', ...)` so `redirect(url)` throws `new Error('REDIRECT ' + url)`;
- `vi.mock('next/cache', () => ({ revalidatePath: () => {} }))`;
- `vi.mock('@/lib/rate-limit', ...)` with a `vi.fn` for `tooMany` that you can set per test;
- import `@/app/actions` and `@/lib/db` dynamically in `beforeAll`.

Cases (insert one transaction row with SQL before each):
1. empty `FormData` → rejects with `REDIRECT /setup?resetError=confirm#reset`, row still there, `tooMany` not called;
2. `confirm=1`, `tooMany` resolves `true` → `REDIRECT /setup?resetError=rate#reset`, row still there;
3. `confirm=1`, `tooMany` resolves `false` → `REDIRECT /setup?reset=1`, `transactions` is empty.

**Verify**: `npx vitest run tests/reset-action.test.ts` → 3 pass. Then `npm test` → all pass.

### Step 7: Browser check

With the throwaway server, open `/setup#reset`. Click "Start from scratch" with the box unticked: the browser points at
the checkbox and no confirm dialog appears. Tick it: the dialog shows the new question. If you cannot run a browser,
say so in your report.

## Done criteria

- [ ] `npm run typecheck` and `npm test` exit 0; `tests/reset-action.test.ts` has 3 passing tests
- [ ] `git grep -n "redirect('/setup#reset')" src` finds nothing
- [ ] Other `ConfirmButton` uses are unchanged (`git diff --stat` lists only in-scope files)
- [ ] `plans/README.md` row updated

## STOP conditions

- The excerpts above do not match the code.
- Importing `@/app/actions` in a test needs mocks beyond the three listed and two attempts to fix it fail: report,
  keep steps 1–5, and mark the plan BLOCKED on the test.

## Maintenance notes

Plan 047 changes the success redirect of `resetDataAction` to carry the safety copy's name and must update case 3.
The raised limit (3 → 10 per hour) is a decision for the owner; revert the number if unwanted.
