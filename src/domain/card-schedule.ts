/**
 * When a card next closes its statement, and when its bill is next due.
 *
 * The statement follows `cycleWindow` (utilisation.ts): on the statement day
 * itself the next one is a month away, so the two can never disagree. A due date
 * that is today still reads as today, zero days: it is not paid just because the
 * morning has come.
 */

import {
  addPeriods,
  daysBetween,
  parsePeriod,
  periodOf,
  startOfLocalDay,
  statementDateIn,
} from './period';
import { cycleWindow } from './utilisation';

export type CardSchedule = {
  statementAt: number | null;
  daysToStatement: number | null;
  dueAt: number | null;
  daysToDue: number | null;
  /** Which of the two comes first; a tie reads as the bill being due. */
  first: 'statement' | 'due' | null;
  /** The earlier of the two dates, what a list sorts on. */
  nextAt: number | null;
};

/**
 * The next due date on or after today. With a statement day, each statement has
 * one due date: the same month when the due day is later than the statement day,
 * the month after otherwise. Last month's statement may still be waiting.
 */
function nextDue(statementDay: number | null, paymentDueDay: number, now: number): number {
  const today = startOfLocalDay(now);
  const lag = statementDay !== null && paymentDueDay <= statementDay ? 1 : 0;

  for (let offset = statementDay === null ? 0 : -1; ; offset += 1) {
    const { year, month } = parsePeriod(addPeriods(periodOf(now), offset + lag));
    const due = statementDateIn(year, month, paymentDueDay);
    if (due >= today) return due;
  }
}

export function cardSchedule(
  { statementDay, paymentDueDay }: { statementDay: number | null; paymentDueDay: number | null },
  now: number = Date.now(),
): CardSchedule {
  const statementAt = statementDay === null ? null : cycleWindow(statementDay, now).statementMs;
  const dueAt = paymentDueDay === null ? null : nextDue(statementDay, paymentDueDay, now);
  const daysTo = (at: number | null) => (at === null ? null : daysBetween(now, at));

  const first =
    dueAt !== null && (statementAt === null || dueAt <= statementAt)
      ? 'due'
      : statementAt !== null
        ? 'statement'
        : null;

  return {
    statementAt,
    daysToStatement: daysTo(statementAt),
    dueAt,
    daysToDue: daysTo(dueAt),
    first,
    nextAt: first === 'due' ? dueAt : statementAt,
  };
}

/** Next date first; a card with no dates goes last. */
export const compareCardSchedules = (a: CardSchedule, b: CardSchedule): number =>
  a.nextAt === b.nextAt ? 0 : a.nextAt === null ? 1 : b.nextAt === null ? -1 : a.nextAt - b.nextAt;
