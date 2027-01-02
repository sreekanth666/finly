import { budgetDays, budgetStreak, dailyAllowance, usualMonthlySpend } from '@/domain/budget-days';
import { buildCarryOverHistory } from '@/domain/budget';
import { rupees } from '@/domain/money';

const at = (year: number, month1: number, day: number): number =>
  new Date(year, month1 - 1, day, 12).getTime();

const NOW = at(2026, 12, 23);

const days = (spent: number, available: number, period = '2026-12', now = NOW) =>
  budgetDays({ spentMinor: rupees(spent), availableMinor: rupees(available), period, now });

const bars = (result: ReturnType<typeof days>, kind: string) =>
  result.bars.flatMap((bar, index) => (bar === kind ? [index + 1] : []));

describe('budgetDays', () => {
  it('reads the board: 16 days used on day 23 is 6 ahead', () => {
    const result = days(2576, 5000);
    expect(result).toMatchObject({
      daysInMonth: 31,
      today: 23,
      budgetDaysUsed: 16,
      status: 'ahead',
      dayDelta: 6,
    });
    expect(bars(result, 'spent')).toHaveLength(16);
    expect(bars(result, 'saved')).toEqual([17, 18, 19, 20, 21, 22]);
    expect(bars(result, 'today')).toEqual([23]);
    expect(bars(result, 'future')).toEqual([24, 25, 26, 27, 28, 29, 30, 31]);
  });

  it('has no saved days when spending is ahead of the calendar', () => {
    const result = days(4500, 5000);
    expect(result).toMatchObject({ budgetDaysUsed: 28, status: 'over_pace', dayDelta: -6 });
    expect(bars(result, 'saved')).toEqual([]);
    expect(bars(result, 'today')).toEqual([]);
    expect(result.today).toBe(23);
  });

  it('is on pace when the days used match the days gone', () => {
    expect(days(2200, 3100)).toMatchObject({ budgetDaysUsed: 22, status: 'on_pace', dayDelta: 0 });
  });

  it('caps at the month when over budget', () => {
    expect(days(9000, 5000)).toMatchObject({ budgetDaysUsed: 31, status: 'over_budget' });
  });

  it('copes with carry-over leaving nothing, or less than nothing', () => {
    expect(days(10, 0)).toMatchObject({ status: 'over_budget', budgetDaysUsed: 31 });
    expect(days(0, -100)).toMatchObject({ status: 'over_budget', budgetDaysUsed: 31 });
    expect(days(0, 0)).toMatchObject({ status: 'no_budget', budgetDaysUsed: 0 });
  });

  it('counts every day of a past month as elapsed', () => {
    const result = days(2500, 5000, '2026-11');
    expect(result).toMatchObject({ today: null, status: 'finished', budgetDaysUsed: 15, dayDelta: 15 });
    expect(bars(result, 'saved')).toHaveLength(15);
    expect(days(6000, 5000, '2026-11').status).toBe('over_budget');
  });
});

describe('dailyAllowance', () => {
  it('floors to a whole unit over the days left, today included', () => {
    /* The board: 2,424 left on the 23rd of 31 is 269 a day. */
    expect(dailyAllowance(rupees(2424.33), '2026-12', NOW)).toBe(rupees(269));
  });

  it('is zero when nothing is left or the month is not running', () => {
    expect(dailyAllowance(rupees(-5), '2026-12', NOW)).toBe(0);
    expect(dailyAllowance(rupees(500), '2026-11', NOW)).toBe(0);
    expect(dailyAllowance(rupees(500), '2027-01', NOW)).toBe(0);
  });
});

const history = (spent: number[]) =>
  buildCarryOverHistory(
    spent.map((value, index) => ({
      period: `2026-${String(12 - spent.length + 1 + index).padStart(2, '0')}`,
      budget: rupees(5000),
      spent: rupees(value),
    })),
  );

describe('budgetStreak and usualMonthlySpend', () => {
  it('counts complete months within budget, backwards from last month', () => {
    expect(budgetStreak(history([4407, 1270, 4923, 9999]), NOW)).toBe(3);
    expect(budgetStreak(history([6000, 100, 100]), NOW)).toBe(1);
    expect(budgetStreak(history([100, 6000, 100]), NOW)).toBe(0);
    expect(budgetStreak([], NOW)).toBe(0);
    // 2,000 carried in puts the second month over, but not by its own spending.
    expect(budgetStreak(history([7000, 4000, 100]), NOW)).toBe(1);
  });

  it('averages the complete months only, and needs two', () => {
    expect(usualMonthlySpend(history([4407, 1270, 4923, 2575]), NOW)).toBe(rupees(3533.33));
    expect(usualMonthlySpend(history([4407, 2575]), NOW)).toBeNull();
  });
});
