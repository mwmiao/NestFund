# Plan 029: Give NestFund a "private ledger" visual foundation (palette, type, rules)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 2352233..HEAD -- src/app/globals.css tailwind.config.ts src/app/layout.tsx src/components/ui.tsx public/manifest.webmanifest public/offline.html package.json`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW (colours and fonts only; no logic changes)
- **Depends on**: none (plans 030, 031 and 032 build on this one)
- **Category**: direction (product identity)
- **Planned at**: commit `2352233`, 2026-11-30

## Why this matters

The app currently looks like any generic dashboard template: neutral grey/black surfaces, a stock emerald
button, Inter everywhere, large rounded pastel cards. Nothing says "personal money". The chosen direction is a
**private ledger**: warm paper and ink colours (cream, deep ledger green, brass), a serif face for page titles,
section titles and money figures (like the printed figures of a bank statement), small-caps labels, and double rules
like an accountant's total line. This plan lays the foundation (design tokens and base styles). Plans 030–032
apply it to the logo/navigation, the dashboard and the transaction list.

Product direction (from the user, 2026-11-30): "make it more personal-finance themed, with an identity". Scope was
chosen as "tokens + key surfaces" — reports, charts, simulators, portfolio and the setup wizard only inherit the new
tokens; they are not redesigned.

## Current state

- `src/app/globals.css` — design tokens as space-separated RGB CSS variables in `:root { ... }` (light) and
  `.dark { ... }` (dark), plus `@layer components` classes (`.card`, `.btn-primary`, `.eyebrow`, `.section-title`, ...).
  Excerpts:

```css
  :root {
    --canvas: 246 246 247;
    --surface: 255 255 255;
    --raised: 241 241 243;
    --line: 228 228 231;
    --ink: 24 24 27;
    --subtle: 101 101 110;
    --positive: 4 120 87;
    --caution: 180 83 9;
    --negative: 190 18 60;
    --info: 3 105 161;
    --bar-positive: 16 185 129;
    --bar-caution: 245 158 11;
    --bar-negative: 244 114 133;
    color-scheme: light;
  }
```

```css
  .section-title { @apply text-[0.95rem] font-semibold text-ink; }
  .eyebrow { @apply text-xs font-medium text-subtle; }
```

- `tailwind.config.ts` — maps tokens to Tailwind names with `rgb(var(--name) / <alpha-value>)`; has a fixed `brand`
  scale (50, 100, 300, 400, 500, 600, 700 as `'#rrggbb'` strings), `borderRadius.card = '1.25rem'`,
  `borderRadius.control = '0.75rem'`, `boxShadow.card`, `boxShadow.pop`, `fontFamily.sans` (Inter Variable).
- `src/app/layout.tsx` — `import '@fontsource-variable/inter';` and `viewport.themeColor` with `#0b0b0d` (dark) and
  `#f6f6f7` (light). The theme is the `theme` cookie, default **dark**; do not change that.
- `src/components/ui.tsx` — `PageHeader` renders `<h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">`.
- `public/manifest.webmanifest` — `"background_color": "#0b0b0d"`, `"theme_color": "#0b0b0d"`.
- `public/offline.html` — inline `<style>` with the old colours (`#0b0b0d`, `#f0f0f2`, `#9d9da8`, `#059669`, light:
  `#f6f6f7`, `#18181b`, `#65656e`).
- **`tests/contrast.test.ts` is the safety net for this plan.** It parses `src/app/globals.css` and
  `tailwind.config.ts` with regexes. Constraints you MUST keep:
  - tokens stay in the form `--name: R G B` (three integers) inside the first `:root {` and the first `.dark {` blocks,
    and those two blocks must not contain a nested `}`;
  - brand shades stay written as `700: '#rrggbb'` and `400: '#rrggbb'` in `tailwind.config.ts`;
  - it checks AA (4.5:1): white on brand-700; brand-700 on surface (light); brand-400 on surface (dark); and
    `subtle`, `positive`, `caution`, `negative`, `info` on both `surface` and `canvas` in both modes.
  The values below were pre-checked against exactly these rules (all ≥ 5.0:1).
- Conventions: Tailwind 3 with `@apply`; fonts are self-hosted via `@fontsource-variable/*` imported in `layout.tsx`
  (the app runs in Docker on a private server, so never load fonts from a CDN).

## Commands you will need

| Purpose   | Command                               | Expected on success        |
|-----------|---------------------------------------|----------------------------|
| Install   | `npm install`                         | exit 0                     |
| Typecheck | `npm run typecheck`                   | exit 0, no errors          |
| Tests     | `npm test`                            | all pass (≈ 390+ tests)    |
| Contrast  | `npx vitest run tests/contrast.test.ts` | all pass                 |
| Dev (preview) | launch config `nestfund-throwaway` in `.claude/launch.json` (port 7788, throwaway data dir) | page renders |

## Scope

**In scope** (the only files you should modify):
- `package.json`, `package-lock.json` (one new font dependency)
- `src/app/globals.css`
- `tailwind.config.ts`
- `src/app/layout.tsx` (font import and `themeColor` only)
- `src/components/ui.tsx` (`PageHeader` h1 class only)
- `public/manifest.webmanifest` (two colour values)
- `public/offline.html` (colours only)
- Any other file containing a literal `<h1` — add `font-serif` to its class list ONLY (class change, nothing else),
  except `src/app/page.tsx` (plan 031 owns that file).

**Out of scope** (do NOT touch):
- `public/icon.svg`, `public/icons/*`, `scripts/generate-icons.mjs` — plan 030.
- `src/components/layout/*` — plan 030.
- `src/app/page.tsx`, `src/components/dashboard/*` — plan 031.
- `src/lib/types.ts`, `src/lib/seed.ts`, `TransactionList.tsx`, `AccountBadge.tsx` — plan 032.
- `.claude/launch.json` (the user has uncommitted edits there — leave it alone).
- The default theme (dark cookie default) and any i18n file.

## Git workflow

- Branch: `advisor/029-ledger-foundation` (earlier plans used `advisor/NNN-<slug>`).
- Commit message style, from `git log`: short imperative sentence, e.g. `Check every money field the way the transaction amount is checked`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Add the serif font

Run `npm view @fontsource-variable/source-serif-4 version`. If it prints a version, run
`npm install @fontsource-variable/source-serif-4`. (If the package does not exist: STOP.)

In `src/app/layout.tsx`, directly under `import '@fontsource-variable/inter';` add
`import '@fontsource-variable/source-serif-4';`.

**Verify**: `grep -n "source-serif-4" package.json src/app/layout.tsx` → one line in each file.

### Step 2: Replace the colour tokens in `globals.css`

Replace the whole `:root { ... }` and `.dark { ... }` token blocks (keep `color-scheme` lines) with exactly:

```css
  :root {
    --canvas: 244 239 228; /* ledger paper */
    --surface: 251 248 241; /* cards: lighter page of the same paper */
    --raised: 238 232 218;
    --line: 214 206 188; /* ruled-line tan */
    --ink: 27 38 33; /* green-black ink */
    --subtle: 92 98 90;
    --brass: 138 100 24; /* accents: rules, markers, the coin in the logo */
    --positive: 27 110 72;
    --caution: 146 88 8;
    --negative: 160 32 40; /* red ink */
    --info: 30 92 138; /* blue ink */
    --bar-positive: 58 138 98;
    --bar-caution: 201 150 48;
    --bar-negative: 196 84 80;
    color-scheme: light;
  }
  .dark {
    --canvas: 12 20 17; /* deep ink-green, not neutral black */
    --surface: 18 29 25;
    --raised: 27 41 35;
    --line: 42 60 52;
    --ink: 236 232 219; /* cream */
    --subtle: 148 162 152;
    --brass: 214 172 78;
    --positive: 110 205 160;
    --caution: 226 180 84;
    --negative: 240 126 116;
    --info: 124 178 222;
    --bar-positive: 111 191 148;
    --bar-caution: 226 180 84;
    --bar-negative: 232 120 110;
    color-scheme: dark;
  }
```

Do NOT put a `}` inside a comment or value of these blocks.

**Verify**: `npx vitest run tests/contrast.test.ts` → all pass.

### Step 3: Tailwind config — brand scale, brass, serif, shape

In `tailwind.config.ts`:

1. `fontFamily`: add
   `serif: ['"Source Serif 4 Variable"', '"Source Serif 4"', 'Georgia', 'Cambria', 'serif'],`
2. `colors`: add `brass: token('brass'),` next to `info`.
3. Replace the `brand` scale values with (keep the key names and the `'#rrggbb'` string form):
   `50: '#eef5f0', 100: '#d9e9de', 300: '#94c4a8', 400: '#6fbf94', 500: '#3a8a62', 600: '#2a7050', 700: '#1d5a40'`
4. `borderRadius`: `card: '0.75rem'`, `control: '0.5rem'` (a bound ledger is less bubbly than the old 20px cards).
5. `boxShadow.card`: `'0 1px 0 rgb(27 38 33 / 0.05), 0 2px 8px -3px rgb(27 38 33 / 0.12)'`; `pop`:
   `'0 12px 32px -12px rgb(27 38 33 / 0.35)'`.

**Verify**: `npm run typecheck` → exit 0; `npx vitest run tests/contrast.test.ts` → all pass.

### Step 4: Base styles and ledger utilities in `globals.css`

In `@layer components` change:

```css
  .section-title { @apply font-serif text-[1.05rem] font-semibold tracking-tight text-ink; }
  .eyebrow { @apply text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-subtle; }
```

(The old comment says "sentence case, calm"; the user asked for more identity, so small caps replace it — update the
comment above `.section-title` to say "serif, ledger style".) Then add these new classes at the end of the
`@layer components` block:

```css
  /* Figures printed like a statement: serif, lining and tabular numerals. */
  .figure {
    @apply font-serif tabular-nums;
    font-variant-numeric: lining-nums tabular-nums;
  }
  /* The accountant's total: a double rule in brass under the figure. */
  .total {
    text-decoration-line: underline;
    text-decoration-style: double;
    text-decoration-color: rgb(var(--brass));
    text-decoration-thickness: 1px;
    text-underline-offset: 0.28em;
    text-decoration-skip-ink: none;
  }
  /* A short brass rule under a page title. */
  .title-rule {
    @apply mt-3 h-px w-14 bg-brass/70;
  }
```

Also in `@layer base`, make the page feel like paper in light mode only — add to the `body` rule nothing else;
do not add background images (keeps text legible).

**Verify**: `npm run typecheck` → exit 0; `npm run build` → completes without CSS errors.

### Step 5: Serif titles and brand colours elsewhere

1. `src/components/ui.tsx` `PageHeader`: change the h1 class to
   `font-serif text-2xl font-semibold tracking-tight sm:text-[1.9rem]` and add, as the last child inside the
   `min-w-0` div (after the subtitle block): `<div className="title-rule" aria-hidden />`.
2. `grep -rln "<h1" src` — for each file except `src/app/page.tsx` and `src/components/ui.tsx`, add `font-serif` to
   the h1's `className` (do not change anything else in the file).
3. `src/app/layout.tsx` `themeColor`: dark `#0c1411`, light `#f4efe4`.
4. `public/manifest.webmanifest`: `background_color` and `theme_color` → `#0c1411`.
5. `public/offline.html`: dark colours: `background #0c1411`, `color #ece8db`, `p` colour `#94a298`, button
   background `#1d5a40`; light media block: `background #f4efe4`, `color #1b2621`, `p` colour `#5c625a`;
   `<meta name="theme-color" content="#0c1411">`.

**Verify**: `grep -rn "0b0b0d\|f6f6f7" src public` → no matches. `npm test` → all pass.

### Step 6: Look at it

Start the `nestfund-throwaway` preview (it uses a throwaway data directory), open `/` in dark and light (toggle
with the theme button), at 1280 px and 375 px wide. Confirm: cream paper + deep green in light, ink-green in dark,
page title in a serif face with a short brass rule under it, small-caps labels, no horizontal scroll, buttons still
legible. Take one screenshot of each mode and mention them in your report.

## Test plan

- No new test file: `tests/contrast.test.ts` already encodes the accessibility rules for these tokens and must pass
  unchanged. Do not edit it.
- Optional guard (add to the end of `tests/contrast.test.ts` ONLY if it still parses): ink on surface and ink on
  canvas ≥ 7:1 in both modes. Skip if the test file would need structural changes.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0 (contrast tests included)
- [ ] `npm run build` exits 0
- [ ] `grep -rn "0b0b0d" src public` returns no matches
- [ ] `grep -n "serif" tailwind.config.ts` and `grep -n "\.figure\|\.total\|\.title-rule" src/app/globals.css` each match
- [ ] Only in-scope files are modified (`git status`)
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `@fontsource-variable/source-serif-4` is not available from the npm registry.
- `tests/contrast.test.ts` fails and the only fix would be changing a value other than the ones listed here
  (report which pair failed and its ratio).
- You find an `<h1>` or other markup that needs more than a class change.
- The live code does not match the "Current state" excerpts.

## Maintenance notes

- New colours must go through the tokens (`bg-surface`, `text-brass`, ...), never raw hex in components. Brass as
  **text** is allowed (≥ 4.68:1 on canvas in light, ≥ 8:1 in dark) but brass as the only carrier of meaning is not.
- `.figure` is for money amounts only; ordinary numbers (dates, counts) stay in Inter.
- The cookie default is still dark. The paper look is the light theme; consider offering "follow the system" later
  (already listed in `plans/README.md` as a daily-use direction).
- README screenshots in `docs/screenshots/` are now out of date; re-shoot them after plans 029–032 are all merged.
