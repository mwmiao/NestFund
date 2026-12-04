'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isISODate, todayISO } from '@/lib/dates';
import { parseDecimal } from '@/lib/format';
import { MAX_ANNUAL_RATE, MAX_LAG_DAYS, MAX_TAX_RATE, withRateFrom } from '@/lib/interest';
import { getInterestConfig, materializeInterest, saveInterestConfig } from '@/lib/interest-repo';
import { saveSavingsBankName } from '@/lib/repo';
import { cleanBankName } from '@/lib/savings-bank';

const num = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? parseDecimal(v) : null;
};
const lag = (fd: FormData, k: string, fallback: number) => {
  const n = Number(fd.get(k));
  return Number.isInteger(n) && n >= 0 && n <= MAX_LAG_DAYS ? n : fallback;
};

/**
 * Saves the savings bank's name and the interest settings. Credits already booked keep the rate and tax they were
 * computed with, and no transaction, balance or history is touched. A new rate applies from the chosen date.
 */
export async function saveInterestConfigAction(fd: FormData) {
  // Months already finished are booked with the settings they ran under, before those change.
  materializeInterest();
  const current = getInterestConfig();
  const rate = num(fd, 'annualRate');
  const tax = num(fd, 'taxRate');
  const from = String(fd.get('rateFrom') ?? '');
  const next = {
    ...current,
    enabled: fd.get('enabled') === '1',
    // Percentages typed by the user; out-of-range or unreadable values keep the previous setting.
    taxRate: tax != null && tax >= 0 && tax <= MAX_TAX_RATE * 100 ? tax / 100 : current.taxRate,
    depositLagDays: lag(fd, 'depositLagDays', current.depositLagDays),
    withdrawalLagDays: lag(fd, 'withdrawalLagDays', current.withdrawalLagDays),
  };
  const valid = rate != null && rate >= 0 && rate <= MAX_ANNUAL_RATE * 100;
  saveInterestConfig(valid ? withRateFrom(next, isISODate(from) ? from : todayISO(), rate / 100) : next);

  const bank = fd.get('bank');
  // An empty field goes back to the default name; a name that cannot be used keeps the current one.
  if (typeof bank === 'string' && (!bank.trim() || cleanBankName(bank))) saveSavingsBankName(bank);
  else if (bank !== null) redirect('/portfolio?bankError=1#savings');
  revalidatePath('/', 'layout');
  redirect('/portfolio?saved=1&section=savings#savings');
}
