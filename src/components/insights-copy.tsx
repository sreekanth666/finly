/**
 * Every sentence on Insights, one rule each, kept out of the components so the
 * cases can be read side by side.
 */

import { asMinor, formatMinor, type Minor } from '@/domain/money';
import {
  currentPeriod,
  formatPeriodLong,
  formatPeriodMonth,
  parsePeriod,
  periodOf,
  type PeriodKey,
} from '@/domain/period';
import type { InsightsTop } from '@/features/insights/hooks';

/** Under 100 major units a percentage says more about the base than the change. */
const TINY_BASE = 10_000;
/** Past this, "more" is better said as an amount. */
const ABSURD_PERCENT = 200;

/** Paise only when there are some, as the board's lists do. */
export const money = (value: Minor): string =>
  formatMinor(value, { showFraction: value % 100 !== 0 });

/** Whole units for sentences, unless that would print nothing but zero. */
export const whole = (value: Minor): string =>
  formatMinor(value, { showFraction: value !== 0 && Math.abs(value) < 100 });

/** The month, with its year once that stops being this one. */
export const monthName = (period: PeriodKey): string =>
  parsePeriod(period).year === parsePeriod(currentPeriod()).year
    ? formatPeriodMonth(period)
    : formatPeriodLong(period);

export function headline(top: InsightsTop, hasBudget: boolean): string {
  const total = top.isCurrent
    ? `You spent ${whole(top.totalMinor)}.`
    : `You spent ${whole(top.totalMinor)} in ${monthName(top.period)}.`;

  if (!hasBudget) return total;
  if (top.offBudgetMinor <= 0) return `${total} All of it counted in your budget.`;
  if (top.spentMinor <= 0) return `${total} None of it was in your budget.`;
  const only = top.budgetShare < 0.5 ? 'Only ' : '';
  return `${total} ${only}${whole(top.spentMinor)} of it was in your budget.`;
}

export function splitLabel(budgetShare: number): string {
  const inside = Math.round(budgetShare * 100);
  if (inside === 0) return 'Under 1 percent in budget, over 99 percent outside';
  if (inside === 100) return 'Over 99 percent in budget, under 1 percent outside';
  return `${inside} percent in budget, ${100 - inside} percent outside`;
}

/** Last month's running total on the day this month is compared at. */
export const previousByNow = (top: InsightsTop): Minor => {
  if (!top.isCurrent) return top.previousSpentMinor;
  const { previous, dayIndex } = top.curve;
  return previous[Math.min(dayIndex, previous.length - 1)] ?? asMinor(0);
};

export function comparisonTitle(top: InsightsTop): string {
  if (top.previousSpentMinor <= 0) {
    return top.isCurrent ? 'Your budget spending so far' : 'Your budget spending, day by day';
  }

  const before = previousByNow(top);
  const difference = asMinor(Math.abs(top.spentMinor - before));
  const direction = top.spentMinor < before ? 'less' : 'more';
  const { deltaPercent, direction: compared } = top.comparison;
  const last = monthName(top.previousPeriod);

  if (difference === 0 || (compared === 'same' && deltaPercent !== null)) {
    return `About the same as ${top.isCurrent ? 'this time last month' : last}`;
  }
  const than = top.isCurrent ? 'this time last month' : `in ${last}`;
  if (before < TINY_BASE || deltaPercent === null || deltaPercent > ABSURD_PERCENT) {
    return `${whole(difference)} ${direction} than ${than}`;
  }
  return `${deltaPercent}% ${direction} than ${than}`;
}

/** A forecast is rounded, so it does not look more certain than it is. */
export function paceSentence(period: PeriodKey, pace: Minor, spent: Minor): string {
  const step = pace >= 100_000 ? 10_000 : 1_000;
  let rounded = Math.round(pace / step) * step;
  if (rounded < spent) rounded = Math.ceil(pace / step) * step;
  return `At this pace, ${monthName(period)} ends near ${whole(asMinor(rounded))}.`;
}

export function changeDetail(
  nowMinor: Minor,
  previousMinor: Minor,
  top: Pick<InsightsTop, 'period' | 'previousPeriod' | 'isCurrent'>,
): string {
  const month = monthName(top.period);
  const before = monthName(top.previousPeriod);
  if (nowMinor === 0) return top.isCurrent ? 'None yet this month' : `None in ${month}`;
  const now = `${whole(nowMinor)} ${top.isCurrent ? 'now' : `in ${month}`}`;
  return previousMinor === 0
    ? `${now}, none in ${before}`
    : `${now}, ${whole(previousMinor)} in ${before}`;
}

export function frequencyDetail(count: number, since: number, period: PeriodKey): string {
  const first = periodOf(since);
  const when =
    first !== period
      ? `since ${monthName(first)}`
      : period === currentPeriod()
        ? 'this month'
        : `in ${monthName(period)}`;
  return `${count} times ${when}`;
}

export function repeatDetail(cadence: 'monthly' | 'yearly', next: PeriodKey): string {
  const every = cadence === 'monthly' ? 'Every month' : 'Every year';
  return next === currentPeriod()
    ? `${every}, due this month`
    : `${every}, next in ${monthName(next)}`;
}

export function usualSentence(usual: Minor, budget: Minor): string {
  if (budget <= 0) return `You usually spend about ${whole(usual)} a month.`;
  return usual > budget
    ? `You usually spend about ${whole(usual)}, more than your ${whole(budget)}.`
    : `You usually spend about ${whole(usual)} of your ${whole(budget)}.`;
}
