'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { setPaletteAction, setThemeAction } from '@/app/actions';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { useI18n } from '@/i18n/client';
import { PALETTES, type Palette } from '@/lib/palettes';

/** Fixed hexes: each swatch shows its own theme, whichever one is in use. */
const SWATCHES: Record<Palette, string[]> = {
  azulejo: ['#1f3fae', '#f2c230', '#b23a28', '#17705c'],
  caderneta: ['#dce8e1', '#14315c', '#a8332b', '#a9c3b8'],
  talao: ['#ffffff', '#161616', '#bfbfb8', '#55554f'],
  ledger: ['#f4efe4', '#1d5a40', '#8a6418', '#1b2621'],
  lousa: ['#f3f1ed', '#18161e', '#4c2eb8', '#dee9f6'],
};
const MODES = ['light', 'dark'] as const;

const option = (active: boolean) =>
  `min-h-11 rounded-control text-sm font-medium transition ${active ? 'border-2 border-ink text-ink' : 'border border-line text-subtle hover:text-ink'}`;

export function Appearance({ palette, theme }: { palette: Palette; theme: 'dark' | 'light' }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  // With no saved theme the device's own setting applies, which only the browser knows.
  const [mode, setMode] = useState(theme);
  useEffect(() => setMode(document.documentElement.classList.contains('dark') ? 'dark' : 'light'), [theme]);

  const choosePalette = (next: Palette) =>
    start(async () => {
      document.documentElement.dataset.palette = next;
      await setPaletteAction(next);
      router.refresh();
    });
  const chooseTheme = (next: 'dark' | 'light') =>
    start(async () => {
      document.documentElement.classList.toggle('dark', next === 'dark');
      setMode(next);
      await setThemeAction(next);
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="radiogroup" aria-label={t('settings.appearance')}>
        {PALETTES.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={p === palette}
            disabled={pending}
            className={`flex flex-col items-start gap-2 p-3 ${option(p === palette)}`}
            onClick={() => choosePalette(p)}
          >
            <span className="flex" aria-hidden>
              {SWATCHES[p].map((hex) => (
                <span key={hex} className="h-4 w-4" style={{ background: hex }} />
              ))}
            </span>
            {t(`settings.palettes.${p}`)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="radiogroup" aria-label={t('common.theme')}>
          {MODES.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={m === mode} disabled={pending} className={`px-4 ${option(m === mode)}`} onClick={() => chooseTheme(m)}>
              {t(`common.${m}`)}
            </button>
          ))}
        </div>
        <LanguageSwitcher />
      </div>
    </div>
  );
}
