import { lineWeights, toMonthGlance } from '@/domain/glance';
import { asMinor, rupees, ZERO_MINOR } from '@/domain/money';

const glance = (spent: number, budget: number, carryOver = 0) =>
  toMonthGlance({
    spent: rupees(spent),
    budget: rupees(budget),
    carryOver: rupees(carryOver),
  });

const ofMinor = (spent: number, budget: number) =>
  toMonthGlance({ spent: asMinor(spent), budget: asMinor(budget), carryOver: ZERO_MINOR });

describe('toMonthGlance', () => {
  it('is empty and healthy before anything is spent', () => {
    expect(glance(0, 25000)).toMatchObject({ percent: 0, fill: 0, tone: 'healthy' });
  });

  it('rounds the percentage down, so it never claims more than was spent', () => {
    expect(glance(18725, 25000)).toMatchObject({ percent: 74, fill: 0.749 });
    // 99.996% is not yet the whole budget.
    expect(ofMinor(99_996, 100_000).percent).toBe(99);
  });

  it('does not lose a point to floating point', () => {
    // 0.29 * 100 is 28.999999999999996 — a naive floor reads 28.
    expect(ofMinor(29, 100).percent).toBe(29);
    expect(ofMinor(57, 100).percent).toBe(57);
  });

  it('shares its bands with card utilisation', () => {
    expect(glance(5999, 10000).tone).toBe('healthy');
    expect(glance(6000, 10000).tone).toBe('high');
    expect(glance(8499, 10000).tone).toBe('high');
    expect(glance(8500, 10000).tone).toBe('critical');
  });

  it('is critical, not over, at exactly the budget', () => {
    expect(glance(25000, 25000)).toMatchObject({ percent: 100, fill: 1, tone: 'critical' });
  });

  it('reports the real percentage past the budget with the line full', () => {
    expect(glance(28000, 25000)).toMatchObject({ percent: 112, fill: 1, tone: 'over' });
  });

  it('measures this month against the whole budget, and keeps what was carried in apart', () => {
    // 3,255 beside "82% of 15,000" is what a user reported as wrong.
    expect(glance(3255, 15000, 9046.8)).toMatchObject({
      spent: rupees(3255),
      percent: 21,
      tone: 'healthy',
      carried: { remaining: rupees(2698.2), isLow: true },
    });
  });

  it('says nothing about carry-over when there was none', () => {
    expect(glance(3255, 15000).carried).toBeNull();
  });

  it('knows when carry-over has left nothing, or less than nothing', () => {
    expect(glance(0, 15000, 15000).carried).toEqual({ remaining: 0, isLow: true });
    expect(glance(1200, 15000, 15000)).toMatchObject({
      percent: 8,
      carried: { remaining: rupees(-1200), isLow: true },
    });
  });

  it('is not low while there is plenty left after carry-over', () => {
    expect(glance(1000, 15000, 500).carried).toEqual({ remaining: rupees(13500), isLow: false });
  });

  it('has no percentage when there is no budget and money went out', () => {
    expect(glance(1200, 0)).toMatchObject({ percent: null, fill: 1, tone: 'over' });
  });

  it('is empty when there is no budget and nothing was spent', () => {
    expect(glance(0, 0)).toMatchObject({ percent: 0, fill: 0, tone: 'healthy' });
  });

  it('carries the figures it was given through untouched', () => {
    expect(glance(18725, 25000)).toMatchObject({
      spent: rupees(18725),
      budget: rupees(25000),
    });
  });
});

describe('lineWeights', () => {
  it('splits the line in whole numbers, which is all the widget renderer reads', () => {
    expect(lineWeights(0.2)).toEqual({ used: 200, rest: 800 });
    expect(lineWeights(0.749)).toEqual({ used: 749, rest: 251 });
  });

  it('is empty at nothing and full at the whole budget', () => {
    expect(lineWeights(0)).toEqual({ used: 0, rest: 1000 });
    expect(lineWeights(1)).toEqual({ used: 1000, rest: 0 });
  });

  it('never rounds a little spending to none, or a little left to none', () => {
    expect(lineWeights(0.0001)).toEqual({ used: 1, rest: 999 });
    expect(lineWeights(0.9999)).toEqual({ used: 999, rest: 1 });
  });
});
