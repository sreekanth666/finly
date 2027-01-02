/**
 * A month's budget read as days: how many days' worth of money has gone, set
 * against how many days have. The home bars, the Budget screen and the usual
 * spend line in Insights all come from here.
 */

import { ownOverspend, type PeriodResult } from './budget';
import { asMinor, ZERO_MINOR, type Minor } from './money';
import {
  comparePeriods,
  currentPeriod,
  daysInMonth,
  daysRemainingIn,
  parsePeriod,
  type PeriodKey,
} from './period';

export type BudgetDayStatus =
  | 'ahead'
  | 'on_pace'
  | 'over_pace'
  | 'over_budget'
  | 'no_budget'
  | 'finished';

export type BudgetDayBar = 'spent' | 'saved' | 'today' | 'future';

export type BudgetDays = {
  daysInMonth: number;
  /** Day of the month, or null for a month that is not being lived in. */
  today: number | null;
  /** How many days' worth of the month's money has been spent, 0..daysInMonth. */
  budgetDaysUsed: number;
  status: BudgetDayStatus;
  /** Days fully elapsed less days used: positive is ahead, negative is over pace. */
  dayDelta: number;
  /**
   * One per day. 'spent' wins over 'today', so when spending has reached today
   * there is no 'today' bar; `today` still says which day it is.
   */
  bars: BudgetDayBar[];
};

export function budgetDays({
  spentMinor,
  availableMinor,
  period,
  now = Date.now(),
}: {
  spentMinor: Minor;
  availableMinor: Minor;
  period: PeriodKey;
  now?: number;
}): BudgetDays {
  const { year, month } = parsePeriod(period);
  const length = daysInMonth(year, month);
  const order = comparePeriods(period, currentPeriod(now));
  const today = order === 0 ? new Date(now).getDate() : null;
  /* Today is not over, so it is not compared against. */
  const elapsed = order < 0 ? length : today === null ? 0 : today - 1;

  /* Carry-over can leave nothing, or less than nothing, to divide by. */
  const overspentOutright = availableMinor <= 0 && (spentMinor > 0 || availableMinor < 0);
  const used =
    availableMinor > 0
      ? Math.min(length, Math.max(0, Math.round((spentMinor * length) / availableMinor)))
      : overspentOutright
        ? length
        : 0;
  const dayDelta = elapsed - used;

  let status: BudgetDayStatus;
  if (overspentOutright || (availableMinor > 0 && spentMinor > availableMinor)) status = 'over_budget';
  else if (availableMinor <= 0) status = 'no_budget';
  else if (order < 0) status = 'finished';
  else status = dayDelta > 0 ? 'ahead' : dayDelta === 0 ? 'on_pace' : 'over_pace';

  const bars = Array.from({ length }, (_, index): BudgetDayBar => {
    const day = index + 1;
    if (day <= used) return 'spent';
    if (day === today) return 'today';
    return day <= elapsed ? 'saved' : 'future';
  });

  return { daysInMonth: length, today, budgetDaysUsed: used, status, dayDelta, bars };
}

/**
 * What can be spent each remaining day, today included, floored to a whole unit.
 * Zero when nothing is left, and for any month but the running one.
 */
export function dailyAllowance(
  remaining: Minor,
  period: PeriodKey,
  now: number = Date.now(),
): Minor {
  if (period !== currentPeriod(now) || remaining <= 0) return ZERO_MINOR;
  const perDay = Math.floor(remaining / daysRemainingIn(period, now));
  /* 100 minor units to the unit, as money.ts has it. */
  return asMinor(perDay - (perDay % 100));
}

/**
 * Complete months in a row within budget, counting back from last month. Judged
 * on each month's own spending, as the month list does.
 */
export function budgetStreak(
  history: readonly PeriodResult[],
  now: number = Date.now(),
): number {
  const current = currentPeriod(now);
  const complete = history.filter((month) => month.period < current);
  let streak = 0;
  for (let index = complete.length - 1; index >= 0; index -= 1) {
    if (ownOverspend(complete[index]!) > 0) break;
    streak += 1;
  }
  return streak;
}

/** Mean spend of the complete months with a budget; null with fewer than two. */
export function usualMonthlySpend(
  history: readonly PeriodResult[],
  now: number = Date.now(),
): Minor | null {
  const current = currentPeriod(now);
  const complete = history.filter((month) => month.period < current && month.budget > 0);
  if (complete.length < 2) return null;
  const total = complete.reduce((sum, month) => sum + month.spent, 0);
  return asMinor(Math.round(total / complete.length));
}
