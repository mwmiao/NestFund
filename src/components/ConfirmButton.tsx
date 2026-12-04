'use client';

import { useFormStatus } from 'react-dom';
import { useI18n } from '@/i18n/client';

/**
 * Submit button that asks for confirmation (the generic delete question unless `message` says otherwise) before a destructive server action.
 * It skips form validation, so deleting works while a field is invalid. Set `validate` when the form's own rules (such as a required
 * confirmation checkbox) must pass before the question is asked.
 */
export function ConfirmButton({
  children,
  className = 'btn-danger',
  formAction,
  message,
  validate = false,
}: {
  children: React.ReactNode;
  className?: string;
  formAction?: (fd: FormData) => void | Promise<void>;
  message?: string;
  validate?: boolean;
}) {
  const { t } = useI18n();
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      formAction={formAction}
      formNoValidate={!validate}
      className={className}
      onClick={(e) => {
        if (validate && e.currentTarget.form && !e.currentTarget.form.reportValidity()) {
          e.preventDefault();
          return;
        }
        if (!window.confirm(message ?? t('common.confirmDelete'))) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
