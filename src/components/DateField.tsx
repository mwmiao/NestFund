'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { datePlaceholder, formatISODate, parseLocaleDate } from '@/lib/date-field';

/**
 * App-owned date field: shows and parses the app locale's format (never the browser's) and
 * submits an ISO 'YYYY-MM-DD' through a hidden input named `name`. Pass `value` + `onValueChange`
 * to control it (an empty string means no date), or `defaultValue` to leave it uncontrolled.
 */
export function DateField({
  name,
  value,
  defaultValue = '',
  onValueChange,
  required,
  className = 'input',
  'aria-label': ariaLabel,
  id,
}: {
  name: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (iso: string) => void;
  required?: boolean;
  className?: string;
  'aria-label'?: string;
  id?: string;
}) {
  const { t, locale } = useI18n();
  const autoId = useId();
  const inputId = id ?? autoId;
  const [iso, setIso] = useState(value ?? defaultValue);
  const [text, setText] = useState(formatISODate(value ?? defaultValue, locale));
  const [error, setError] = useState(false);
  const textRef = useRef<HTMLInputElement>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const first = useRef(true);

  // A controlled value that changed from outside (a Today chip) replaces the text.
  useEffect(() => {
    if (value === undefined || value === iso) return;
    setIso(value);
    setText(formatISODate(value, locale));
    setError(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Keep native validity in step so a bad or missing date blocks submit with our own message.
  useEffect(() => {
    const bad = error || (required && iso === '');
    textRef.current?.setCustomValidity(bad ? t('common.dateInvalid') : '');
  }, [error, required, iso, t]);

  // Auto-submitting filter forms read the hidden value only after it has rendered.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const form = hiddenRef.current?.form;
    if (form?.hasAttribute('data-autosubmit') && form.checkValidity()) form.requestSubmit();
  }, [iso]);

  function commit(raw: string) {
    const parsed = parseLocaleDate(raw, locale);
    if (parsed === null) {
      setError(true);
      return;
    }
    setError(false);
    setText(formatISODate(parsed, locale));
    if (parsed !== iso) {
      setIso(parsed);
      onValueChange?.(parsed);
    }
  }

  return (
    <div className="min-w-0 flex-1">
      <input
        ref={textRef}
        id={inputId}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        data-field-part
        lang={locale}
        value={text}
        placeholder={datePlaceholder(locale)}
        aria-label={ariaLabel}
        aria-invalid={error || undefined}
        aria-describedby={error ? `${inputId}-err` : undefined}
        onChange={(e) => {
          setText(e.target.value);
          if (error) setError(false);
        }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(e.currentTarget.value);
        }}
        className={className}
      />
      <input ref={hiddenRef} type="hidden" name={name} value={iso} />
      {error && (
        <p id={`${inputId}-err`} role="alert" className="mt-1 text-xs text-negative">
          {t('common.dateInvalid')}
        </p>
      )}
    </div>
  );
}
