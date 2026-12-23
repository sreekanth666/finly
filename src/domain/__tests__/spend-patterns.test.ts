import { rupees } from '@/domain/money';
import { biggestThisWeek, likelyToRepeat, mostOften } from '@/domain/spend-patterns';

const at = (year: number, month1: number, day: number): number =>
  new Date(year, month1 - 1, day, 12).getTime();

const NOW = at(2026, 12, 23);

let id = 0;
const spend = (item: string, occurredAt: number, amount: number) => ({
  id: String((id += 1)),
  item,
  occurredAt,
  effectiveMinor: rupees(amount),
});

describe('biggestThisWeek', () => {
  it('takes the last seven days, biggest first', () => {
    const rows = [
      spend('old', at(2026, 12, 16), 9000),
      spend('edge', at(2026, 12, 17), 100),
      spend('big', at(2026, 12, 20), 7300),
      spend('repaid', at(2026, 12, 21), 0),
      spend('mid', at(2026, 12, 23), 510),
      spend('ahead', at(2026, 12, 24), 1),
    ];
    expect(biggestThisWeek(rows, NOW).map((r) => r.item)).toEqual(['big', 'mid', 'edge']);
  });
});

describe('mostOften', () => {
  it('groups spellings, needs two, and reports the first date', () => {
    const rows = [
      spend('Nila Petro Park', at(2026, 9, 2), 500),
      spend(' nila  petro park', at(2026, 11, 2), 600),
      spend('Once', at(2026, 11, 3), 9000),
    ];
    expect(mostOften(rows)).toEqual([
      { item: ' nila  petro park', count: 2, totalMinor: rupees(1100), since: at(2026, 9, 2) },
    ]);
  });
});

describe('likelyToRepeat', () => {
  it('finds a monthly bill after three payments at similar amounts', () => {
    const rows = [
      spend('Netflix', at(2026, 10, 5), 649),
      spend('Netflix', at(2026, 11, 5), 649),
      spend('netflix', at(2026, 12, 5), 699),
    ];
    expect(likelyToRepeat(rows, NOW)).toEqual([
      {
        item: 'netflix',
        cadence: 'monthly',
        typicalMinor: rupees(649),
        nextPeriod: '2027-01',
        lastAt: at(2026, 12, 5),
        count: 3,
      },
    ]);
    expect(likelyToRepeat(rows.slice(1), NOW)).toEqual([]);
  });

  it('finds a yearly bill from two payments', () => {
    const rows = [spend('Insurance', at(2025, 12, 16), 8000), spend('Insurance', at(2026, 12, 16), 8613)];
    expect(likelyToRepeat(rows, NOW)).toMatchObject([
      { cadence: 'yearly', nextPeriod: '2027-12', count: 2 },
    ]);
  });

  it('does not take one payment, weekly shops or uneven amounts for a pattern', () => {
    expect(likelyToRepeat([spend('ATM AMC', at(2026, 12, 1), 236)], NOW)).toEqual([]);
    const weekly = Array.from({ length: 8 }, (_, week) =>
      spend('Groceries', at(2026, 11, 1) + week * 7 * 86_400_000, 500),
    );
    expect(likelyToRepeat(weekly, NOW)).toEqual([]);
    const uneven = [
      spend('Power', at(2026, 10, 5), 500),
      spend('Power', at(2026, 11, 5), 1500),
      spend('Power', at(2026, 12, 5), 700),
    ];
    expect(likelyToRepeat(uneven, NOW)).toEqual([]);
  });

  it('drops a series that has stopped', () => {
    const rows = [
      spend('Gym', at(2026, 7, 1), 900),
      spend('Gym', at(2026, 8, 1), 900),
      spend('Gym', at(2026, 9, 1), 900),
    ];
    expect(likelyToRepeat(rows, NOW)).toEqual([]);
  });
});
