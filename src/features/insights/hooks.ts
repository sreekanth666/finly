/**
 * The Insights tab, for one month.
 */

import { useDbQuery, type TableName } from '@/db/live';
import {
  buildBudgetHistory,
  defaultMonthlyBudget,
  getBudget,
} from '@/db/repositories/budgets';
import {
  earliestActivityPeriod,
  listSpendRows,
  offBudgetSpend,
  spentByPeriod,
  type SpendRow,
} from '@/db/repositories/expenses';
import {
  categorySpendByScope,
  spendByCategory,
  spendTrend,
  topItems,
  totalSpend,
  type CategorySpend,
  type TopItem,
  type TrendMonth,
} from '@/db/repositories/insights';
import { usualMonthlySpend } from '@/domain/budget-days';
import { categoryChanges, type CategoryChange } from '@/domain/category-changes';
import { addMinor, sumMinor, ZERO_MINOR, type Minor } from '@/domain/money';
import { monthEndPace } from '@/domain/month-pace';
import {
  addPeriods,
  comparePeriods,
  currentPeriod,
  periodsBetween,
  previousPeriod,
  type PeriodKey,
} from '@/domain/period';
import { splitSpend } from '@/domain/spend';
import { compareToSameDay, type DayComparison } from '@/domain/spend-curve';
import {
  biggestOf,
  biggestThisWeek,
  likelyToRepeat,
  mostOften,
  type FrequentItem,
  type Repeat,
} from '@/domain/spend-patterns';
import {
  readSpendCurve,
  recentMonthsOf,
  type MonthSpend,
  type SpendCurve,
} from '@/features/budget/hooks';

const INSIGHT_TABLES: readonly TableName[] = [
  'expenses',
  'settlements',
  'categories',
  'budgets',
  'settings',
];

/** How many months the trend chart looks back over, including the one shown. */
const TREND_MONTHS = 6;
const TOP_ITEM_COUNT = 5;

export type InsightsView = {
  period: PeriodKey;
  totalSpentMinor: Minor;
  /** Spending deliberately outside the cap (D3), shown separately rather than
      folded into the total — see the note in repositories/insights.ts. */
  offBudgetMinor: Minor;
  /** The budget the trend chart draws its reference line at. */
  budgetMinor: Minor;
  byCategory: CategorySpend[];
  trend: TrendMonth[];
  topItems: TopItem[];
  /** The oldest month with anything in it, so the switcher knows where to stop. */
  earliestPeriod: PeriodKey | null;
};

export function useInsights(period: PeriodKey) {
  return useDbQuery<InsightsView>(`insights:${period}`, INSIGHT_TABLES, (database) => {
    const from = addPeriods(period, -(TREND_MONTHS - 1));
    const months = periodsBetween(from, period);
    const spent = spentByPeriod(from, period, database);

    return {
      period,
      totalSpentMinor: totalSpend(period, database),
      offBudgetMinor: offBudgetSpend(period, database),
      budgetMinor: getBudget(period, database)?.amountMinor ?? defaultMonthlyBudget(database),
      byCategory: spendByCategory(period, database),
      trend: spendTrend(months, spent),
      topItems: topItems(period, TOP_ITEM_COUNT, database),
      earliestPeriod: earliestActivityPeriod(database),
    };
  });
}

/* -------------------------------------------------------------------------- */
/* The redesigned tab: what shows first, and what can wait for the first paint */
/* -------------------------------------------------------------------------- */

export type CategoryTotalRow = {
  id: string;
  label: string;
  icon: string;
  colorToken: string;
  amountMinor: Minor;
};

export type InsightsTop = {
  period: PeriodKey;
  isCurrent: boolean;
  /** Budget side, off-budget, and the two together. */
  spentMinor: Minor;
  offBudgetMinor: Minor;
  totalMinor: Minor;
  /** The budget side's share of the total, 0–1. */
  budgetShare: number;
  categories: { budget: CategoryTotalRow[]; offBudget: CategoryTotalRow[] };
  /** Off-budget spend by description, largest first. */
  offBudgetItems: { item: string; amountMinor: Minor }[];
  /** This month's and last month's cumulative budget spend by day. */
  curve: SpendCurve;
  previousPeriod: PeriodKey;
  /** Last month's whole budget spend. */
  previousSpentMinor: Minor;
  /** Against last month on the same day; whole month against whole for a past one. */
  comparison: DayComparison;
  /** Projected month-end budget spend, or null when it cannot be said. */
  paceMinor: Minor | null;
  /** Budget side, against all of last month. Empty when last month had nothing. */
  categoryChanges: CategoryChange<CategoryTotalRow>[];
  earliestPeriod: PeriodKey | null;
};

export function useInsightsTop(period: PeriodKey) {
  return useDbQuery<InsightsTop>(`insights-top:${period}`, INSIGHT_TABLES, (database) => {
    const now = Date.now();
    const isCurrent = period === currentPeriod(now);
    const previous = previousPeriod(period);
    const rows = categorySpendByScope([previous, period], database);
    const pick = (month: PeriodKey, countsToBudget: boolean): CategoryTotalRow[] =>
      rows
        .filter((row) => row.period === month && row.countsToBudget === countsToBudget)
        .map(({ id, label, icon, colorToken, amountMinor }) => ({
          id,
          label,
          icon,
          colorToken,
          amountMinor,
        }));

    const budget = pick(period, true);
    const offBudget = pick(period, false);
    const before = pick(previous, true);
    const spentMinor = sumMinor(budget.map((row) => row.amountMinor));
    const offBudgetMinor = sumMinor(offBudget.map((row) => row.amountMinor));
    const previousSpentMinor = sumMinor(before.map((row) => row.amountMinor));
    const split = splitSpend(spentMinor, offBudgetMinor);
    const curve = readSpendCurve(period, now, database);

    const items = new Map<string, Minor>();
    if (offBudgetMinor > 0) {
      for (const row of listSpendRows(period, period, database)) {
        if (row.countsToBudget || row.effectiveMinor <= 0) continue;
        items.set(row.item, addMinor(items.get(row.item) ?? ZERO_MINOR, row.effectiveMinor));
      }
    }

    return {
      period,
      isCurrent,
      spentMinor,
      offBudgetMinor,
      totalMinor: split.totalMinor,
      budgetShare: split.budgetShare,
      categories: { budget, offBudget },
      offBudgetItems: [...items]
        .map(([item, amountMinor]) => ({ item, amountMinor }))
        .sort((a, b) => b.amountMinor - a.amountMinor),
      curve,
      previousPeriod: previous,
      previousSpentMinor,
      comparison: isCurrent
        ? curve.comparison
        : compareToSameDay([spentMinor], [previousSpentMinor], 0),
      paceMinor: monthEndPace(curve.current, period, now),
      categoryChanges: categoryChanges(budget, before),
      earliestPeriod: earliestActivityPeriod(database),
    };
  });
}

/** Twelve months and one, twice over: enough to see a yearly bill come round. */
const REPEAT_MONTHS = 25;
const FREQUENT_MONTHS = 4;

export type AccountSpend = {
  /** Null gathers spending with no account. */
  id: string | null;
  name: string | null;
  colorToken: string | null;
  amountMinor: Minor;
};

export type InsightsMore = {
  /** The last seven days for the running month, else the month shown. */
  biggest: { scope: 'week' | 'month'; items: SpendRow[] };
  /** Over the four months ending at the one shown. */
  mostOften: FrequentItem[];
  /** All spending of the month, in and out of the budget, largest first. */
  paidFrom: AccountSpend[];
  /** Only for the running month. */
  repeats: Repeat[];
  recentMonths: MonthSpend[];
  usualSpendMinor: Minor | null;
  budgetMinor: Minor;
};

/**
 * @param enabled false until the first paint is done: the read looks back two
 * years, and nothing above the fold needs it.
 */
export function useInsightsMore(period: PeriodKey, enabled = true) {
  return useDbQuery<InsightsMore | null>(
    `insights-more:${period}:${enabled}`,
    [...INSIGHT_TABLES, 'accounts'],
    (database) => {
      if (!enabled) return null;

      const now = Date.now();
      const isCurrent = period === currentPeriod(now);
      const back = isCurrent ? REPEAT_MONTHS : FREQUENT_MONTHS;
      const rows = listSpendRows(addPeriods(period, 1 - back), period, database);
      const month = rows.filter((row) => row.budgetPeriod === period);
      const frequentFrom = addPeriods(period, 1 - FREQUENT_MONTHS);

      const accountsSpent = new Map<string | null, AccountSpend>();
      for (const row of month) {
        const entry = accountsSpent.get(row.accountId) ?? {
          id: row.accountId,
          name: row.accountName,
          colorToken: row.accountColorToken,
          amountMinor: ZERO_MINOR,
        };
        entry.amountMinor = addMinor(entry.amountMinor, row.effectiveMinor);
        accountsSpent.set(row.accountId, entry);
      }

      const history = buildBudgetHistory(database);

      return {
        biggest: isCurrent
          ? { scope: 'week' as const, items: biggestThisWeek(rows, now) }
          : { scope: 'month' as const, items: biggestOf(month) },
        mostOften: mostOften(rows.filter((row) => row.budgetPeriod >= frequentFrom)),
        paidFrom: [...accountsSpent.values()]
          .filter((entry) => entry.amountMinor > 0)
          .sort((a, b) => b.amountMinor - a.amountMinor),
        repeats: isCurrent ? likelyToRepeat(rows, now) : [],
        recentMonths: recentMonthsOf(history, period),
        usualSpendMinor: usualMonthlySpend(history, now),
        budgetMinor:
          getBudget(period, database)?.amountMinor ?? defaultMonthlyBudget(database),
      };
    },
  );
}

/** Whether there is any month older than this one to switch back to. */
export const hasEarlier = (view: InsightsView | undefined): boolean =>
  view?.earliestPeriod != null && comparePeriods(view.earliestPeriod, view.period) < 0;
