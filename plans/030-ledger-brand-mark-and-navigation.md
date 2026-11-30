# Plan 030: New logo (coin in a nest), serif wordmark and ledger-styled navigation

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 2352233..HEAD -- public/icon.svg scripts/generate-icons.mjs src/components/layout src/app/not-found.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: plans/029-ledger-design-foundation.md (needs the `brass` colour, `font-serif`, the new brand scale)
- **Category**: direction (product identity)
- **Planned at**: commit `2352233`, 2026-11-30

## Why this matters

The logo is a stock "house" icon on a green tile, and the shell (sidebar, top bar, bottom bar) is generic: the product name
is plain bold sans text. The app's name is NestFund, so the mark becomes a **brass coin resting in a cream nest** on a deep
ledger-green tile, the wordmark is set in the serif face, and the navigation gets the ledger's signature details (double
margin rule, a brass marker on the active item). This is what a user sees on every single page and on their phone's home
screen, so it carries most of the "this app has an identity" effect.

## Current state

- `public/icon.svg` (the favicon, used by `layout.tsx` metadata, the sidebar and the header):

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#059669"/>
  <path d="M14 32 32 16l18 16" fill="none" stroke="#ecfdf5" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M20 30v16h24V30" fill="none" stroke="#ecfdf5" stroke-width="5" stroke-linejoin="round"/>
  <circle cx="32" cy="38" r="5" fill="#fbbf24"/>
</svg>
```

- `scripts/generate-icons.mjs` — `npm run icons` regenerates the committed PNGs (`public/icons/icon-192.png`,
  `icon-512.png`, `maskable-512.png`, `public/apple-touch-icon.png`) from a `GREEN = '#059669'` constant and a `mark`
  string (the same three shapes as above). It needs `sharp`.
- `src/components/layout/Sidebar.tsx` — desktop, contains:

```tsx
      <Link href="/" className="mb-6 flex items-center gap-2.5 px-3 text-[15px] font-semibold">
        <img src="/icon.svg" alt="" className="h-7 w-7" />
        NestFund
      </Link>
```
  the `<aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface/60 px-3 py-5 backdrop-blur lg:flex">`,
  and the nav link classes: active `bg-raised font-medium text-ink`, icon active `text-brand-500`.
- `src/components/layout/Header.tsx` — mobile top bar, same `<img src="/icon.svg"> NestFund` link, header class
  `sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur lg:hidden`.
- `src/components/layout/BottomNav.tsx` — tabs use `text-brand-500` when active; the add button is
  `fixed right-4 z-40 flex h-14 w-14 ... rounded-full bg-brand-700 text-white shadow-pop ...`.
- `src/app/not-found.tsx` — `<p className="text-5xl font-semibold">404</p>`.
- Tests that touch navigation and must keep passing: `tests/nav.test.ts`, `tests/nav-label.test.ts` (they read
  `nav.ts` / the component sources; do not rename `NAV_*` exports or the `nav.main` label usage).
- After plan 029, available tokens/classes: `brass` colour (`text-brass`, `bg-brass`, `rgb(var(--brass))`),
  `font-serif`, `.figure`, `.eyebrow` (small caps), brand scale (`brand-700` = `#1d5a40`).

## Commands you will need

| Purpose   | Command                         | Expected on success       |
|-----------|---------------------------------|---------------------------|
| Typecheck | `npm run typecheck`             | exit 0                    |
| Tests     | `npm test`                      | all pass                  |
| Icons     | `npm run icons`                 | prints `wrote ...` 4 times |
| Sharp?    | `node -e "import('sharp').then(()=>console.log('ok'))"` | prints `ok` |
| Preview   | launch config `nestfund-throwaway` (port 7788) | pages render |

## Scope

**In scope**:
- `public/icon.svg`
- `scripts/generate-icons.mjs`
- `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/maskable-512.png`, `public/apple-touch-icon.png` (regenerated)
- `src/components/layout/Wordmark.tsx` (create)
- `src/components/layout/Sidebar.tsx`, `src/components/layout/Header.tsx`, `src/components/layout/BottomNav.tsx`
- `src/app/not-found.tsx` (class change only)

**Out of scope** (do NOT touch):
- `src/components/layout/nav.ts`, `Icon.tsx`, `LanguageSwitcher.tsx`, `NotificationBell.tsx`, `ThemeToggle.tsx`
  (behaviour and icon paths stay the same).
- Navigation labels / i18n files; navigation structure and order.
- `public/manifest.webmanifest` colours (plan 029 already set them).

## Git workflow

- Branch: `advisor/030-ledger-brand-and-nav`; short imperative commits; do NOT push or open a PR.

## Steps

### Step 1: The new mark

Replace `public/icon.svg` with exactly:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#1d5a40"/>
  <circle cx="32" cy="24" r="9.5" fill="#d9ae4a"/>
  <circle cx="32" cy="24" r="6.2" fill="none" stroke="#8a6418" stroke-width="1.8"/>
  <path d="M13 35c3 13 12 19 19 19s16-6 19-19" fill="none" stroke="#f1ebdc" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M20 38c3 7 7 10.5 12 10.5s9-3.5 12-10.5" fill="none" stroke="#f1ebdc" stroke-opacity="0.65" stroke-width="3" stroke-linecap="round"/>
</svg>
```

(A brass coin with an engraved ring, sitting in a two-line cream nest/bowl on ledger green.)

**Verify**: `grep -c "1d5a40" public/icon.svg` → `1`.

### Step 2: Regenerate the app icons

In `scripts/generate-icons.mjs`: set `const GREEN = '#1d5a40';` and replace the `mark` template string with the four
shapes inside the new `<svg>` above (everything after the `<rect>`: two circles and two paths, same attribute values).
Update the header comment from "house mark" to "coin-in-a-nest mark". Keep `targets`, `radius`, `scale` logic as is.

Run the Sharp check from the table; if it prints `ok`, run `npm run icons`. If `sharp` is missing, STOP (do not install
it as a project dependency; report so the operator can run `npm i --no-save sharp`).

**Verify**: `npm run icons` prints four `wrote ...` lines; `git status --short public` shows the four PNGs modified.
Then open `public/icons/icon-512.png` with the Read tool: the brass coin must be fully visible inside the nest, not
clipped, centred horizontally. For `maskable-512.png` the coin and nest must sit well inside the central 80%. If the
coin is clipped or the nest touches the edge, adjust only the `scale` values in `targets` (not the artwork) and rerun.

### Step 3: Wordmark component

Create `src/components/layout/Wordmark.tsx`:

```tsx
import Link from 'next/link';

/** Logo tile plus the serif wordmark. One component so the sidebar and the mobile header never drift apart. */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <Link href="/" className={`flex min-h-11 items-center gap-2.5 ${className}`}>
      <img src="/icon.svg" alt="" className="h-8 w-8 shrink-0" />
      <span className="font-serif text-[1.2rem] font-semibold leading-none tracking-tight">
        Nest<span className="text-brass">Fund</span>
      </span>
    </Link>
  );
}
```

Use it in `Sidebar.tsx` (replace the logo `Link`; keep `mb-6 px-3` via `className="mb-5 px-3"`) and in `Header.tsx`
(replace its logo `Link`). Remove now-unused `Link`/`img` imports only if they become unused (`Link` is still used elsewhere in `Sidebar.tsx`).

**Verify**: `npm run typecheck` → exit 0.

### Step 4: Ledger styling of the shell

- `Sidebar.tsx` `<aside>`: replace `border-r border-line bg-surface/60 ... backdrop-blur` with
  `border-r-[3px] border-double border-line bg-surface` (a double margin rule, solid paper, no blur).
- Active nav link: `bg-raised font-medium text-ink shadow-[inset_2px_0_0_rgb(var(--brass))]`; the active icon class
  `text-brand-500` → `text-brand-600 dark:text-brand-400`.
- `Header.tsx` `<header>`: `border-b border-line` → `border-b-[3px] border-double border-line`.
- `BottomNav.tsx`: active tab colour `text-brand-500` → `text-brand-700 dark:text-brand-400` (both the main tabs and
  the "More" tab expression); the add button gets `ring-2 ring-brass/70 ring-offset-2 ring-offset-canvas` added to its
  class list; the bottom `<nav>` `border-t border-line` → `border-t-[3px] border-double border-line`.
- `not-found.tsx`: `text-5xl font-semibold` → `font-serif text-6xl font-semibold`.

**Verify**: `npm test` → all pass (nav tests included); `grep -n "text-brand-500" src/components/layout/*.tsx`
→ no matches.

### Step 5: Look at it

With the `nestfund-throwaway` preview open `/` at 1280 px and 375 px, in dark and light. Confirm: new logo in the
sidebar/top bar and browser tab (`/icon.svg`), "Nest" in ink + "Fund" in brass, double rule next to the sidebar and
under the mobile header and above the bottom tabs, brass marker on the active item, the add button ringed in brass,
no overlap, no horizontal scroll, the bottom tab labels not clipped at 375 px.

## Test plan

- Existing `tests/nav.test.ts` and `tests/nav-label.test.ts` must pass unchanged.
- No new automated test (pure presentation). The visual check in Step 5 is the verification; include screenshots in
  your report.

## Done criteria

- [ ] `npm run typecheck` exits 0; `npm test` exits 0
- [ ] `grep -c "#059669" public/icon.svg scripts/generate-icons.mjs` → `0` for both files
- [ ] `src/components/layout/Wordmark.tsx` exists and is imported by both `Sidebar.tsx` and `Header.tsx`
- [ ] The four PNG icons changed in `git status`; the 512 icon viewed and shows the whole coin
- [ ] Only in-scope files modified
- [ ] `plans/README.md` status row updated

## STOP conditions

- `sharp` cannot be imported (report instead of installing it).
- The coin or nest cannot be made to fit the maskable safe zone by changing `scale` alone.
- A navigation test fails because it asserts on markup this plan changes (report the assertion).
- The live code does not match "Current state".

## Maintenance notes

- The mark exists in two places: `public/icon.svg` and the `mark` string in `scripts/generate-icons.mjs`. Change both together and rerun `npm run icons`.
- The home-screen install icon only updates for users after they reinstall the PWA; the service worker is not involved.
- `docs/screenshots/*` still show the old logo; re-shoot after all of 029–032 merge.
