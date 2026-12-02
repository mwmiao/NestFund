import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACCOUNTS } from '@/lib/types';
import { DEFAULT_CATEGORIES } from '@/lib/seed';

const css = fs.readFileSync('src/app/globals.css', 'utf8');

type RGB = [number, number, number];
type Vars = Record<string, string>;
type Mode = 'light' | 'dark';

const PALETTES = ['azulejo', 'caderneta', 'talao', 'ledger'] as const;
const selector = (p: string, mode: Mode) =>
  p === 'azulejo' ? (mode === 'light' ? ':root' : '.dark') : `${mode === 'light' ? ':root' : '.dark'}[data-palette='${p}']`;
const block = (sel: string): Vars => {
  const start = css.indexOf(`${sel} {`);
  if (start < 0) throw new Error(`block ${sel} not found`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
};
/** The variables in force on <html>, in the order the cascade applies them. */
const effective = (p: string, mode: Mode): Vars => ({
  ...block(selector('azulejo', 'light')),
  ...(mode === 'dark' ? block(selector('azulejo', 'dark')) : {}),
  ...(p !== 'azulejo' ? block(selector(p, 'light')) : {}),
  ...(p !== 'azulejo' && mode === 'dark' ? block(selector(p, 'dark')) : {}),
});
const token = (vars: Vars, name: string): RGB => {
  const value = vars[name];
  if (value === undefined) throw new Error(`token --${name} not found`);
  const ref = value.match(/^var\(--([\w-]+)\)$/);
  if (ref) return token(vars, ref[1]);
  const m = value.match(/^(\d+)\s+(\d+)\s+(\d+)$/);
  if (!m) throw new Error(`token --${name} is not a colour: ${value}`);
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

const identity: [string, string][] = [
  ...Object.values(ACCOUNTS).map((a) => [`account ${a.id}`, a.color] as [string, string]),
  ...DEFAULT_CATEGORIES.map(([key, color]) => [`category ${key}`, color] as [string, string]),
];

describe('identity colours (WCAG non-text contrast, 3:1)', () => {
  for (const [name, color] of identity) {
    it(`${name} (${color}) is a 6-digit hex`, () => expect(color).toMatch(/^#[0-9a-f]{6}$/));
    for (const p of PALETTES) {
      for (const mode of ['light', 'dark'] as const) {
        it(`${name} on ${p} ${mode} surface`, () => expect(ratio(hex(color), token(effective(p, mode), 'surface'))).toBeGreaterThanOrEqual(3));
      }
    }
  }
});
