# Plan 032: Statement-style transaction list and a muted "ink pigment" colour palette

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 2352233..HEAD -- src/components/transactions/TransactionList.tsx src/components/AccountBadge.tsx src/lib/types.ts src/lib/seed.ts src/app/actions.ts src/components/goals/GoalForm.tsx src/app/transactions/categories/page.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW–MED (touches seed data and a shared badge; existing databases keep their stored colours)
- **Depends on**: plans/029-ledger-design-foundation.md (tokens, `.figure`). Independent of 030 and 031.
- **Category**: direction (product identity)
- **Planned at**: commit `2352233`, 2026-11-30

## Why this matters

Two things make the app feel like a stock template: (1) every transaction row has a round pastel bubble with two
letters ("Co", "Re"), and (2) the identity colours are a Tailwind rainbow (`#22c55e`, `#a855f7`, `#ec4899`, `#0ea5e9`, ...)
which clash with the new ledger palette. This plan makes the transaction list read like a bank statement (a thin
colour tab, serif amounts, a ruled date header) and replaces the rainbow with muted, ink-like pigments that stay
legible on both the cream paper and the dark ink-green theme.

## Current state

- `src/components/transactions/TransactionList.tsx` — each row (`<li>` → `<Link>`) starts with:

```tsx
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                        style={{ background: `${color}1f`, color }}
                        aria-hidden
                      >
                        {transfer ? '⇄' : categoryName(cat, t).slice(0, 2)}
                      </span>
```
  where `const color = cat?.color ?? '#71717a';`. The amount is
  `<span className={`shrink-0 text-sm font-semibold tabular-nums ${income ? 'text-positive' : transfer ? 'text-subtle' : ''}`}>`.
  The day header is
  `<div className="mb-1 flex items-center justify-between px-0.5 text-xs font-medium text-subtle">` containing an `<h3>`
  and the day's spending total. The category name already appears in the row's second line, so the 2-letter avatar
  carries no information (it is `aria-hidden`).
- `src/components/AccountBadge.tsx` — renders the account label with `style={{ background: `${color}1f`, color }}`,
  i.e. the account colour is used as **text colour**. With darker pigments that would fail contrast on the dark theme,
  so text must switch to `text-ink` and only the dot/tint carry the colour (see Step 2).
- `src/lib/types.ts` — `ACCOUNTS` record with `color` per account:
  `ctt '#e11d48'`, `revolut '#3b82f6'`, `trading212 '#06b6d4'`, `traderepublic '#a855f7'`, `meal_card '#f59e0b'`,
  `cash '#84cc16'`, `other '#71717a'`.
- `src/lib/seed.ts` — `DEFAULT_CATEGORIES: [key, color, kind][]` (21 entries: food, restaurants, transport, home,
  health, gym, muay_thai, subscriptions, tech, gaming, collectibles, cosplay, clothing, personal_care, travel, leisure,
  investment, savings, salary, income, other) with Tailwind hex colours.
- `src/app/actions.ts` ~lines 416–417 — default goals created by the setup wizard carry colours
  (`color: '#0ea5e9'` emergency, `color: '#a855f7'` house).
- `src/components/goals/GoalForm.tsx:71` default colour `'#10b981'`; `src/app/transactions/categories/page.tsx:36`
  default `'#6366f1'`.
- Hard-coded chart colours: `src/app/reports/page.tsx`, `src/components/reports/HistoryView.tsx`,
  `src/components/simulators/EtfSimulator.tsx`, `src/components/simulators/HouseSimulator.tsx`,
  `src/app/portfolio/page.tsx` use `'#10b981'`, `'#6366f1'`, `'#0ea5e9'`, `'#a855f7'` (and a grey `'#8b8b96'`, which stays).
- The fallback grey `'#71717a'` appears in many places as validation fallback and "no category" colour — leave it.
- `tests/contrast.test.ts` shows how to read colour tokens from `src/app/globals.css` (use the same regex helper style
  for the new test). Light `surface` = `251 248 241`, dark `surface` = `18 29 25` after plan 029.

## The palette (pre-checked: every colour is ≥ 3:1 against BOTH the light and the dark surface)

| Use | Colour |
|---|---|
| Account `ctt` | `#bc5c5c` |
| Account `revolut` | `#4482a7` |
| Account `trading212` | `#378686` |
| Account `traderepublic` | `#9467c1` |
| Account `meal_card` | `#8d783a` |
| Account `cash` | `#5e8637` |
| Account `other` | `#7d8279` |
| Category `food` | `#428a38` |
| `restaurants` | `#aa6b46` |
| `transport` | `#4482a7` |
| `home` | `#9467c1` |
| `health` | `#bc5c5c` |
| `gym` | `#378686` |
| `muay_thai` | `#bc5c80` |
| `subscriptions` | `#6077be` |
| `tech` | `#796ec4` |
| `gaming` | `#af58bb` |
| `collectibles` | `#8d783a` |
| `cosplay` | `#b955a0` |
| `clothing` | `#757f34` |
| `personal_care` | `#388a6b` |
| `travel` | `#5e8637` |
| `leisure` | `#388a4d` |
| `investment` | `#3a8a62` |
| `savings` | `#4a9b7f` |
| `salary` | `#5e8f3e` |
| `income` | `#6f9a4a` |
| `other` | `#7d8279` |
| Goal emergency / house (actions.ts) | `#4482a7` / `#9467c1` |
| GoalForm default | `#3a8a62` |
| Category form default | `#6077be` |
| Chart `#10b981` → | `#3a8a62` |
| Chart `#6366f1` → | `#6077be` |
| Chart `#0ea5e9` → | `#4482a7` |
| Chart `#a855f7` → | `#9467c1` |

## Commands you will need

| Purpose   | Command             | Expected on success |
|-----------|---------------------|---------------------|
| Typecheck | `npm run typecheck` | exit 0              |
| Tests     | `npm test`          | all pass            |
| New test  | `npx vitest run tests/palette.test.ts` | all pass |
| Preview   | launch config `nestfund-throwaway` (port 7788) | `/transactions` renders |

## Scope

**In scope**:
- `src/components/transactions/TransactionList.tsx`
- `src/components/AccountBadge.tsx`
- `src/lib/types.ts` (the `color` values of `ACCOUNTS` only)
- `src/lib/seed.ts` (the colour column of `DEFAULT_CATEGORIES` only)
- `src/app/actions.ts` (the two goal colours only)
- `src/components/goals/GoalForm.tsx`, `src/app/transactions/categories/page.tsx` (default colour only)
- The five chart files listed above (the four hex replacements only)
- `tests/palette.test.ts` (create)

**Out of scope** (do NOT touch):
- Stored data: no migration, no `UPDATE` of existing categories/goals/accounts. Existing users keep the colours they
  have; only fresh installs, "delete all data" resets and newly created items get the new palette.
- The fallback `'#71717a'` everywhere; `src/lib/backup-format.ts`, `src/lib/import-plan.ts`, `src/lib/repo.ts`.
- Layout of the list (grouping by day, links, recurring/attachment icons, `txEditHref`).

## Git workflow

- Branch: `advisor/032-statement-list-and-palette`; short imperative commits; do NOT push or open a PR.

## Steps

### Step 1: Write the palette test first

Create `tests/palette.test.ts`. It must import `ACCOUNTS` from `@/lib/types` and `DEFAULT_CATEGORIES` from `@/lib/seed`
(check how other tests import `@/…` — see `tests/accounts.test.ts` — and copy that style), read the `surface` token of
`:root` and `.dark` from `src/app/globals.css` exactly like `tests/contrast.test.ts` does, and assert for every colour
in `ACCOUNTS` and `DEFAULT_CATEGORIES`: contrast ratio against light surface ≥ 3 AND against dark surface ≥ 3
(WCAG non-text contrast). Also assert the colours are `^#[0-9a-f]{6}$`. Copy the `lum`/`ratio` helpers from
`tests/contrast.test.ts`.

**Verify**: `npx vitest run tests/palette.test.ts` → FAILS now (old rainbow colours such as `#f59e0b` on light
surface are < 3:1). Note which ones fail; this proves the test bites.

### Step 2: Apply the palette

1. `src/lib/types.ts`: set each `ACCOUNTS[...].color` from the table.
2. `src/lib/seed.ts`: set each colour in `DEFAULT_CATEGORIES` from the table (keep keys, order and kinds).
3. `src/app/actions.ts`: the two goal colours; `GoalForm.tsx` and `categories/page.tsx` defaults.
4. The five chart files: replace the four listed hex values (exact, case-insensitive) with their table counterparts;
   leave every other character alone.
5. `AccountBadge.tsx`: text no longer takes the account colour. Change the `<span>` style to
   `style={{ background: `${color}26` }}`, add `text-ink` to its class list, and give the meal-card icon
   `style={{ color }}` (the dot already uses `background: color`).

**Verify**: `npx vitest run tests/palette.test.ts` → all pass; `grep -rnE "#(10b981|6366f1|0ea5e9|a855f7|22c55e|e11d48)" src` → no matches; `npm test` → all pass.

### Step 3: Statement rows

In `TransactionList.tsx`:

- Replace the avatar `<span>` with
  `<span aria-hidden className="w-1 self-stretch rounded-full" style={{ background: transfer ? 'rgb(var(--subtle))' : color }} />`.
  The `⇄` glyph is dropped; transfers are already identified by the "Transfer" text and the → account badges in the
  second line.
- Amount span: replace `text-sm font-semibold tabular-nums` with `figure text-[0.95rem] font-semibold` (keep the
  `income`/`transfer` colour logic and the `+`/`−` signs).
- Day header: add `border-b border-line pb-1` to the `<div className="mb-1 flex ...">` and change `mb-1` to `mb-1.5`;
  the day total span gets `figure` instead of `tabular-nums`. In compact mode (dashboard) the header also gets the rule.
- Keep `-mx-2`, hover state and all links as they are.

**Verify**: `npm run typecheck` → exit 0; `npm test` → all pass; `grep -n "slice(0, 2)" src/components/transactions/TransactionList.tsx` → no match.

### Step 4: Look at it

With the `nestfund-throwaway` preview open `/transactions` and `/` (recent list) in dark and light at 375 px and
1280 px with some transactions (add 3–4 via "Registar compra", including one income and one transfer). Confirm:
colour tab at the left of each row, serif amounts aligned right, ruled day headers, account badges legible in both
themes (ink-coloured text on a faint tint), the transfer row shows a grey tab. Include one screenshot per theme.

## Test plan

- New `tests/palette.test.ts` (Step 1): 28+ colours × 2 themes ≥ 3:1. Model it on `tests/contrast.test.ts`.
- Existing tests must pass unchanged; in particular check `tests/backup.test.ts` does not depend on a seeded colour
  value (`grep -n "#" tests/backup.test.ts`). If it asserts on an old colour, update only that literal.

## Done criteria

- [ ] `npm run typecheck` exits 0; `npm test` exits 0 including `tests/palette.test.ts`
- [ ] `grep -rnE "#(10b981|6366f1|0ea5e9|a855f7|22c55e|e11d48|ec4899)" src` → no matches
- [ ] The palette test failed before Step 2 and passes after
- [ ] Only in-scope files modified; no database/migration code touched
- [ ] `plans/README.md` status row updated

## STOP conditions

- Any test other than `palette.test.ts` fails because it asserts on a seed/account colour or on the avatar markup
  (report the assertion; do not weaken tests silently).
- A listed hex value appears in a file not in scope.
- The live code does not match "Current state".

## Maintenance notes

- New accounts/categories/charts must take colours from the palette table (all pass 3:1 on both themes). Any colour
  used as **text** needs 4.5:1 and therefore a token (`text-positive`, etc.), not a palette colour.
- Existing installs keep their old category/goal colours. A one-click "Apply the ledger palette" in Settings (maps old
  seed hex → new, leaves user-chosen colours alone) is a reasonable follow-up, not planned yet.
- `AccountBadge` text is now always ink; keep colour as decoration only.
