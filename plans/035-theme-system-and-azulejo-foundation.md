# Plan 035: Theme token system with four palettes; Azulejo becomes the default look

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the result
> before the next step. If a "STOP conditions" item occurs, stop and report. When done, update this plan's row in
> `plans/README.md` unless a reviewer says they maintain the index.
>
> **Drift check (run first)**: `git diff --stat 3ee86b5..HEAD -- src tailwind.config.ts tests package.json`
> If an in-scope file changed, compare the excerpts below with the live code; on a mismatch, STOP.

## Status
- **Priority**: P1 · **Effort**: M · **Risk**: MED (every screen's colours and fonts change)
- **Depends on**: none. Plans 036–042 build on this one.
- **Category**: direction · **Planned at**: commit `3ee86b5`, 2026-12-02

## Why this matters
The owner finds the current "private ledger" look (cream, serif, brass, spaced capitals) generic and AI-made. The
chosen replacement is **Azulejo**: tile blue, yellow, red and green flat blocks, the Bricolage Grotesque typeface,
square corners, no shadows. The owner also wants **switchable themes**, so this plan turns every theme-dependent value
into a CSS variable and defines four palettes: `azulejo` (default), `caderneta` (savings passbook), `talao` (till
receipt), `ledger` (the current look, kept). The switcher UI is plan 036; here only `azulejo` is visible.

## Current state
- `src/app/globals.css`: tokens as `--name: R G B` in `:root { }` (light) and `.dark { }` (dark): canvas, surface,
  raised, line, ink, subtle, brass, positive, caution, negative, info, bar-positive, bar-caution, bar-negative.
  Component classes include:
```css
  .section-title { @apply font-serif text-[1.05rem] font-semibold tracking-tight text-ink; }
  .eyebrow { @apply text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-subtle; }
  .chip { @apply inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-subtle transition hover:text-ink; }
  .figure { @apply font-serif tabular-nums; font-variant-numeric: lining-nums tabular-nums; }
  .total { display: inline-block; border-bottom: 3px double rgb(var(--brass)); padding-bottom: 0.08em; }
  .title-rule { @apply mt-3 h-px w-14 bg-brass/70; }
```
- `tailwind.config.ts`: `token = (name) => \`rgb(var(--${name}) / <alpha-value>)\``; `fontFamily.sans` (Inter),
  `fontFamily.serif` (Source Serif 4); `colors.brass`; `colors.brand` as fixed hex 50–700; `borderRadius.card
  '0.75rem'`, `control '0.5rem'`; `boxShadow.card`, `boxShadow.pop`.
- `src/app/layout.tsx:4-5` imports `@fontsource-variable/inter` and `@fontsource-variable/source-serif-4`.
- `font-serif` is used in: `src/app/page.tsx:96`, `src/app/error.tsx:18`, `src/app/not-found.tsx:8`,
  `src/components/ui.tsx:8`, `src/components/layout/Wordmark.tsx:8`.
- `brass` is used in: `globals.css`, `tailwind.config.ts`, `Wordmark.tsx:9` (`text-brass`),
  `Sidebar.tsx:26` (`shadow-[inset_2px_0_0_rgb(var(--brass))]`), `BottomNav.tsx:61` (`ring-brass/70`).
- `tests/contrast.test.ts` reads tokens from the first `:root {` and first `.dark {` blocks and reads brand hex from
  `tailwind.config.ts` (`700: '#rrggbb'`). `tests/palette.test.ts` checks account and default-category colours are
  ≥3:1 on `surface` in both blocks.

## Commands
| Purpose | Command | Expected |
|---|---|---|
| Typecheck | `npm run typecheck` | exit 0 |
| Tests | `npm test` | all pass |
| Build | `npm run build` | exit 0 |

Browser checks: **never run `npm run dev`** (it opens the owner's real `data/nestfund.db`). Use the
`nestfund-throwaway` entry in `.claude/launch.json` (port 7788, temp data folder).

## Scope
**In**: `package.json`, `package-lock.json`, `src/app/globals.css`, `tailwind.config.ts`, `src/app/layout.tsx`
(font imports only), the `font-serif`/`brass` files listed above (class names only), `tests/contrast.test.ts`,
`tests/palette.test.ts`.
**Out**: layout or markup changes, `src/lib/types.ts` colours, `src/lib/seed.ts`, database, icons/manifest (plan 037).

## Git workflow
Branch `advisor/035-042-azulejo`. Imperative one-line commit messages, e.g. "Add a throwaway-data dev server to the
preview configs". Do not push or merge.

## Steps

### Step 1: Fonts
`npm install @fontsource-variable/bricolage-grotesque@^5.3.0 @fontsource/courier-prime@^5 @fontsource/ibm-plex-mono@^5`
Add to `layout.tsx` imports: `@fontsource-variable/bricolage-grotesque`, `@fontsource/courier-prime/400.css`,
`@fontsource/courier-prime/700.css`, `@fontsource/ibm-plex-mono/400.css`, `@fontsource/ibm-plex-mono/600.css`.
Keep Inter and Source Serif (the ledger palette uses them). The app is self-hosted and must work offline: no CDN fonts.
**Verify**: `npm run typecheck` → exit 0.

### Step 2: Tokens in `globals.css`
`:root { }` = Azulejo light, `.dark { }` = Azulejo dark. Rename `brass` → `accent`. Add `--brand-50…700`. Then add, in
this order, for each other palette `X`: `:root[data-palette='X'] { }` (light + shape tokens) followed by
`.dark[data-palette='X'] { }`. No nested braces inside any of these blocks. Colour values (R G B):

Azulejo light: canvas 244 246 243; surface 255 255 255; raised 233 237 242; line 201 207 220; ink 16 24 43; subtle 76 88 115; accent 31 63 174; positive 18 107 79; caution 131 80 0; negative 168 40 28; info 31 63 174; bar-positive 29 138 102; bar-caution 217 165 20; bar-negative 201 67 47
Azulejo dark: canvas 10 14 30; surface 18 24 46; raised 30 38 66; line 52 62 96; ink 238 240 247; subtle 162 172 198; accent 242 194 48; positive 108 208 164; caution 242 194 48; negative 244 134 118; info 143 168 245; bar-positive 79 191 148; bar-caution 242 194 48; bar-negative 236 117 99
Azulejo brand (light block only): 50 238 241 253; 100 219 226 250; 300 170 188 245; 400 143 168 245; 500 74 107 214; 600 44 79 194; 700 31 63 174

Caderneta light: canvas 220 232 225; surface 242 248 245; raised 208 224 216; line 169 195 184; ink 20 49 92; subtle 67 88 112; accent 168 51 43; positive 18 99 74; caution 125 78 6; negative 158 42 34; info 20 49 92; bar-positive 46 125 95; bar-caution 184 134 11; bar-negative 179 55 47
Caderneta dark: canvas 11 23 27; surface 17 34 42; raised 27 50 58; line 52 80 90; ink 224 238 230; subtle 150 176 170; accent 238 140 124; positive 116 208 168; caution 230 190 106; negative 242 144 132; info 146 188 232; bar-positive 92 188 150; bar-caution 230 190 106; bar-negative 232 120 108
Caderneta brand: 50 232 238 247; 100 211 222 238; 300 166 188 220; 400 146 180 228; 500 74 111 159; 600 36 73 124; 700 20 49 92

Talão light: canvas 231 231 226; surface 255 255 255; raised 239 239 235; line 191 191 184; ink 22 22 22; subtle 85 85 79; accent 22 22 22; positive 23 101 63; caution 124 80 0; negative 165 29 29; info 29 79 140; bar-positive 44 138 88; bar-caution 192 138 16; bar-negative 201 59 59
Talão dark: canvas 14 14 14; surface 24 24 24; raised 38 38 38; line 66 66 66; ink 238 238 234; subtle 166 166 159; accent 238 238 234; positive 114 209 158; caution 227 183 90; negative 242 139 130; info 142 188 236; bar-positive 92 192 140; bar-caution 227 183 90; bar-negative 234 122 112
Talão brand: 50 242 242 240; 100 226 226 222; 300 189 189 183; 400 208 208 202; 500 106 106 100; 600 58 58 54; 700 34 34 32

Ledger light and dark: copy the current `:root` / `.dark` values unchanged (current `brass` becomes `accent`).
Ledger brand: 50 238 245 240; 100 217 233 222; 300 148 196 168; 400 111 191 148; 500 58 138 98; 600 42 112 80; 700 29 90 64

Hero and account-tile tokens (used by plan 038). In Azulejo `:root` only (`bg / on`):
hero 31 63 174 / 255 255 255; tile-ctt 178 58 40 / 255 255 255; tile-revolut 29 95 138 / 255 255 255;
tile-trading212 242 194 48 / 37 28 0; tile-traderepublic 107 63 160 / 255 255 255; tile-meal_card 233 138 60 / 42 21 0;
tile-cash 23 112 92 / 255 255 255; tile-other 76 88 115 / 255 255 255. Names: `--hero`, `--on-hero`,
`--tile-ctt`, `--on-tile-ctt`, and so on. In each other palette's light block set `--hero: var(--surface);
--on-hero: var(--ink);` and every `--tile-…: var(--raised); --on-tile-…: var(--ink);`.

Shape and type tokens, in `:root` and each palette's light block:

| token | azulejo | caderneta | talao | ledger |
|---|---|---|---|---|
| `--font-sans` | `'Bricolage Grotesque Variable', system-ui, sans-serif` | `'Courier Prime', ui-monospace, monospace` | `'IBM Plex Mono', ui-monospace, monospace` | `'Inter Variable', system-ui, sans-serif` |
| `--font-display` | same as sans | same as sans | same as sans | `'Source Serif 4 Variable', Georgia, serif` |
| `--radius-card` | `0px` | `2px` | `0px` | `0.75rem` |
| `--radius-control` | `0px` | `2px` | `0px` | `0.5rem` |
| `--radius-chip` | `0px` | `2px` | `0px` | `9999px` |
| `--shadow-card` | `0 0 #0000` | `0 0 #0000` | `0 0 #0000` | `0 1px 0 rgb(27 38 33 / 0.05), 0 2px 8px -3px rgb(27 38 33 / 0.12)` |
| `--total-rule` | `0 solid transparent` | `2px solid rgb(var(--accent))` | `2px dashed rgb(var(--ink))` | `3px double rgb(var(--accent))` |
| `--label-transform` | `none` | `none` | `none` | `uppercase` |
| `--label-spacing` | `0` | `0` | `0` | `0.08em` |

**Verify**: `grep -c "data-palette=" src/app/globals.css` → 6.

### Step 3: Wire Tailwind and component classes
- `tailwind.config.ts`: `fontFamily: { sans: ['var(--font-sans)'], display: ['var(--font-display)'] }` (remove
  `serif`); `colors.accent: token('accent')` (remove `brass`); add `hero`, `on-hero` tokens;
  `brand: { 50: token('brand-50'), … 700: token('brand-700') }`; `borderRadius: { card: 'var(--radius-card)',
  control: 'var(--radius-control)', chip: 'var(--radius-chip)' }`; `boxShadow.card: 'var(--shadow-card)'`.
- `globals.css`: `.section-title` and `.figure` use `font-display`; `.eyebrow` becomes
  `@apply text-xs font-semibold text-subtle; text-transform: var(--label-transform); letter-spacing: var(--label-spacing);`;
  `.chip` uses `rounded-chip`; `.total` uses `border-bottom: var(--total-rule)`; delete `.title-rule` and its
  `<div className="title-rule" aria-hidden />` in `ui.tsx` `PageHeader`; `html` `font-feature-settings` line: remove.
- Replace `font-serif` → `font-display` and `brass` → `accent` in the files listed in "Current state".
**Verify**: `grep -rnE "font-serif|brass|title-rule" src tailwind.config.ts` → no matches.

### Step 4: Tests cover every palette
In both test files, add a resolver and loop over `['azulejo','caderneta','talao','ledger']` × light/dark:
```ts
const selector = (p: string, mode: 'light' | 'dark') =>
  p === 'azulejo' ? (mode === 'light' ? ':root' : '.dark') : `${mode === 'light' ? ':root' : '.dark'}[data-palette='${p}']`;
// effective vars = {...azulejoLight, ...(dark ? azulejoDark : {}), ...(p !== azulejo ? pLight : {}), ...(dark ? pDark : {})}
// parse each block into a Record<name, value>; when a value is `var(--x)`, resolve it from the same effective map.
```
`block()` must search for `` `${selector} {` ``. Brand shades now come from `--brand-*` tokens, not Tailwind.
Assertions: white on brand-700 and on brand-600 ≥4.5; brand-700 on light surface ≥4.5; brand-400 on dark surface ≥4.5;
`ink, subtle, positive, caution, negative, info` on `surface` and `canvas` ≥4.5; `on-hero` on `hero` and every
`on-tile-<id>` on `tile-<id>` ≥4.5; account and default-category colours ≥3:1 on `surface`.
**Verify**: `npm test` → all pass.

### Step 5: Look at it
`npm run build` → exit 0. On the throwaway server open `/`, `/transactions/new`, `/settings` in dark and light.
Text is Bricolage Grotesque, corners are square, buttons are blue, no console errors.

## Done criteria
- [ ] `npm run typecheck`, `npm test`, `npm run build` exit 0
- [ ] `grep -rnE "font-serif|brass" src tailwind.config.ts` returns nothing
- [ ] Only in-scope files changed (`git status`)

## STOP conditions
- A contrast assertion fails with the values above (report the pair and ratio; do not invent colours).
- A font package cannot be installed.

## Maintenance notes
Any new colour must be added to all four palettes; the tests enforce it. Category colours saved in existing databases
are not migrated.
