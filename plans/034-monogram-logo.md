# Plan 034: Replace the coin-in-a-nest logo with a serif "N" over a brass double rule

> **Executor instructions**: Follow this plan step by step; run every verification and confirm the result before moving on. If a STOP condition occurs, stop and report. Skip the instruction to update `plans/README.md` (the reviewer maintains it).
> **Drift check (run first)**: your worktree may start from an old commit. Run `git log --oneline -1`; if it is not `e314aeb` or later, run `git reset --hard main` (the worktree branch has no work of its own), then confirm `grep -c "d9ae4a" public/icon.svg` prints a number > 0.

## Status

- **Priority**: P2 · **Effort**: S · **Risk**: LOW · **Depends on**: plan 030 (merged) · **Category**: direction
- **Planned at**: commit `e314aeb`, 2026-11-30

## Why this matters

The current mark (brass circle above a U-shaped nest) reads as a smiley face. The replacement is a cream serif **N** on the deep-green tile with a **brass double rule** underneath: the same double rule used under the dashboard total, so the logo and the UI share one signature, and nothing in it looks like a face.

## Current state

- `public/icon.svg` — green tile `#1d5a40`, brass coin circles (`#d9ae4a`, ring `#8a6418`) and two cream arcs (`#f1ebdc`).
- `scripts/generate-icons.mjs` — `const GREEN = '#1d5a40';` and a `mark` template string holding the same four shapes (circle, circle, path, path); `targets` list (192, 512, maskable 512 with `scale: 0.78`, apple-touch 180); `npm run icons` regenerates `public/icons/icon-192.png`, `icon-512.png`, `maskable-512.png`, `public/apple-touch-icon.png`. Needs `sharp` (check: `node -e "import('sharp').then(()=>console.log('ok'))"` prints `ok`).
- `src/components/layout/Wordmark.tsx` uses `/icon.svg` as an `<img>`; do not change it.

## Scope

**In scope**: `public/icon.svg`, `scripts/generate-icons.mjs`, the four regenerated PNGs.
**Out of scope**: every other file, including `Wordmark.tsx`, colours/tokens, plans/.

## Git workflow

Branch `advisor/034-monogram-logo` (`git switch -c`), one short imperative commit ending with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Do not push.

## Steps

### Step 1: New `public/icon.svg`

Replace the file with exactly:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#1d5a40"/>
  <path d="M14 12H24L41 32.5V16H37V12H50V16H46V42H41L22 19V38H26V42H14V38H18V16H14Z" fill="#f1ebdc"/>
  <path d="M14 47.5h36M14 52.5h36" stroke="#d9ae4a" stroke-width="2.2" fill="none"/>
</svg>
```

(Serif N: thin stems, thick diagonal, slab serifs, spanning x 14–50, y 12–42; two brass rules at y 47.5 and 52.5.)

**Verify**: `grep -c "1d5a40" public/icon.svg` → `1`; `grep -c "circle" public/icon.svg` → `0`.

### Step 2: Update the generator

In `scripts/generate-icons.mjs` replace the `mark` string contents with the two `<path>` elements from Step 1 (same attributes; keep the `GREEN` constant and the `targets`/`svg()` wrapper). Update the header comment to say "serif N over a brass double rule".

### Step 3: Regenerate and inspect

Run `npm run icons` → four `wrote ...` lines. Open `public/icons/icon-512.png`, `public/icons/maskable-512.png` and `public/apple-touch-icon.png` with the Read tool. Confirm: a clear serif N (diagonal runs top-left to bottom-right, stems and serifs intact), two separate brass lines below it, the whole group visually centred in the tile (if the group sits too high or low, shift both shapes by the same `translate` in `icon.svg` and in `mark`, nothing else), and in the maskable icon everything sits well inside the central 80%. Also render `public/icon.svg` at 32 px (e.g. via sharp to a temp file outside the repo) and confirm the N is still legible.

**Verify**: `git status --short` shows exactly `public/icon.svg`, `scripts/generate-icons.mjs` and the four PNGs modified.

## Test plan

No automated test (artwork). Run `npm run typecheck` and `npx vitest run` anyway → exit 0, all pass.

## Done criteria

- [ ] `grep -c "d9ae4a" public/icon.svg` ≥ 1 and `grep -c "circle" public/icon.svg scripts/generate-icons.mjs` → 0 for both
- [ ] four PNGs regenerated and visually inspected as above
- [ ] typecheck and tests pass; only the six files changed

## STOP conditions

- `sharp` cannot be imported (report; do not install it into the project).
- The N cannot be made legible/centred by a uniform `translate` alone.

## Maintenance notes

The mark lives in two places (`public/icon.svg`, `mark` in `scripts/generate-icons.mjs`); change both and rerun `npm run icons`. Installed home-screen icons only update when the PWA is reinstalled.
