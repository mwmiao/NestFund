# Plan 036: Let the user switch theme (Azulejo, Caderneta, Talão, Ledger) in Settings

> **Executor instructions**: Follow step by step, verify each step, STOP on the listed conditions, then update the row
> in `plans/README.md`.
>
> **Drift check**: plan 035 must be merged into your branch. `grep -c "data-palette=" src/app/globals.css` → 6, else STOP.

## Status
- **Priority**: P1 · **Effort**: S–M · **Risk**: LOW · **Depends on**: 035
- **Category**: direction · **Planned at**: commit `3ee86b5`, 2026-12-02

## Why this matters
The owner asked for additional themes that can be switched. Plan 035 defined four palettes in CSS; nothing selects
them yet. A theme (palette) is independent of light/dark: every palette has both.

## Current state
- `src/app/actions.ts:82-91`:
```ts
export async function setThemeAction(theme: string) {
  (await cookies()).set('theme', theme === 'light' ? 'light' : 'dark', { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' });
  refresh();
}
```
- `src/app/layout.tsx`: reads `const theme = (await cookies()).get('theme')?.value === 'light' ? 'light' : 'dark';`
  and renders `<html lang={locale} className={theme === 'dark' ? 'dark' : ''}>`. It exports a static
  `viewport: Viewport` with `themeColor` media entries.
- `src/components/layout/ThemeToggle.tsx`: client button; flips the `dark` class at once, calls the action, then
  `router.refresh()`. **Match this pattern.** `LanguageSwitcher.tsx` is a segmented button group with `aria-pressed`.
- `src/app/settings/page.tsx`: sections are `<h2 className="section-title mb-3">` followed by `<Card className="mb-6">`.
- Strings live in `src/i18n/locales/pt-PT.json` and `en-US.json` (groups such as `settings`, `common`).

## Commands
`npm run typecheck` → exit 0; `npm test` → all pass. Browser: only the `nestfund-throwaway` server, never `npm run dev`.

## Scope
**In**: `src/lib/palettes.ts` (new), `src/app/actions.ts`, `src/app/layout.tsx`, `src/app/settings/page.tsx`,
`src/components/settings/Appearance.tsx` (new), both locale files, `tests/palettes.test.ts` (new).
**Out**: palette colour values; database; backup format (the choice is a per-device cookie, like light/dark).

## Steps
1. `src/lib/palettes.ts`:
```ts
export const PALETTES = ['azulejo', 'caderneta', 'talao', 'ledger'] as const;
export type Palette = (typeof PALETTES)[number];
export const PALETTE_COOKIE = 'palette';
export const asPalette = (v: string | undefined): Palette => PALETTES.find((p) => p === v) ?? 'azulejo';
/** Page background per palette and mode, for the browser's theme-color. Must equal --canvas in globals.css. */
export const CANVAS: Record<Palette, { light: string; dark: string }> = {
  azulejo: { light: '#f4f6f3', dark: '#0a0e1e' },
  caderneta: { light: '#dce8e1', dark: '#0b171b' },
  talao: { light: '#e7e7e2', dark: '#0e0e0e' },
  ledger: { light: '#f4efe4', dark: '#0c1411' },
};
```
2. `actions.ts`, next to `setThemeAction`: `setPaletteAction(palette: string)` setting `PALETTE_COOKIE` to
   `asPalette(palette)` with the same options, then `refresh()`.
3. `layout.tsx`: read both cookies; render `<html … data-palette={palette}>`. Replace `export const viewport` with
   `export async function generateViewport(): Promise<Viewport>` returning the same `width`, `initialScale`,
   `viewportFit`, and `themeColor: CANVAS[palette][theme]`.
4. `Appearance.tsx` (client, props `palette`, `theme`): a `role="radiogroup"` grid (2 columns, 4 from `sm`) of four
   buttons (`role="radio"`, `aria-checked`, min height 44px). Each shows a swatch strip of four 16px squares using the
   fixed hexes azulejo `#1f3fae #f2c230 #b23a28 #17705c`, caderneta `#dce8e1 #14315c #a8332b #a9c3b8`, talao
   `#ffffff #161616 #bfbfb8 #55554f`, ledger `#f4efe4 #1d5a40 #8a6418 #1b2621`, plus the translated name. The selected
   one gets `border-2 border-ink`. On click: set `document.documentElement.dataset.palette` immediately, call the
   action inside `useTransition`, then `router.refresh()`. Below: a two-button light/dark group (same approach, using
   `setThemeAction` and toggling the `dark` class) and `<LanguageSwitcher />`.
5. Settings page: add an "appearance" section **first**, above Connections, with `id="appearance"`.
6. Locale keys under `settings`: `appearance` (pt "Aspeto", en "Appearance"), `appearanceHint` (pt "Guardado neste
   dispositivo.", en "Saved on this device."), `palettes.azulejo` "Azulejo", `palettes.caderneta` "Caderneta",
   `palettes.talao` (pt "Talão", en "Receipt"), `palettes.ledger` (pt "Livro-razão", en "Ledger").
   **Verify**: `npm run typecheck` → exit 0.
7. `tests/palettes.test.ts` (vitest, model on `tests/nav-label.test.ts`): `asPalette` falls back to azulejo for
   `undefined` and `'x'`; for every non-default palette `globals.css` contains both `:root[data-palette='p'] {` and
   `.dark[data-palette='p'] {`; each `CANVAS` hex equals that block's `--canvas`; both locales name every palette.
   **Verify**: `npm test` → all pass.
8. Browser: in `/settings` pick each theme; colours and font change at once and survive a reload, in light and dark,
   at 1280px and 375px.

## Done criteria
- [ ] typecheck and tests pass, including `tests/palettes.test.ts`
- [ ] Reload keeps the chosen theme; only in-scope files changed

## STOP conditions
- A palette renders with another palette's font or colours after reload (CSS specificity problem): report it.

## Maintenance notes
Offline pages saved by the service worker keep the theme they were saved with until revisited. Themes change colour,
type and corners only; layout is shared.
