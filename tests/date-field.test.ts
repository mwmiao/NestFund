import { describe, expect, it } from 'vitest';
import { formatISODate, parseLocaleDate, isValidISODate, joinISOMonth, splitISOMonth, monthNames, datePlaceholder } from '@/lib/date-field';

describe('date-field', () => {
  it('formats per locale', () => {
    expect(formatISODate('2026-12-06', 'pt-PT')).toBe('06/12/2026');
    expect(formatISODate('2026-12-06', 'en-US')).toBe('12/06/2026');
    expect(formatISODate('', 'pt-PT')).toBe('');
    expect(formatISODate('2026-02-30', 'pt-PT')).toBe('');
  });
  it('parses per locale', () => {
    expect(parseLocaleDate('06/12/2026', 'pt-PT')).toBe('2026-12-06');
    expect(parseLocaleDate('06/12/2026', 'en-US')).toBe('2026-06-12');
    expect(parseLocaleDate('6.1.2026', 'pt-PT')).toBe('2026-01-06');
    expect(parseLocaleDate(' 6-1-2026 ', 'en-US')).toBe('2026-06-01');
  });
  it('handles empty and invalid input', () => {
    expect(parseLocaleDate('', 'pt-PT')).toBe('');
    expect(parseLocaleDate('   ', 'en-US')).toBe('');
    expect(parseLocaleDate('31/04/2026', 'pt-PT')).toBeNull();
    expect(parseLocaleDate('13/13/2026', 'en-US')).toBeNull();
    expect(parseLocaleDate('abc', 'pt-PT')).toBeNull();
    expect(parseLocaleDate('1/1/26', 'pt-PT')).toBeNull();
  });
  it('knows leap days', () => {
    expect(parseLocaleDate('29/02/2028', 'pt-PT')).toBe('2028-02-29');
    expect(parseLocaleDate('29/02/2026', 'pt-PT')).toBeNull();
    expect(parseLocaleDate('29/02/1900', 'pt-PT')).toBeNull();
    expect(parseLocaleDate('29/02/2000', 'pt-PT')).toBe('2000-02-29');
    expect(isValidISODate('2028-02-29')).toBe(true);
  });
  it('round-trips', () => {
    for (const l of ['pt-PT', 'en-US'] as const) expect(parseLocaleDate(formatISODate('2026-03-09', l), l)).toBe('2026-03-09');
  });
  it('splits and joins months', () => {
    expect(splitISOMonth('2026-12')).toEqual({ year: '2026', month: '12' });
    expect(splitISOMonth('')).toEqual({ year: '', month: '' });
    expect(joinISOMonth('2026', '07')).toBe('2026-07');
    expect(joinISOMonth('', '07')).toBe('');
    expect(joinISOMonth('2026', '')).toBe('');
  });
  it('names months in the locale', () => {
    expect(monthNames('pt-PT')[11]).toBe('Dezembro');
    expect(monthNames('en-US')[11]).toBe('December');
    expect(monthNames('pt-PT')).toHaveLength(12);
    expect(datePlaceholder('pt-PT')).toBe('dd/mm/aaaa');
  });
});
