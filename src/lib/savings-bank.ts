// The interest-bearing savings account can move to another bank. Its internal id stays `traderepublic`, so existing
// rows and old backups keep working; only the name shown is the user's. Pure, so it is covered by tests.
import { dictionaries, type Dictionary } from '@/i18n/config';
import { ACCOUNTS, ACCOUNT_IDS } from './types';

export const DEFAULT_SAVINGS_BANK = ACCOUNTS.traderepublic.name;
export const MAX_BANK_NAME = 40;

const compact = (v: string) => v.toLowerCase().replace(/\s+/g, '');

/** Every way another account is written: its id and its names. A bank name must not be one of them. */
const otherAccounts = () =>
  new Set(
    ACCOUNT_IDS.filter((id) => id !== 'traderepublic').flatMap((id) => [id, ACCOUNTS[id].name, ...Object.values(dictionaries).map((d) => d.accounts.names[id])].map(compact)),
  );

/** A usable bank name, or null (empty, too long, or one that would be read as another account in a CSV file). */
export function cleanBankName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // Braces would be read as a {placeholder} by the translations.
  const name = raw.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
  if (!name || name.length > MAX_BANK_NAME) return null;
  const key = compact(name);
  return key.includes('ctt') || otherAccounts().has(key) ? null : name;
}

/** The dictionary with the savings account's name filled in, both as the account name and wherever a text says {bank}. */
export function withSavingsBank(dict: Dictionary, bank: string): Dictionary {
  const fill = (node: unknown): unknown => {
    if (typeof node === 'string') return node.split('{bank}').join(bank);
    if (!node || typeof node !== 'object') return node;
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, fill(v)]));
  };
  const out = fill(dict) as Dictionary;
  out.accounts.names.traderepublic = bank;
  return out;
}
