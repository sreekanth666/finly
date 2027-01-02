/**
 * Budget and carry-over — §4.4 of the MVP plan, pure and storage-free.
 *
 *   carryOver(P) = max(0, spent(P−1) − available(P−1))   // overspend only
 *   available(P) = budget(P) − carryOver(P)
 *   remaining(P) = available(P) − spent(P)
 *
 * Two properties this encodes deliberately, because both are easy to get wrong:
 *
 * - Carry-over is **overspend only** (D2). An underspent month banks nothing, so
 *   a frugal January can't license a blowout in February.
 * - It **compounds**. `available(P−1)` already carries its own deduction, so two
 *   bad months in a row bite twice.
 *
 * Arithmetic is in integer paise, so the running total cannot drift by a
 * fraction over a year of months the way a float would.
 */

import {
  clampMinorAtZero,
  negateMinor,
  subMinor,
  ZERO_MINOR,
  type Minor,
} from './money';
import type { PeriodKey } from './period';

export type Period = {
  period: PeriodKey;
  budget: Minor;
  spent: Minor;
};

export type PeriodResult = Period & {
  /** Overspend inherited from the month before. */
  carryOver: Minor;
  /** What there was to spend: budget less the carry-over. */
  available: Minor;
  /** What was left. Negative means this month overspent in turn. */
  remaining: Minor;
  isOverspent: boolean;
};

/**
 * @param periods oldest first, and **dense** — every month between the first and
 * the last, including ones with no activity. A gap is not the same as a month
 * that never happened: skipping an empty January carries December's overspend
 * into February as though January had been free.
 *
 * The first period ever recorded carries nothing. With `carriesOver` off (D23),
 * nor does any other: every month has its whole budget.
 */
export function buildCarryOverHistory(
  periods: readonly Period[],
  { carriesOver = true }: { carriesOver?: boolean } = {},
): PeriodResult[] {
  let carryOver: Minor = ZERO_MINOR;

  return periods.map((period) => {
    const available = subMinor(period.budget, carryOver);
    const remaining = subMinor(available, period.spent);
    const result: PeriodResult = {
      ...period,
      carryOver,
      available,
      remaining,
      isOverspent: remaining < 0,
    };

    if (carriesOver) carryOver = clampMinorAtZero(negateMinor(remaining));

    return result;
  });
}

/**
 * What a month went over its own budget by, leaving out what it inherited.
 * `isOverspent` and `remaining` include that, so a month can be overspent and
 * have none of its own.
 */
export const ownOverspend = ({ budget, spent }: Period): Minor =>
  clampMinorAtZero(subMinor(spent, budget));

export type CarryChange = {
  period: PeriodKey;
  /** What the month added to the carry-over. Negative when it made some up. */
  changeMinor: Minor;
};

/**
 * The months behind what was carried into `period`, oldest first. They add up
 * to exactly that figure: the walk goes back only as far as the last month that
 * started clear, and no month after it can have been floored at zero.
 */
export function carryBreakdown(
  history: readonly PeriodResult[],
  period: PeriodKey,
): CarryChange[] {
  const rows: CarryChange[] = [];
  let index = history.findIndex((month) => month.period === period);

  while (index > 0 && history[index]!.carryOver > 0) {
    index -= 1;
    const { period: key, spent, budget } = history[index]!;
    const changeMinor = subMinor(spent, budget);
    if (changeMinor !== 0) rows.unshift({ period: key, changeMinor });
  }
  return rows;
}
