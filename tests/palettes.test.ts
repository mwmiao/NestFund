import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import en from '@/i18n/locales/en-US.json';
import pt from '@/i18n/locales/pt-PT.json';
import { CANVAS, PALETTES, asPalette } from '@/lib/palettes';

const css = fs.readFileSync('src/app/globals.css', 'utf8');

const canvasOf = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const m = css.slice(start, css.indexOf('}', start)).match(/--canvas:\s*(\d+)\s+(\d+)\s+(\d+)/);
  if (!m) throw new Error(`--canvas not found in ${selector}`);
  return `#${m.slice(1, 4).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
};

describe('palettes', () => {
  it('falls back to azulejo for a missing or unknown choice', () => {
    expect(asPalette(undefined)).toBe('azulejo');
    expect(asPalette('x')).toBe('azulejo');
    for (const p of PALETTES) expect(asPalette(p)).toBe(p);
  });

  for (const p of PALETTES) {
    const suffix = p === 'azulejo' ? '' : `[data-palette='${p}']`;
    const light = `:root${suffix}`;
    const dark = `.dark${suffix}`;
    it(`${p} has a light and a dark block whose canvas matches the theme colour`, () => {
      expect(canvasOf(light)).toBe(CANVAS[p].light);
      expect(canvasOf(dark)).toBe(CANVAS[p].dark);
    });
    it(`${p} is named in both languages`, () => {
      expect(en.settings.palettes[p]).toBeTruthy();
      expect(pt.settings.palettes[p]).toBeTruthy();
    });
  }
});
