export const PALETTES = ['azulejo', 'caderneta', 'talao', 'ledger', 'lousa'] as const;
export type Palette = (typeof PALETTES)[number];
export const PALETTE_COOKIE = 'palette';
export const asPalette = (v: string | undefined): Palette => PALETTES.find((p) => p === v) ?? 'azulejo';

/** Page background per palette and mode, for the browser's theme-color. Must equal --canvas in globals.css. */
export const CANVAS: Record<Palette, { light: string; dark: string }> = {
  azulejo: { light: '#f4f6f3', dark: '#0a0e1e' },
  caderneta: { light: '#dce8e1', dark: '#0b171b' },
  talao: { light: '#e7e7e2', dark: '#0e0e0e' },
  ledger: { light: '#f4efe4', dark: '#0c1411' },
  lousa: { light: '#f3f1ed', dark: '#111016' },
};
