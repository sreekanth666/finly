/**
 * The expense feed, detail and entry.
 *
 * Every hook here names the tables whose writes should invalidate it, including
 * the ones it only joins to: a renamed category has to reach a feed row that
 * merely displays it, and a new settlement has to reach the row whose effective
 * amount it changes.
 */

import { groupByLocalDay, type DayGroup } from '@/domain/feed';
import { dayBounds } from '@/domain/period';

import { useDbQuery, type TableName } from '@/db/live';
import {
  countExpenses,
  getExpenseDetail,
  lastUsedAccountId,
  listExpensePage,
  listRecentExpenses,
  listRecentItems,
  sumExpenses,
  updateExpenseFields,
  type ExpenseDetail,
  type ExpenseFieldsPatch,
  type ExpenseFilter,
  type ExpenseListItem,
} from '@/db/repositories/expenses';
import { listSettlements, type SettlementListItem } from '@/db/repositories/settlements';
import { useAction } from '@/db/use-action';
import { useToday } from '@/features/clock/hooks';

/* A feed row shows its category and account, and its amount depends on
   settlements, so all four tables invalidate it. */
const FEED_TABLES: readonly TableName[] = ['expenses', 'settlements', 'categories', 'accounts'];
const DETAIL_TABLES: readonly TableName[] = ['expenses', 'settlements', 'categories', 'accounts'];

/** Serialises a filter into the query key. Order is fixed so it stays stable. */
const filterKey = (filter: ExpenseFilter): string =>
  [
    filter.period ?? '',
    (filter.categoryIds ?? []).join('|'),
    (filter.accountIds ?? []).join('|'),
    filter.search ?? '',
    filter.budgetScope ?? '',
    filter.fromMs ?? '',
    filter.toMs ?? '',
  ].join('~');

export type ExpenseFeed = {
  groups: DayGroup<ExpenseListItem>[];
  total: number;
  /** True when there are more rows beyond the ones loaded. */
  hasMore: boolean;
};

export function useExpenseFeed(filter: ExpenseFilter, limit: number) {
  /* The day headings are worded from today. */
  const today = useToday();
  return useDbQuery<ExpenseFeed>(
    `feed:${filterKey(filter)}:${limit}:${today}`,
    FEED_TABLES,
    (database) => {
      const rows = listExpensePage(filter, { limit, offset: 0 }, database);
      const total = countExpenses(filter, database);

      const groups = groupByLocalDay(rows);
      const hasMore = rows.length < total;

      /* The page may stop mid-day; that day's header still totals the whole of it. */
      const last = groups[groups.length - 1];
      if (hasMore && last !== undefined) {
        const bounds = dayBounds(last.occurredAt);
        const day = sumExpenses(
          {
            ...filter,
            fromMs: Math.max(bounds.startMs, filter.fromMs ?? bounds.startMs),
            toMs: Math.min(bounds.endMs, filter.toMs ?? bounds.endMs),
          },
          database,
        );
        last.totalMinor = day.totalMinor;
        last.isComplete = day.count === last.items.length;
      }

      return { groups, total, hasMore };
    },
  );
}

export function useRecentExpenses(limit: number) {
  return useDbQuery<ExpenseListItem[]>(`recent:${limit}`, FEED_TABLES, (database) =>
    listRecentExpenses(limit, database),
  );
}

export type ExpenseDetailView = {
  expense: ExpenseDetail;
  settlements: SettlementListItem[];
} | null;

export function useExpenseDetail(id: string) {
  return useDbQuery<ExpenseDetailView>(`expense:${id}`, DETAIL_TABLES, (database) => {
    const expense = getExpenseDetail(id, database);
    if (expense === null) return null;
    return { expense, settlements: listSettlements(id, database) };
  });
}

export type EntryDefaults = {
  /** The account the last expense was paid from (§7.2). */
  accountId: string | null;
  /** Recent descriptions, for the suggestions under the item field. */
  recentItems: string[];
};

export function useEntryDefaults(suggestionCount = 8) {
  return useDbQuery<EntryDefaults>(
    `entry-defaults:${suggestionCount}`,
    ['expenses', 'accounts'],
    (database) => ({
      accountId: lastUsedAccountId(database),
      recentItems: listRecentItems(suggestionCount, database),
    }),
  );
}

/** Editing one field where it is shown: category, account, budget flag or note. */
export function useUpdateExpenseFields() {
  return useAction((id: string, patch: ExpenseFieldsPatch) => updateExpenseFields(id, patch));
}
