import 'server-only';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { getSavingsBankName } from '@/lib/repo';
import { DEFAULT_SAVINGS_BANK } from '@/lib/savings-bank';
import { DEFAULT_LOCALE, LOCALE_COOKIE, dictionaries, isLocale, makeT, type Locale } from './config';

export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** The user's name for the savings account. The shell must render even when the database cannot be read. */
function savingsBankName(): string {
  try {
    return getSavingsBankName();
  } catch (error) {
    console.error('Could not read the savings bank name; using the default.', error);
    return DEFAULT_SAVINGS_BANK;
  }
}

export async function getI18n() {
  const locale = await getLocale();
  const savingsBank = savingsBankName();
  return { locale, savingsBank, t: makeT(dictionaries[locale], { bank: savingsBank }) };
}

/**
 * `generateMetadata` for a page whose title is one or more translation keys, joined with " – ".
 * Use the same key as the page heading so the title and the heading never disagree.
 */
export const pageTitle =
  (...keys: string[]) =>
  async (): Promise<Metadata> => {
    // Titles never name the bank, so they need no database.
    const t = makeT(dictionaries[await getLocale()]);
    return { title: keys.map((k) => t(k)).join(' – ') };
  };
