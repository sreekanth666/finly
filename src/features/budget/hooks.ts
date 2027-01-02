/**
 * Budget standing, carry-over history, and the "a past month changed" notice.
 */

import {
  dismissCarryOverNotice,
  getCarryOverNotice,
  setCarryOverEnabled,
  type CarryOverNotice,
} from '@/db/carry-over';
import type { Db } from '@/db/client';
import { useDbQuery, type TableName } from '@/db/live';
import {
  buildBudgetHistory,
  defaultMonthlyBudget,
  getBudget,
} from '@/db/repositories/budgets';
import { budgetSpendEntries, offBudgetSpend } from '@/db/repositories/expenses';
import { isCarryOverEnabled } from '@/db/repositories/settings';
import { useAction } from '@/db/use-action';
import type { PeriodResult } from '@/domain/budget';
import {
  budgetDays,
  budgetStreak,
  dailyAllowance,
  usualMonthlySpend,
  type BudgetDays,
} from '@/domain/budget-days';
import { addMinor, ZERO_MINOR, type Minor } from '@/domain/money';
import {
  currentPeriod,
  daysInMonth,
  daysRemainingIn,
  parsePeriod,
  previousPeriod,
  type PeriodKey,
} from '@/domain/period';
import {
  compareToSameDay,
  cumulativeDailySpend,
  type DayComparison,
} from '@/domain/spend-curve';
import { useToday } from '@/features/clock/hooks';

/* The history is derived from expenses and settlements, not from the snapshot,
   so those two tables are what invalidate it — along with budgets and settings,
   which hold the amounts. */
const BUDGET_TABLES: readonly TableName[] = ['expenses', 'settlements', 'budgets', 'settings'];

export function useBudgetHistory() {
  const today = useToday();
  return useDbQuery<PeriodResult[]>(`budget-history:${today}`, BUDGET_TABLES, (database) =>
    buildBudgetHistory(database),
  );
}

/* Kept apart from the history above rather than folded into it: the history is
   what the ring and the carry-over walk mean by "spent", and this is the part
   they deliberately leave out (D3). */
const OFF_BUDGET_TABLES: readonly TableName[] = ['expenses', 'settlements'];

export function useOffBudgetSpend(period: PeriodKey) {
  return useDbQuery<Minor>(`off-budget:${period}`, OFF_BUDGET_TABLES, (database) =>
    offBudgetSpend(period, database),
  );
}

export type SpendCurve = {
  /** Running total at the end of each day; `null` for days not yet lived. */
  current: (Minor | null)[];
  /** The month before, same shape. All zeros when it had no spending. */
  previous: (Minor | null)[];
  /** Index of "today" in `current`; the last day for a month that is over. */
  dayIndex: number;
  daysInMonth: number;
  /** This month so far against last month on the same day. */
  comparison: DayComparison;
};

/* Both tables, for the same reason as the off-budget total: the curve nets
   settlements, so a settlement written alone has to move it. */
const SPEND_CURVE_TABLES: readonly TableName[] = ['expenses', 'settlements'];

/**
 * The home chart's data: this month's and last month's cumulative spend by day.
 *
 * @param now the clock, for tests. Left to default inside the read rather than
 *            in the signature: a default of `Date.now()` is an impure call during
 *            render. The day in the key is what re-reads it after midnight.
 */
export function useSpendCurve(period: PeriodKey, now?: number) {
  const today = useToday();
  return useDbQuery<SpendCurve>(`spend-curve:${period}:${today}`, SPEND_CURVE_TABLES, (database) =>
    readSpendCurve(period, now ?? Date.now(), database),
  );
}

/** The read behind `useSpendCurve`, for queries that need the curve as one part. */
export function readSpendCurve(period: PeriodKey, at: number, database: Db): SpendCurve {
  const previousKey = previousPeriod(period);
  const rows = budgetSpendEntries([previousKey, period], database);

  const current = cumulativeDailySpend(
    rows.filter((row) => row.budgetPeriod === period),
    period,
    at,
  );
  const previous = cumulativeDailySpend(
    rows.filter((row) => row.budgetPeriod === previousKey),
    previousKey,
    at,
  );

  const { year, month } = parsePeriod(period);
  const length = daysInMonth(year, month);
  const today = currentPeriod(at);
  const dayIndex =
    period === today ? new Date(at).getDate() - 1 : period < today ? length - 1 : 0;

  return {
    current,
    previous,
    dayIndex,
    daysInMonth: length,
    comparison: compareToSameDay(current, previous, dayIndex),
  };
}

export type MonthSpend = { period: PeriodKey; spentMinor: Minor };

export type BudgetSummary = {
  period: PeriodKey;
  isCurrent: boolean;
  budgetMinor: Minor;
  carryOverMinor: Minor;
  availableMinor: Minor;
  /** Budget side only, as is everything but the two totals below. */
  spentMinor: Minor;
  remainingMinor: Minor;
  isOverspent: boolean;
  days: BudgetDays;
  /** Per day for the rest of the month; zero outside the running month. */
  allowanceMinor: Minor;
  daysLeft: number;
  offBudgetMinor: Minor;
  totalSpentMinor: Minor;
  /** Complete months in a row within budget, up to last month. */
  streakMonths: number;
  usualSpendMinor: Minor | null;
  /** Up to four months ending at this one, oldest first, from the first on record. */
  recentMonths: MonthSpend[];
};

const RECENT_MONTHS = 4;

export const recentMonthsOf = (
  history: readonly PeriodResult[],
  period: PeriodKey,
): MonthSpend[] =>
  history
    .filter((month) => month.period <= period)
    .slice(-RECENT_MONTHS)
    .map((month) => ({ period: month.period, spentMinor: month.spent }));

export function useBudgetSummary(period: PeriodKey) {
  const today = useToday();
  return useDbQuery<BudgetSummary>(`budget-summary:${period}:${today}`, BUDGET_TABLES, (database) => {
    const now = Date.now();
    const history = buildBudgetHistory(database);
    let month = history.find((result) => result.period === period);
    if (month === undefined) {
      /* A month before the first on record, or still to come. */
      const budget = getBudget(period, database)?.amountMinor ?? defaultMonthlyBudget(database);
      month = {
        period,
        budget,
        spent: ZERO_MINOR,
        carryOver: ZERO_MINOR,
        available: budget,
        remaining: budget,
        isOverspent: false,
      };
    }
    const offBudgetMinor = offBudgetSpend(period, database);

    return {
      period,
      isCurrent: period === currentPeriod(now),
      budgetMinor: month.budget,
      carryOverMinor: month.carryOver,
      availableMinor: month.available,
      spentMinor: month.spent,
      remainingMinor: month.remaining,
      isOverspent: month.isOverspent,
      days: budgetDays({
        spentMinor: month.spent,
        availableMinor: month.available,
        period,
        now,
      }),
      allowanceMinor: dailyAllowance(month.remaining, period, now),
      daysLeft: daysRemainingIn(period, now),
      offBudgetMinor,
      totalSpentMinor: addMinor(month.spent, offBudgetMinor),
      streakMonths: budgetStreak(history, now),
      usualSpendMinor: usualMonthlySpend(history, now),
      recentMonths: recentMonthsOf(history, period),
    };
  });
}

export function useDefaultMonthlyBudget() {
  return useDbQuery<Minor>('monthly-budget', ['settings'], (database) =>
    defaultMonthlyBudget(database),
  );
}

/** Whether overspending comes off the next month (D23). */
export function useCarryOverEnabled() {
  return useDbQuery<boolean>('carry-over-enabled', ['settings'], (database) =>
    isCarryOverEnabled(database),
  );
}

export const useSetCarryOverEnabled = () =>
  useAction((enabled: boolean) => setCarryOverEnabled(enabled));

export function useCarryOverNotice() {
  return useDbQuery<CarryOverNotice>('carry-notice', ['settings'], (database) =>
    getCarryOverNotice(database),
  );
}

export { dismissCarryOverNotice };
