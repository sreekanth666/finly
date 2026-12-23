import { monthEndPace } from '@/domain/month-pace';
import { rupees, type Minor } from '@/domain/money';

const at = (day: number): number => new Date(2026, 11, day, 12).getTime();

/** Cumulative curve from per-day spends. */
const curve = (perDay: number[]): Minor[] => {
  let total = 0;
  return perDay.map((value) => rupees((total += value)));
};

describe('monthEndPace', () => {
  it('carries a steady rate to the end of the month', () => {
    expect(monthEndPace(curve(Array(10).fill(100)), '2026-12', at(10))).toBe(rupees(3100));
  });

  it('counts a one-off once rather than every remaining day', () => {
    const perDay = [20000, ...Array<number>(9).fill(100)];
    expect(monthEndPace(curve(perDay), '2026-12', at(10))).toBe(rupees(20900 + 100 * 21));
  });

  it('says nothing early, for another month, or with no spend', () => {
    const steady = curve(Array(10).fill(100));
    expect(monthEndPace(steady, '2026-12', at(4))).toBeNull();
    expect(monthEndPace(steady, '2026-11', at(10))).toBeNull();
    expect(monthEndPace(curve(Array(10).fill(0)), '2026-12', at(10))).toBeNull();
  });
});
