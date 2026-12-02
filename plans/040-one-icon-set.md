# Plan 040: Use one drawn icon set instead of emoji and text glyphs

> **Executor instructions**: Follow step by step, verify each step, STOP on the listed conditions, then update the row
> in `plans/README.md`.
>
> **Drift check**: `grep -rnE "🔒|👁|📎|↻|⬇|✕|‹|›|✓" src --include=*.tsx` must list the sites below (line numbers may have moved).

## Status
- **Priority**: P3 · **Effort**: S · **Risk**: LOW · **Depends on**: 039
- **Category**: direction · **Planned at**: commit `3ee86b5`, 2026-12-02

## Why this matters
Emoji render differently on every device and clash with the app's line icons.

## Current state
- `components/layout/Icon.tsx`: `Icon({ d, className })` draws a 24×24 stroked path, `aria-hidden`.
- Sites: `settings/page.tsx` security list (🔒 👁 ↻) and three `<span aria-hidden>›</span>` links; `TransactionList.tsx`
  (↻ and 📎 inside spans with `title` and `aria-label`); `MonthPicker.tsx` (‹ ›); `transactions/page.tsx` (✕, ‹, ›, ⬇);
  `settings/backup/page.tsx` (⬇ twice); `budget/page.tsx` (› disclosure marker with `group-open:rotate-90`);
  `T212LiveStatus.tsx` and `T212Connection.tsx` (`↻ ${t('t212.syncNow')}`); `SubmitButton.tsx`, `SetupPanel.tsx`,
  `setup/page.tsx`, `goals/page.tsx` (✓).

## Scope
**In**: `Icon.tsx` and the files above. **Out**: arrows `→` inside sentences or account-to-account text, locale files.

## Steps
1. In `Icon.tsx` export:
```ts
export const GLYPHS = {
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3',
  eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zm10 3a3 3 0 100-6 3 3 0 000 6z',
  repeat: 'M20 11a8 8 0 00-14.5-4M4 13a8 8 0 0014.5 4M5 3v4h4M19 21v-4h-4',
  clip: 'M20 11l-8.5 8.5a5 5 0 01-7-7L13 4a3.3 3.3 0 014.7 4.7L9.5 17a1.7 1.7 0 01-2.4-2.4L15 7',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  download: 'M12 4v11m-5-4l5 5 5-5M5 20h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M4 12l5 5L20 6',
} as const;
```
2. Replace each site with `<Icon d={GLYPHS.x} className="h-4 w-4" />` (`h-3.5 w-3.5` inside small text), adding
   `inline-flex items-center gap-1.5` to the parent where needed. In `TransactionList`, add `role="img"` to the spans
   that carry `aria-label`. `goals/page.tsx`: the reached state must still have text for screen readers: render the
   icon plus `<span className="sr-only">{t('common.saved')}</span>` only if no better key exists; first search the
   `goals` locale group for a "reached" string and use it.
3. **Verify**: `grep -rnE "🔒|👁|📎|↻|⬇|✕|‹|›|✓" src --include=*.tsx` → nothing (comments excepted);
   `npm run typecheck && npm test` → pass.
4. Browser (throwaway server): transactions list, month picker, settings, sync button, a saved-in-place button.

## Done criteria
- [ ] grep clean, typecheck and tests pass, only in-scope files changed

## STOP conditions
- A test asserts one of these characters.

## Maintenance notes
Add new icons to `GLYPHS`; do not paste emoji into markup.
