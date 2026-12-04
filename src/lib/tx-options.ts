import 'server-only';
import type { TFunction } from '@/i18n/config';
import { getDb } from './db';
import { categoryName, sortedByName } from './labels';
import { getSavingsBankName, listCategories, visibleAccounts } from './repo';
import { historyHints, listRules } from './rules-repo';
import { recentEntries } from './tx-recent';
import { ACCOUNT_IDS, type AccountId } from './types';

/** Data the transaction form needs: translated categories, autocomplete suggestions and the most-used recent account. */
export function transactionFormOptions(t: TFunction) {
  const db = getDb();
  const categories = sortedByName(listCategories(), t).map((c) => ({ id: c.id, key: c.key, label: categoryName(c, t), color: c.color, kind: c.kind }));
  const column = (col: 'merchant' | 'subcategory') =>
    (db.prepare(`SELECT ${col} AS v FROM transactions WHERE ${col} IS NOT NULL AND ${col} != '' GROUP BY ${col} ORDER BY COUNT(*) DESC LIMIT 50`).all() as { v: string }[]).map(
      (r) => r.v,
    );
  const recent = db
    .prepare("SELECT account FROM transactions WHERE type IN ('purchase','expense','payment') AND date >= date('now', '-30 days') GROUP BY account ORDER BY COUNT(*) DESC LIMIT 1")
    .get() as { account: string } | undefined;
  const accounts = visibleAccounts();
  const wanted = recent && ACCOUNT_IDS.includes(recent.account as AccountId) ? (recent.account as AccountId) : 'ctt';
  const defaultAccount: AccountId = accounts.includes(wanted) ? wanted : (accounts[0] ?? 'ctt');
  // Income usually lands in one account; when nothing was logged yet it is the main bank account.
  const incomeRecent = db.prepare("SELECT account FROM transactions WHERE type = 'income' GROUP BY account ORDER BY COUNT(*) DESC LIMIT 1").get() as { account: string } | undefined;
  const incomeWanted = incomeRecent && ACCOUNT_IDS.includes(incomeRecent.account as AccountId) ? (incomeRecent.account as AccountId) : 'ctt';
  const defaultIncomeAccount: AccountId = accounts.includes(incomeWanted) ? incomeWanted : (accounts[0] ?? 'ctt');
  // One-tap chips: the six categories used most for spending in the last 90 days.
  const topCategoryIds = (
    db
      .prepare(
        `SELECT t.category_id AS id FROM transactions t JOIN categories c ON c.id = t.category_id
         WHERE t.type IN ('purchase','expense','payment') AND c.kind = 'expense' AND t.date >= date('now', '-90 days')
         GROUP BY t.category_id ORDER BY COUNT(*) DESC LIMIT 6`,
      )
      .all() as { id: number }[]
  ).map((r) => r.id);
  const suggest = { rules: listRules().map((r) => ({ id: r.id, enabled: r.enabled, text: r.text, account: r.account, categoryId: r.categoryId })), history: historyHints(), savingsBank: getSavingsBankName() };
  return { categories, suggest, merchants: column('merchant'), subcategories: column('subcategory'), defaultAccount, defaultIncomeAccount, topCategoryIds, recents: recentEntries(db) };
}
