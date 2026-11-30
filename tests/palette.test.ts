import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACCOUNTS } from '@/lib/types';
import { DEFAULT_CATEGORIES } from '@/lib/seed';

const css = fs.readFileSync('src/app/globals.css', 'utf8');

type RGB = [number, number, number];
const block = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  return css.slice(start, css.indexOf('}', start));
};
const token = (b: string, name: string): RGB => {
  const m = b.match(new RegExp(`--${name}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)`));
  if (!m) throw new Error(`token --${name} not found`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
};
const hex = (h: string): RGB => [0, 2, 4].map((i) => parseInt(h.slice(1 + i, 3 + i), 16)) as RGB;
const lum = (c: RGB) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: RGB, b: RGB) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

const surfaces = { light: token(block(':root'), 'surface'), dark: token(block('.dark'), 'surface') };

const palette: [string, string][] = [
  ...Object.values(ACCOUNTS).map((a) => [`account ${a.id}`, a.color] as [string, string]),
  ...DEFAULT_CATEGORIES.map(([key, color]) => [`category ${key}`, color] as [string, string]),
];

describe('identity colours (WCAG non-text contrast, 3:1)', () => {
  for (const [name, color] of palette) {
    it(`${name} (${color}) is a 6-digit hex`, () => expect(color).toMatch(/^#[0-9a-f]{6}$/));
    for (const mode of ['light', 'dark'] as const) {
      it(`${name} on ${mode} surface`, () => expect(ratio(hex(color), surfaces[mode])).toBeGreaterThanOrEqual(3));
    }
  }
});
