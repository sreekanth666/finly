/**
 * Category spend for the Insights tab, as one grouped query rather than a fold
 * over rows loaded into JavaScript.
 */

import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { asMinor, type Minor } from '@/domain/money';
import type { PeriodKey } from '@/domain/period';

import { db, type DbLike } from '../client';
import { categories, expenses, settlements } from '../schema';

/** Effective spend, settlements deducted — the same expression spentByPeriod uses. */
const EFFECTIVE = sql<number>`sum(max(0, ${expenses.amountMinor} - coalesce(settled.settled_total, 0)))`;

const settledTotals = (database: DbLike) =>
  database
    .select({
      expenseId: settlements.expenseId,
      total: sql<number>`sum(${settlements.amountMinor})`.as('settled_total'),
    })
    .from(settlements)
    .where(isNull(settlements.deletedAt))
    .groupBy(settlements.expenseId)
    .as('settled');

export type ScopedCategorySpend = {
  period: PeriodKey;
  countsToBudget: boolean;
  id: string;
  label: string;
  icon: string;
  colorToken: string;
  amountMinor: Minor;
};

/**
 * Every category's spend in each of the given months, both sides of the budget
 * flag, unfolded, largest first.
 */
export function categorySpendByScope(
  periods: readonly PeriodKey[],
  database: DbLike = db,
): ScopedCategorySpend[] {
  const settled = settledTotals(database);

  return database
    .select({
      period: expenses.budgetPeriod,
      countsToBudget: expenses.countsToBudget,
      id: expenses.categoryId,
      name: categories.name,
      icon: categories.icon,
      colorToken: categories.colorToken,
      amount: EFFECTIVE,
    })
    .from(expenses)
    .leftJoin(settled, eq(settled.expenseId, expenses.id))
    .leftJoin(categories, eq(categories.id, expenses.categoryId))
    .where(and(isNull(expenses.deletedAt), inArray(expenses.budgetPeriod, [...periods])))
    .groupBy(expenses.budgetPeriod, expenses.countsToBudget, expenses.categoryId)
    .orderBy(desc(EFFECTIVE))
    .all()
    .filter((row) => (row.amount ?? 0) > 0)
    .map((row) => ({
      period: row.period,
      countsToBudget: row.countsToBudget,
      id: row.id ?? 'uncategorised',
      label: row.name ?? 'Uncategorised',
      icon: row.icon ?? 'Ellipsis',
      colorToken: row.colorToken ?? 'muted',
      amountMinor: asMinor(row.amount),
    }));
}
