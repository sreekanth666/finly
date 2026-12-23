/**
 * Where the running month is heading.
 *
 * Spent so far, plus the days still to come at the typical daily rate, where the
 * rate is the month so far **without its single largest day**. Rent on the 1st
 * or a laptop on the 3rd is counted once, in the total, and not multiplied out
 * over the rest of the month. Steady spending is unaffected. It leans low rather
 * than high, which is the right way to be wrong about a forecast.
 */

import { asMinor, type Minor } from './money';
import { currentPeriod, daysInMonth, parsePeriod, type PeriodKey } from './period';

/** Fewer days than this say nothing about a month. */
export const PACE_FIRST_DAY = 5;

/**
 * @param curve cumulative spend by day, as `cumulativeDailySpend` returns it.
 * @returns the projected month total, or null before day 5, for a month that is
 * not the running one, or with nothing spent.
 */
export function monthEndPace(
  curve: readonly (Minor | null)[],
  period: PeriodKey,
  now: number = Date.now(),
): Minor | null {
  if (period !== currentPeriod(now)) return null;
  const today = new Date(now).getDate();
  if (today < PACE_FIRST_DAY) return null;

  const spent = curve[today - 1] ?? 0;
  if (spent <= 0) return null;

  let largest = 0;
  for (let day = 0; day < today; day += 1) {
    largest = Math.max(largest, (curve[day] ?? 0) - (day === 0 ? 0 : (curve[day - 1] ?? 0)));
  }

  const { year, month } = parsePeriod(period);
  const rate = (spent - largest) / (today - 1);
  return asMinor(Math.round(spent + rate * (daysInMonth(year, month) - today)));
}
