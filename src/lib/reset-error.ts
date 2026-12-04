/** Why "Delete all data" refused, carried back to the setup page in the URL. */
export const RESET_ERRORS = ['confirm', 'rate'] as const;
export type ResetError = (typeof RESET_ERRORS)[number];
export const asResetError = (v: string | undefined): ResetError | null => RESET_ERRORS.find((e) => e === v) ?? null;
export const resetErrorUrl = (error: ResetError) => `/setup?resetError=${error}#reset`;
export const RESET_ERROR_MESSAGE: Record<ResetError, string> = { confirm: 'setup.resetNeedsConfirm', rate: 'setup.resetTooMany' };
