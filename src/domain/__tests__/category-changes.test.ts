import { categoryChanges } from '@/domain/category-changes';
import { rupees } from '@/domain/money';

const row = (id: string, amount: number) => ({ id, amountMinor: rupees(amount) });

describe('categoryChanges', () => {
  it('lists the biggest movers either way, including those with nothing now', () => {
    const changes = categoryChanges(
      [row('food', 757), row('transport', 510), row('bills', 900)],
      [row('food', 1980), row('transport', 1020), row('movies', 528), row('bills', 900)],
    );
    expect(changes.map((c) => [c.category.id, c.nowMinor, c.previousMinor, c.deltaMinor])).toEqual([
      ['food', rupees(757), rupees(1980), rupees(-1223)],
      ['movies', 0, rupees(528), rupees(-528)],
      ['transport', rupees(510), rupees(1020), rupees(-510)],
    ]);
  });

  it('is empty with nothing to compare against', () => {
    expect(categoryChanges([row('food', 10)], [])).toEqual([]);
  });
});
