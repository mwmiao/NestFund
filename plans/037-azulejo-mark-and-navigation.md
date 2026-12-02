# Plan 037: Azulejo logo, app icons and flat navigation

> **Executor instructions**: Follow step by step, verify each step, STOP on the listed conditions, then update the row
> in `plans/README.md`.
>
> **Drift check**: plans 035 and 036 must be in your branch (`test -f src/lib/palettes.ts`), else STOP.

## Status
- **Priority**: P2 · **Effort**: S–M · **Risk**: LOW · **Depends on**: 035, 036
- **Category**: direction · **Planned at**: commit `3ee86b5`, 2026-12-02

## Why this matters
The logo, icons and navigation still carry the ledger identity (green tile, serif N, gold half of the wordmark, inset
stripe on the active item, ringed round add button, double borders).

## Current state
- `public/icon.svg`: 64×64, `<rect rx="14" fill="#1d5a40"/>` with a serif N path and two gold lines.
- `scripts/generate-icons.mjs`: `const GREEN = '#1d5a40'`, a `mark` string with the same paths, `targets` list; run by
  `npm run icons`, writes the PNGs in `public/`.
- `public/manifest.webmanifest`: `background_color` and `theme_color` `#0c1411`.
- `public/offline.html`: inline colours `#0c1411`, `#ece8db`, `#94a298`, `#1d5a40`, light `#f4efe4`, `#1b2621`, `#5c625a`;
  `border-radius: 16px` / `12px`.
- `Wordmark.tsx`: `Nest<span className="text-accent">Fund</span>` in `font-display text-[1.2rem]`.
- `Sidebar.tsx`: aside has `border-r-[3px] border-double border-line`; active link
  `bg-raised font-medium text-ink shadow-[inset_2px_0_0_rgb(var(--accent))]`, icon `text-brand-600 dark:text-brand-400`.
- `Header.tsx` and `BottomNav.tsx` nav: `border-…-[3px] border-double border-line`. The header holds
  `<LanguageSwitcher />`, `<ThemeToggle />`, `<NotificationBell />`.
- `BottomNav.tsx` add button: `rounded-full … ring-2 ring-accent/70 ring-offset-2 ring-offset-canvas`.
- `tests/nav-label.test.ts` requires `aria-label={t('nav.main')}` in Sidebar and BottomNav: keep it.

## Commands
`npm run typecheck`, `npm test` → pass. `npm run icons` → "wrote …" four times. Browser: throwaway server only.

## Scope
**In**: `public/icon.svg`, `public/icons/*`, `public/apple-touch-icon.png`, `scripts/generate-icons.mjs`,
`public/manifest.webmanifest`, `public/offline.html`, `Wordmark.tsx`, `Sidebar.tsx`, `Header.tsx`, `BottomNav.tsx`.
**Out**: `nav.ts` destinations, routes, service worker.

## Steps
1. New mark, an original four-tile motif (quarter circles meeting in the middle). `public/icon.svg`:
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#1f3fae"/>
  <path d="M8 8h22A22 22 0 0 1 8 30Z" fill="#ffffff"/>
  <path d="M56 8v22A22 22 0 0 1 34 8Z" fill="#ffffff"/>
  <path d="M56 56H34A22 22 0 0 1 56 34Z" fill="#ffffff"/>
  <path d="M8 56V34A22 22 0 0 1 30 56Z" fill="#ffffff"/>
  <circle cx="32" cy="32" r="9" fill="#f2c230"/>
</svg>
```
   Put the same shapes in `generate-icons.mjs` (rename `GREEN` to `BLUE = '#1f3fae'`; `radius: 0` for all targets).
   Run `npm run icons`. **Verify**: open `public/icons/icon-512.png`: blue square, four white quarter circles, yellow dot.
2. Manifest colours → `#0a0e1e`. `offline.html`: background `#0a0e1e`, text `#eef0f7`, muted `#a2acc6`, button
   `#1f3fae`, light `#f4f6f3` / `#10182b` / `#4c5873`, border radii `0`.
3. `Wordmark`: plain `NestFund`, `font-display text-[1.35rem] font-bold`, no coloured span.
4. `Sidebar`: aside `border-r border-line`; active link `rounded-control bg-brand-700 font-semibold text-white`; remove
   the shadow and the active icon colour.
5. `Header` and bottom `nav`: single `border-b` / `border-t border-line`. Remove `<LanguageSwitcher />` from `Header`
   (it is in Settings › Appearance since plan 036; it stays in the sidebar).
6. Add button: replace `rounded-full` and the four `ring-*` classes with `rounded-control`.
   **Verify**: `grep -rn "border-double" src/components` → nothing; `npm test` → pass.
7. Browser at 1280px and 375px, themes Azulejo and Ledger: navigation readable, active item obvious.

## Done criteria
- [ ] typecheck, tests pass; `grep -rn "1d5a40" public scripts` returns nothing
- [ ] Only in-scope files changed

## STOP conditions
- `npm run icons` fails (missing `sharp`): report; do not hand-make PNGs.

## Maintenance notes
App icon, manifest and offline page are static, so they stay Azulejo whichever theme is chosen. Installed phone apps
may keep the old icon until reinstalled.
