import {
  buildCarryOverHistory,
  carryBreakdown,
  ownOverspend,
  type Period,
} from '@/domain/budget';
import { asMinor, rupees, sumMinor, type Minor } from '@/domain/money';

const period = (key: string, budget: number, spent: number): Period => ({
  period: key,
  budget: rupees(budget),
  spent: rupees(spent),
});

const shape = (result: { period: string; carryOver: Minor; available: Minor; remaining: Minor }) => ({
  period: result.period,
  carryOver: result.carryOver,
  available: result.available,
  remaining: result.remaining,
});

describe('buildCarryOverHistory', () => {
  it('reproduces the worked example in §4.4', () => {
    // Jan budget 5,000 spent 5,800 → over 800
    // Feb available 5,000 − 800 = 4,200, spent 4,600 → over 400
    // Mar available 5,000 − 400 = 4,600
    const history = buildCarryOverHistory([
      period('2026-01', 5000, 5800),
      period('2026-02', 5000, 4600),
      period('2026-03', 5000, 0),
    ]);

    expect(history.map(shape)).toEqual([
      { period: '2026-01', carryOver: rupees(0), available: rupees(5000), remaining: rupees(-800) },
      { period: '2026-02', carryOver: rupees(800), available: rupees(4200), remaining: rupees(-400) },
      { period: '2026-03', carryOver: rupees(400), available: rupees(4600), remaining: rupees(4600) },
    ]);
  });

  it('carries nothing in the first period ever recorded', () => {
    const [first] = buildCarryOverHistory([period('2026-01', 5000, 9999)]);
    expect(first!.carryOver).toBe(0);
    expect(first!.available).toBe(rupees(5000));
  });

  it('banks nothing when a month underspends (D2)', () => {
    const history = buildCarryOverHistory([
      period('2026-01', 5000, 1000),
      period('2026-02', 5000, 0),
    ]);
    // 4,000 left over in January buys nothing in February.
    expect(history[1]!.carryOver).toBe(0);
    expect(history[1]!.available).toBe(rupees(5000));
  });

  it('compounds, so two bad months in a row bite twice', () => {
    const history = buildCarryOverHistory([
      period('2026-01', 5000, 6000), // over 1,000
      period('2026-02', 5000, 5000), // available 4,000, over 1,000 again
      period('2026-03', 5000, 0), // available 4,000
    ]);

    expect(history.map((result) => result.carryOver)).toEqual([
      rupees(0),
      rupees(1000),
      rupees(1000),
    ]);
    expect(history[2]!.available).toBe(rupees(4000));
  });

  it('walks an empty month rather than skipping it', () => {
    // The hazard a sparse list creates: if February is dropped because nothing
    // was spent, January's overspend lands on March at full strength instead of
    // being absorbed by February's untouched budget.
    const dense = buildCarryOverHistory([
      period('2026-01', 5000, 6000),
      period('2026-02', 5000, 0),
      period('2026-03', 5000, 0),
    ]);
    const sparse = buildCarryOverHistory([period('2026-01', 5000, 6000), period('2026-03', 5000, 0)]);

    expect(dense[2]!.available).toBe(rupees(5000));
    expect(sparse[1]!.available).toBe(rupees(4000));
    expect(dense[2]!.available).not.toBe(sparse[1]!.available);
  });

  it('flags overspend only when the month actually went over', () => {
    const history = buildCarryOverHistory([
      period('2026-01', 5000, 5000),
      period('2026-02', 5000, 5001),
    ]);
    expect(history[0]!.isOverspent).toBe(false);
    expect(history[1]!.isOverspent).toBe(true);
  });

  it('stays exact in paise over a long run', () => {
    const months = Array.from({ length: 24 }, (_, index) =>
      period(`2026-${String((index % 12) + 1).padStart(2, '0')}`, 5000, 5000.1),
    );
    const history = buildCarryOverHistory(months);

    // 10 paise over, every month, compounding — and every figure a clean integer.
    expect(history[1]!.carryOver).toBe(asMinor(10));
    expect(history[2]!.carryOver).toBe(asMinor(20));
    expect(history.every((result) => Number.isInteger(result.carryOver))).toBe(true);
  });

  it('handles an empty history', () => {
    expect(buildCarryOverHistory([])).toEqual([]);
  });
});

describe('buildCarryOverHistory with carry-over off', () => {
  it('gives every month its whole budget', () => {
    const history = buildCarryOverHistory(
      [period('2026-01', 5000, 6000), period('2026-02', 5000, 5500), period('2026-03', 5000, 100)],
      { carriesOver: false },
    );
    expect(history.map((result) => result.carryOver)).toEqual([0, 0, 0]);
    expect(history.map((result) => result.remaining)).toEqual([
      rupees(-1000),
      rupees(-500),
      rupees(4900),
    ]);
    expect(history[1]!.isOverspent).toBe(true);
  });
});

describe('ownOverspend', () => {
  it('leaves out what was carried in', () => {
    const history = buildCarryOverHistory([
      period('2026-01', 5000, 6000),
      period('2026-02', 5000, 4500),
      period('2026-03', 5000, 5200),
    ]);
    // February ends over only because of January.
    expect(history[1]!.isOverspent).toBe(true);
    expect(history.map(ownOverspend)).toEqual([rupees(1000), 0, rupees(200)]);
  });
});

describe('carryBreakdown', () => {
  const sumsToCarry = (months: Period[], key: string) => {
    const history = buildCarryOverHistory(months);
    const rows = carryBreakdown(history, key);
    expect(sumMinor(rows.map((row) => row.changeMinor))).toBe(
      history.find((month) => month.period === key)!.carryOver,
    );
    return rows;
  };

  it('accounts for a run of overspent months to the paisa', () => {
    const rows = sumsToCarry(
      [
        period('2026-09', 15000, 15655.85),
        period('2026-10', 15000, 20530.41),
        period('2026-11', 15000, 16642.76),
        period('2026-12', 15000, 16217.78),
        period('2027-01', 15000, 3255),
      ],
      '2027-01',
    );
    expect(rows).toEqual([
      { period: '2026-09', changeMinor: 65585 },
      { period: '2026-10', changeMinor: 553041 },
      { period: '2026-11', changeMinor: 164276 },
      { period: '2026-12', changeMinor: 121778 },
    ]);
  });

  it('shows a month that made some of it up as a negative', () => {
    const rows = sumsToCarry(
      [period('2026-01', 5000, 8000), period('2026-02', 5000, 4000), period('2026-03', 5000, 0)],
      '2026-03',
    );
    expect(rows).toEqual([
      { period: '2026-01', changeMinor: rupees(3000) },
      { period: '2026-02', changeMinor: rupees(-1000) },
    ]);
  });

  it('starts after the last month that cleared the debt, and banks nothing', () => {
    const rows = sumsToCarry(
      [
        period('2026-01', 5000, 9000),
        period('2026-02', 5000, 0), // clears January with 1,000 to spare
        period('2026-03', 5000, 5300),
        period('2026-04', 5000, 0),
      ],
      '2026-04',
    );
    expect(rows).toEqual([{ period: '2026-03', changeMinor: rupees(300) }]);
  });

  it('leaves out a month that changed nothing', () => {
    const rows = sumsToCarry(
      [period('2026-01', 5000, 6000), period('2026-02', 5000, 5000), period('2026-03', 5000, 0)],
      '2026-03',
    );
    expect(rows.map((row) => row.period)).toEqual(['2026-01']);
  });

  it('is empty when nothing was carried, or the month is not on record', () => {
    const history = buildCarryOverHistory([period('2026-01', 5000, 9000)]);
    expect(carryBreakdown(history, '2026-01')).toEqual([]);
    expect(carryBreakdown(history, '2025-01')).toEqual([]);
  });
});
