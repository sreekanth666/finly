import { cardSchedule, compareCardSchedules } from '@/domain/card-schedule';

const at = (year: number, month1: number, day: number): number =>
  new Date(year, month1 - 1, day).getTime();

const NOW = new Date(2026, 11, 23, 15).getTime();

const schedule = (statementDay: number | null, paymentDueDay: number | null, now = NOW) =>
  cardSchedule({ statementDay, paymentDueDay }, now);

describe('cardSchedule', () => {
  it('reads the Accounts board at 23 December', () => {
    const oneCard = schedule(28, 16);
    expect(oneCard).toMatchObject({
      statementAt: at(2026, 12, 28),
      daysToStatement: 5,
      dueAt: at(2027, 1, 16),
      first: 'statement',
    });
    expect(schedule(12, 30)).toMatchObject({
      dueAt: at(2026, 12, 30),
      daysToDue: 7,
      statementAt: at(2027, 1, 12),
      first: 'due',
    });
    expect(schedule(1, 19)).toMatchObject({ daysToStatement: 9, dueAt: at(2027, 1, 19) });
    expect(schedule(18, 5)).toMatchObject({
      daysToDue: 13,
      statementAt: at(2027, 1, 18),
      first: 'due',
    });
  });

  it('keeps a bill due today as due today, and moves the statement on', () => {
    expect(schedule(12, 23)).toMatchObject({ dueAt: at(2026, 12, 23), daysToDue: 0 });
    expect(schedule(23, 10).statementAt).toBe(at(2027, 1, 23));
  });

  it('clamps short months', () => {
    const now = at(2027, 2, 1);
    expect(schedule(31, 15, now).statementAt).toBe(at(2027, 2, 28));
    expect(schedule(5, 31, now).dueAt).toBe(at(2027, 2, 28));
  });

  it('takes the next due day when there is no statement day', () => {
    expect(schedule(null, 16)).toMatchObject({
      statementAt: null,
      dueAt: at(2027, 1, 16),
      first: 'due',
      nextAt: at(2027, 1, 16),
    });
  });

  it('gives nulls for missing days and sorts them last', () => {
    const none = schedule(null, null);
    expect(none).toEqual({
      statementAt: null,
      daysToStatement: null,
      dueAt: null,
      daysToDue: null,
      first: null,
      nextAt: null,
    });
    const sorted = [none, schedule(18, 5), schedule(28, 16)].sort(compareCardSchedules);
    expect(sorted.map((s) => s.nextAt)).toEqual([at(2026, 12, 28), at(2027, 1, 5), null]);
  });
});
