// Pure helpers for the app-owned date and month fields. ISO <-> locale text.
// Dates are 'YYYY-MM-DD', months 'YYYY-MM'. pt-PT shows dd/mm/yyyy, en-US mm/dd/yyyy.

import type { Locale } from '@/i18n/config';

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isValidISODate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return y >= 1 && mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo);
}

export function isValidISOMonth(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(iso);
  return !!m && Number(m[1]) >= 1 && Number(m[2]) >= 1 && Number(m[2]) <= 12;
}

/** Placeholder shown in the text field, per locale. */
export function datePlaceholder(locale: Locale): string {
  return locale === 'en-US' ? 'mm/dd/yyyy' : 'dd/mm/aaaa';
}

/** ISO date to locale text; '' for empty or invalid input. */
export function formatISODate(iso: string, locale: Locale): string {
  if (!isValidISODate(iso)) return '';
  const [y, m, d] = iso.split('-');
  return locale === 'en-US' ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}

/** Locale text to ISO date; null when invalid, '' when empty. Accepts / . - as separators. */
export function parseLocaleDate(text: string, locale: Locale): string | null {
  const s = text.trim();
  if (s === '') return '';
  const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(s);
  if (!m) return null;
  const [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const [month, day] = locale === 'en-US' ? [a, b] : [b, a];
  const iso = `${pad(y, 4)}-${pad(month)}-${pad(day)}`;
  return isValidISODate(iso) ? iso : null;
}

/** Month names for a locale, index 0 = January. */
export function monthNames(locale: Locale): string[] {
  const f = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, i) => {
    const n = f.format(new Date(Date.UTC(2024, i, 15)));
    return n.charAt(0).toLocaleUpperCase(locale) + n.slice(1);
  });
}

export function splitISOMonth(iso: string): { year: string; month: string } {
  return isValidISOMonth(iso) ? { year: iso.slice(0, 4), month: iso.slice(5, 7) } : { year: '', month: '' };
}

/** Both parts required; otherwise ''. */
export function joinISOMonth(year: string, month: string): string {
  return /^\d{4}$/.test(year) && /^(0[1-9]|1[0-2])$/.test(month) ? `${year}-${month}` : '';
}
