'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { joinISOMonth, monthNames, splitISOMonth } from '@/lib/date-field';

/**
 * App-owned month field: a month-name select plus a year select in the app locale, submitting an
 * ISO 'YYYY-MM' (or '' when optional and unset) through a hidden input named `name`.
 * `className` goes on both selects, so `.input` sizing works as before.
 */
export function MonthField({
  name,
  defaultValue = '',
  required,
  className = 'input',
  'aria-label': ariaLabel,
}: {
  name: string;
  defaultValue?: string;
  required?: boolean;
  className?: string;
  'aria-label'?: string;
}) {
  const { t, locale } = useI18n();
  const initial = splitISOMonth(defaultValue);
  const [month, setMonth] = useState(initial.month);
  const [year, setYear] = useState(initial.year);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const first = useRef(true);
  const value = joinISOMonth(year, month);
  const names = useMemo(() => monthNames(locale), [locale]);
  const years = useMemo(() => {
    const now = new Date().getFullYear();
    const list = new Set<number>();
    for (let y = now - 10; y <= now + 30; y++) list.add(y);
    if (year) list.add(Number(year));
    return [...list].sort((a, b) => a - b);
  }, [year]);

  // Auto-submitting filter forms read the hidden value only after it has rendered.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const form = hiddenRef.current?.form;
    if (form?.hasAttribute('data-autosubmit') && form.checkValidity()) form.requestSubmit();
  }, [value]);

  const label = ariaLabel ?? t('common.month');
  return (
    <div role="group" aria-label={label} className="flex min-w-0 gap-2">
      <select data-field-part aria-label={label} required={required} value={month} onChange={(e) => setMonth(e.target.value)} className={`${className} min-w-0 flex-[3]`}>
        <option value="">{required ? t('common.month') : '—'}</option>
        {names.map((n, i) => (
          <option key={n} value={String(i + 1).padStart(2, '0')}>
            {n}
          </option>
        ))}
      </select>
      <select data-field-part aria-label={t('common.year')} required={required} value={year} onChange={(e) => setYear(e.target.value)} className={`${className} min-w-0 flex-[2]`}>
        <option value="">{required ? t('common.year') : '—'}</option>
        {years.map((y) => (
          <option key={y} value={String(y)}>
            {y}
          </option>
        ))}
      </select>
      <input ref={hiddenRef} type="hidden" name={name} value={value} />
    </div>
  );
}
