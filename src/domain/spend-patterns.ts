/**
 * What stands out in a list of expenses: the biggest of the last week, what is
 * bought most often, and what looks likely to come round again.
 */

import { asMinor, type Minor } from './money';
import {
  addPeriods,
  currentPeriod,
  daysBetween,
  periodOf,
  type PeriodKey,
} from './period';

/** The slim row these need. `effectiveMinor` is the amount after money back. */
export type PatternExpense = {
  id: string;
  item: string;
  occurredAt: number;
  effectiveMinor: Minor;
};

/** One spelling of a description, so "Netflix " and "netflix" are one thing. */
export const normaliseItem = (item: string): string =>
  item.trim().toLowerCase().replace(/\s+/g, ' ');

function groupByItem<T extends PatternExpense>(expenses: readonly T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const expense of expenses) {
    /* Fully repaid spending is not a habit and not a bill. */
    if (expense.effectiveMinor <= 0) continue;
    const key = normaliseItem(expense.item);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [expense]);
    else group.push(expense);
  }
  return [...groups.values()].map((group) => group.sort((a, b) => a.occurredAt - b.occurredAt));
}

/** The largest of the last seven days, today included, biggest first. */
export function biggestThisWeek<T extends PatternExpense>(
  expenses: readonly T[],
  now: number = Date.now(),
  limit = 3,
): T[] {
  return biggestOf(
    expenses.filter((expense) => {
      const age = daysBetween(expense.occurredAt, now);
      return age >= 0 && age < 7;
    }),
    limit,
  );
}

export const biggestOf = <T extends PatternExpense>(expenses: readonly T[], limit = 3): T[] =>
  expenses
    .filter((expense) => expense.effectiveMinor > 0)
    .sort((a, b) => b.effectiveMinor - a.effectiveMinor || b.occurredAt - a.occurredAt)
    .slice(0, limit);

export type FrequentItem = {
  /** The latest spelling. */
  item: string;
  count: number;
  totalMinor: Minor;
  /** The earliest of them, for "since September". */
  since: number;
};

/** Descriptions used at least twice, most often first, then by total. */
export function mostOften(expenses: readonly PatternExpense[], limit = 3): FrequentItem[] {
  return groupByItem(expenses)
    .filter((group) => group.length >= 2)
    .map((group) => ({
      item: group[group.length - 1]!.item,
      count: group.length,
      totalMinor: asMinor(group.reduce((sum, expense) => sum + expense.effectiveMinor, 0)),
      since: group[0]!.occurredAt,
    }))
    .sort((a, b) => b.count - a.count || b.totalMinor - a.totalMinor)
    .slice(0, limit);
}

export type Cadence = 'monthly' | 'yearly';

export type Repeat = {
  item: string;
  cadence: Cadence;
  typicalMinor: Minor;
  nextPeriod: PeriodKey;
  lastAt: number;
  /** Payments in the unbroken run this was read from. */
  count: number;
};

/** Gap bounds in days, how many payments make a pattern, and the step forward. */
const CADENCES = [
  { cadence: 'monthly', min: 26, max: 35, needs: 3, months: 1 },
  { cadence: 'yearly', min: 350, max: 380, needs: 2, months: 12 },
] as const;

/** How far an amount may sit from the run's latest and still be the same bill. */
const SIMILAR = 0.2;

/**
 * Bills that have come round before. Read from the unbroken run ending at the
 * latest payment: every gap monthly (three payments at least, so two weekly
 * shops a month apart do not count) or yearly (two), amounts within 20%. A run
 * whose next payment is overdue past the longest gap has stopped, and is left
 * out. Soonest first.
 */
export function likelyToRepeat(
  expenses: readonly PatternExpense[],
  now: number = Date.now(),
): Repeat[] {
  const repeats: Repeat[] = [];

  for (const group of groupByItem(expenses)) {
    const past = group.filter((expense) => daysBetween(expense.occurredAt, now) >= 0);
    const latest = past[past.length - 1];
    if (latest === undefined) continue;

    for (const { cadence, min, max, needs, months } of CADENCES) {
      let start = past.length - 1;
      while (start > 0) {
        const earlier = past[start - 1]!;
        const gap = daysBetween(earlier.occurredAt, past[start]!.occurredAt);
        const apart = Math.abs(earlier.effectiveMinor - latest.effectiveMinor);
        if (gap < min || gap > max || apart > latest.effectiveMinor * SIMILAR) break;
        start -= 1;
      }

      const run = past.slice(start);
      if (run.length < needs || daysBetween(latest.occurredAt, now) > max) continue;

      const amounts = run.map((expense) => expense.effectiveMinor).sort((a, b) => a - b);
      const middle = amounts.length >> 1;
      const median =
        amounts.length % 2 === 1
          ? amounts[middle]!
          : Math.round((amounts[middle - 1]! + amounts[middle]!) / 2);
      const next = addPeriods(periodOf(latest.occurredAt), months);

      repeats.push({
        item: latest.item,
        cadence,
        typicalMinor: asMinor(median),
        nextPeriod: next < currentPeriod(now) ? currentPeriod(now) : next,
        lastAt: latest.occurredAt,
        count: run.length,
      });
      break;
    }
  }

  return repeats.sort(
    (a, b) => a.nextPeriod.localeCompare(b.nextPeriod) || b.typicalMinor - a.typicalMinor,
  );
}
