import { describe, expect, it } from 'vitest';
import { dictionaries, makeT } from '@/i18n/config';
import { validateBackup, BACKUP_FORMAT } from '@/lib/backup-format';
import { suggestCategory } from '@/lib/categorize';
import { DEFAULT_INTEREST_CONFIG as CFG, cleanRateChanges, interestOverview, monthStatement, rateOn, withRateFrom, type BalanceDelta } from '@/lib/interest';
import { cleanBankName, withSavingsBank } from '@/lib/savings-bank';
import { parseAccount } from '@/lib/tx-csv';

const deposit: BalanceDelta[] = [{ date: '2026-10-01', amount: 10000, kind: 'move' }];

describe('savings bank name', () => {
  it('tidies a usable name', () => {
    expect(cleanBankName('  Banco   Novo ')).toBe('Banco Novo');
    expect(cleanBankName('Trade Republic')).toBe('Trade Republic');
    expect(cleanBankName('Bank {tax}')).toBe('Bank tax');
  });

  it('refuses an empty or long name, and one that would be read as another account', () => {
    for (const raw of ['', '   ', 'x'.repeat(41), 'Revolut', 'trading 212', 'Meal card', 'Cartão de refeição', 'Dinheiro', 'My CTT', 'meal_card', 42]) {
      expect(cleanBankName(raw), String(raw)).toBeNull();
    }
  });

  it('names the account and fills {bank} in both languages, leaving the shared dictionary alone', () => {
    for (const locale of ['pt-PT', 'en-US'] as const) {
      const t = makeT(withSavingsBank(dictionaries[locale], 'Banco Novo'));
      expect(t('accounts.names.traderepublic')).toBe('Banco Novo');
      for (const key of ['setup.goalsAccountNote', 'reports.trValue', 'reports.noContributionsHint', 'interest.explanation']) {
        expect(t(key, { tax: '28 %' }), key).toContain('Banco Novo');
        expect(t(key, { tax: '28 %' }), key).not.toMatch(/\{|Trade Republic/);
      }
    }
    expect(dictionaries['en-US'].accounts.names.traderepublic).toBe('Trade Republic');
  });

  it('is accepted in CSV files, next to the old name and the id', () => {
    for (const raw of ['Banco Novo', 'banconovo', 'Trade Republic', 'traderepublic']) expect(parseAccount(raw, 'Banco Novo'), raw).toBe('traderepublic');
    expect(parseAccount('Banco Novo')).toBeNull();
    expect(parseAccount('Banco CTT', 'Banco Novo')).toBe('ctt');
  });

  it('suggests the savings category for a transfer that mentions it', () => {
    const categories = [{ id: 7, key: 'savings', kind: 'savings' }];
    const ctx = { rules: [], history: { merchants: {}, descriptions: {} }, categories, savingsBank: 'Banco Novo' };
    const input = { description: 'Para o Banco Novo', merchant: '', account: 'ctt' as const, kind: 'transfer' as const };
    expect(suggestCategory(input, ctx)?.categoryId).toBe(7);
    expect(suggestCategory(input, { ...ctx, savingsBank: undefined })).toBeNull();
  });
});

describe('dated interest rates', () => {
  const switched = withRateFrom(CFG, '2026-11-16', 0.025);

  it('keeps the old rate before the date and uses the new one from it', () => {
    expect(rateOn(switched, '2026-11-15')).toBe(0.03);
    expect(rateOn(switched, '2026-11-16')).toBe(0.025);
    // 15 days at 3 % + 15 days at 2,5 % on 10.000 €.
    expect(monthStatement(deposit, '2026-11', switched)).toMatchObject({ gross: 22.6, tax: 6.33, net: 16.27 });
    expect(monthStatement(deposit, '2026-11', CFG).gross).toBe(24.66);
  });

  it('shows today at today’s rate and tomorrow at tomorrow’s', () => {
    const o = interestOverview(deposit, '2026-11-15', switched);
    expect(o.dailyGrossToday).toBeCloseTo((10000 * 0.03) / 365, 8);
    expect(o.dailyGrossTomorrow).toBeCloseTo((10000 * 0.025) / 365, 8);
  });

  it('ignores a rate that is already in force, keeping scheduled changes', () => {
    const scheduled = withRateFrom(CFG, '2027-01-01', 0.035);
    expect(withRateFrom(scheduled, '2026-11-16', 0.03)).toBe(scheduled);
  });

  it('replaces the changes from the chosen date on, and drops the list when none is left', () => {
    const two = withRateFrom(switched, '2027-01-01', 0.035);
    expect(withRateFrom(two, '2026-12-01', 0.028).rateChanges).toEqual([
      { from: '2026-11-16', annualRate: 0.025 },
      { from: '2026-12-01', annualRate: 0.028 },
    ]);
    expect(withRateFrom(switched, '2026-11-16', 0.03)).toEqual(CFG);
  });

  it('reads only usable changes, oldest first', () => {
    expect(
      cleanRateChanges([{ from: '2027-01-01', annualRate: 0.02 }, { from: '2026-02-31', annualRate: 0.02 }, { from: '2026-05-01', annualRate: 9 }, null, 'x', { from: '2026-06-01', annualRate: 0.025 }]),
    ).toEqual([
      { from: '2026-06-01', annualRate: 0.025 },
      { from: '2027-01-01', annualRate: 0.02 },
    ]);
    expect(cleanRateChanges(undefined)).toEqual([]);
  });

  it('travels in a backup, and settings without it stay exactly as before', () => {
    const file = (settings: unknown) => JSON.stringify({ format: BACKUP_FORMAT, version: 2, exportedAt: '', period: null, data: { settings } });
    const read = (settings: unknown) => {
      const r = validateBackup(file(settings));
      if (!r.ok) throw new Error(r.error);
      return r.file.data.settings;
    };
    expect(read({ interest: switched, savingsBank: 'Banco Novo', personalBudget: { amount: 300 } })).toEqual({ interest: switched, savingsBank: 'Banco Novo', personalBudget: { amount: 300 } });
    expect(read({ interest: CFG })).toEqual({ interest: CFG });
    expect(read({ interest: CFG, savingsBank: 'Revolut', personalBudget: { amount: -1 } })).toEqual({ interest: CFG });
  });
});
