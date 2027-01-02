/**
 * The month at a glance — what the home-screen widget shows.
 *
 * The percentage is this month's spending against the whole budget, so it always
 * agrees with the two figures beside it (§4.4). Counting carry-over in it showed
 * "₹3,255" next to "82% of ₹15,000". What carry-over leaves is a separate figure,
 * there only when something was carried in.
 *
 * The bands are card utilisation's, deliberately. Two amber thresholds that
 * disagree by a few percent would read as a bug.
 */

import { addMinor, clampMinorAtZero, subMinor, type Minor } from './money';
import { utilisationBand, type UtilisationBand } from './utilisation';

export type GlanceTone = UtilisationBand | 'over';

export type MonthGlance = {
  spent: Minor;
  budget: Minor;
  /**
   * Whole percent of `budget` used, rounded down so the widget never says
   * 100% before the budget is actually reached. Null when there is no budget
   * to measure against and money still went out — there is no honest figure.
   */
  percent: number | null;
  /** How much of the line to fill, 0–1. */
  fill: number;
  tone: GlanceTone;
  /** What is left once carry-over is taken off; null when none was carried in. */
  carried: {
    /** Negative when over. */
    remaining: Minor;
    /** Carry-over and spending together are in the amber bands, or past them. */
    isLow: boolean;
  } | null;
};

export function toMonthGlance({
  spent,
  budget,
  carryOver,
}: {
  spent: Minor;
  budget: Minor;
  carryOver: Minor;
}): MonthGlance {
  if (budget <= 0) {
    return spent > 0
      ? { spent, budget, percent: null, fill: 1, tone: 'over', carried: null }
      : { spent, budget, percent: 0, fill: 0, tone: 'healthy', carried: null };
  }

  const used = clampMinorAtZero(spent);
  const usedWithCarry = addMinor(carryOver, used);
  const ratio = used / budget;

  return {
    spent,
    budget,
    /* Integer arithmetic before the divide: `0.29 * 100` is 28.999…, and a floor
       of that shows one point less than was spent. */
    percent: Math.floor((used * 100) / budget),
    fill: Math.min(1, ratio),
    tone: utilisationBand(ratio),
    carried:
      carryOver > 0
        ? {
            remaining: subMinor(budget, usedWithCarry),
            isLow: utilisationBand(usedWithCarry / budget) !== 'healthy',
          }
        : null,
  };
}

const LINE_PARTS = 1000;

/**
 * The line's two halves as whole-number weights. The widget renderer reads a
 * weight as an integer, so 0.2 and 0.8 both arrive as 0 and the line looks the
 * same at every percentage. Neither half rounds away while it stands for money.
 */
export function lineWeights(fill: number): { used: number; rest: number } {
  const used =
    fill <= 0
      ? 0
      : fill >= 1
        ? LINE_PARTS
        : Math.min(LINE_PARTS - 1, Math.max(1, Math.round(fill * LINE_PARTS)));
  return { used, rest: LINE_PARTS - used };
}
