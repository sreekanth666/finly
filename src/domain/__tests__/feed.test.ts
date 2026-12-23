import { feedRowOffsets, flattenGroups, groupByLocalDay, type FeedRow } from '@/domain/feed';
import { rupees } from '@/domain/money';

const at = (year: number, month1: number, day: number, hour = 12, minute = 0): number =>
  new Date(year, month1 - 1, day, hour, minute).getTime();

const NOW = at(2026, 8, 26, 18, 0);

const expense = (id: string, occurredAt: number) => ({ id, occurredAt });

describe('groupByLocalDay', () => {
  it('groups by local calendar day and labels each group', () => {
    const groups = groupByLocalDay(
      [
        expense('a', at(2026, 8, 26, 11)),
        expense('b', at(2026, 8, 26, 9)),
        expense('c', at(2026, 8, 25, 20)),
        expense('d', at(2026, 8, 24, 8)),
      ],
      NOW,
    );

    expect(groups.map((group) => [group.key, group.label, group.items.length])).toEqual([
      ['2026-08-26', 'Today', 2],
      ['2026-08-25', 'Yesterday', 1],
      ['2026-08-24', 'Mon, 24 Aug', 1],
    ]);
  });

  it('preserves the order the query returned, rather than re-sorting', () => {
    const groups = groupByLocalDay(
      [expense('a', at(2026, 8, 26, 11)), expense('b', at(2026, 8, 26, 9))],
      NOW,
    );
    expect(groups[0]!.items.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('keeps a day together across its midnight boundaries', () => {
    const groups = groupByLocalDay(
      [expense('late', at(2026, 8, 25, 23, 59)), expense('early', at(2026, 8, 25, 0, 1))],
      NOW,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]!.key).toBe('2026-08-25');
  });

  it('separates the same clock time on two different days', () => {
    const groups = groupByLocalDay(
      [expense('a', at(2026, 8, 25, 23, 59)), expense('b', at(2026, 8, 26, 0, 1))],
      NOW,
    );
    expect(groups.map((group) => group.key)).toEqual(['2026-08-25', '2026-08-26']);
  });

  it('takes the newest instant in a group as the group instant', () => {
    const groups = groupByLocalDay(
      [expense('a', at(2026, 8, 26, 9)), expense('b', at(2026, 8, 26, 11))],
      NOW,
    );
    expect(groups[0]!.occurredAt).toBe(at(2026, 8, 26, 11));
  });

  it('handles an empty feed', () => {
    expect(groupByLocalDay([], NOW)).toEqual([]);
  });
});

describe('flattenGroups', () => {
  it('emits one header per day followed by its rows', () => {
    const groups = groupByLocalDay(
      [
        expense('a', at(2026, 8, 26, 11)),
        expense('b', at(2026, 8, 26, 9)),
        expense('c', at(2026, 8, 25, 20)),
      ],
      NOW,
    );

    expect(flattenGroups(groups).map((row) => `${row.type}:${row.key}`)).toEqual([
      'header:h:2026-08-26',
      'row:a',
      'row:b',
      'header:h:2026-08-25',
      'row:c',
    ]);
  });

  it('gives every row a key distinct from every header key', () => {
    const rows = flattenGroups(groupByLocalDay([expense('a', at(2026, 8, 26))], NOW));
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });
});

describe('day totals and corners', () => {
  const spend = (id: string, occurredAt: number, major: number) => ({
    id,
    occurredAt,
    effectiveMinor: rupees(major),
  });
  const groups = () =>
    groupByLocalDay(
      [
        spend('a', at(2026, 8, 26, 11), 510),
        spend('b', at(2026, 8, 26, 10), 2410),
        spend('c', at(2026, 8, 26, 9), 236),
        spend('d', at(2026, 8, 25, 9), 7300),
      ],
      NOW,
    );

  it('totals each day onto its header', () => {
    const totals = flattenGroups(groups()).flatMap((row) =>
      row.type === 'header' ? [row.totalMinor] : [],
    );
    expect(totals).toEqual([rupees(3156), rupees(7300)]);
  });

  it('marks the first and last row of each day', () => {
    const flags = flattenGroups(groups()).flatMap((row) =>
      row.type === 'row' ? [[row.key, row.isFirst, row.isLast]] : [],
    );
    expect(flags).toEqual([
      ['a', true, false],
      ['b', false, false],
      ['c', false, true],
      ['d', true, true],
    ]);
  });

  it('leaves a day that was cut off open at the bottom', () => {
    const [first] = groups();
    const rows = flattenGroups([{ ...first!, isComplete: false }]);
    expect(rows.every((row) => row.type === 'header' || !row.isLast)).toBe(true);
  });
});

describe('feedRowOffsets', () => {
  const HEIGHTS = { header: 36, row: 60 };
  const header = (key: string): FeedRow<never> => ({
    type: 'header',
    key,
    label: key,
    totalMinor: rupees(0),
  });
  const row = (key: string): FeedRow<{ id: string }> => ({
    type: 'row',
    key,
    item: { id: key },
    isFirst: false,
    isLast: false,
  });

  /** What getItemLayout used to do on every call, kept here as the reference. */
  const loopOffset = (rows: readonly FeedRow<unknown>[], index: number): number => {
    let offset = 0;
    for (let cursor = 0; cursor < index; cursor += 1) {
      offset += rows[cursor]?.type === 'header' ? HEIGHTS.header : HEIGHTS.row;
    }
    return offset;
  };

  it('gives the top of each row, then the total height', () => {
    const rows = [header('a'), row('1'), row('2'), header('b'), row('3')];
    expect(feedRowOffsets(rows, HEIGHTS)).toEqual([0, 36, 96, 156, 192, 252]);
  });

  it('is just the zero offset for an empty feed', () => {
    expect(feedRowOffsets([], HEIGHTS)).toEqual([0]);
  });

  it('matches the per-row loop over a long mixed feed', () => {
    const rows: FeedRow<unknown>[] = Array.from({ length: 500 }, (_, index) =>
      index % 7 === 0 || index % 11 === 0 ? header(`h${index}`) : row(`r${index}`),
    );
    const offsets = feedRowOffsets(rows, HEIGHTS);

    expect(offsets).toHaveLength(rows.length + 1);
    for (let index = 0; index <= rows.length; index += 1) {
      expect(offsets[index]).toBe(loopOffset(rows, index));
    }
  });
});
