import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_IDS } from '@/lib/types';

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
const lum = (c: RGB) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: RGB, b: RGB) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const WHITE: RGB = [255, 255, 255];
const readable = (fg: RGB, bg: RGB) => expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);

describe.each(PALETTES)('text contrast (WCAG AA, 4.5:1), %s', (p) => {
  for (const mode of ['light', 'dark'] as const) {
    const vars = effective(p, mode);
    for (const shade of [700, 600]) {
      it(`white text on brand-${shade} buttons and badges (${mode})`, () => readable(WHITE, token(vars, `brand-${shade}`)));
    }
    const linkShade = mode === 'light' ? 700 : 400;
    it(`links in ${mode} mode`, () => readable(token(vars, `brand-${linkShade}`), token(vars, 'surface')));
    for (const fg of ['ink', 'subtle', 'positive', 'caution', 'negative', 'info']) {
      for (const bg of ['surface', 'canvas']) {
        it(`${fg} text on ${bg} (${mode})`, () => readable(token(vars, fg), token(vars, bg)));
      }
    }
    it(`hero text (${mode})`, () => readable(token(vars, 'on-hero'), token(vars, 'hero')));
    // Non-text contrast (WCAG 1.4.11): the edge that sets a filled button or a selected cell apart.
    it(`control edge against the surface, 3:1 (${mode})`, () => expect(ratio(token(vars, 'control-edge'), token(vars, 'surface'))).toBeGreaterThanOrEqual(3));
    for (const id of ACCOUNT_IDS) {
      it(`${id} tile text (${mode})`, () => readable(token(vars, `on-tile-${id}`), token(vars, `tile-${id}`)));
      // Non-text contrast: the account's dot or chart line must stand out on any surface.
      for (const bg of ['surface', 'canvas']) {
        it(`${id} account mark on ${bg}, 3:1 (${mode})`, () => expect(ratio(token(vars, `acct-${id}`), token(vars, bg))).toBeGreaterThanOrEqual(3));
      }
    }
  }
});
