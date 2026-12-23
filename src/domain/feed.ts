/**
 * Grouping the transaction feed into days.
 *
 * Done in JavaScript rather than in SQL on purpose. SQLite can group by
 * `date(occurred_at / 1000, 'unixepoch', 'localtime')`, but 'localtime' reads
 * the OS zone through the platform's C library — which is not reliably the same
 * zone JavaScript sees on a React Native device — and wrapping the column in a
 * function defeats `idx_expenses_occurred` on the way past. One local-time
 * authority (domain/period.ts) is worth more than the grouping being free.
 */

import { asMinor, type Minor } from './money';
import { dayKey, formatDayLabel } from './period';

export type DayGroup<T> = {
  /** 'YYYY-MM-DD' in local time. Stable across re-renders, so it is the list key. */
  key: string;
  /** 'Today' | 'Yesterday' | 'Sun, 24 Aug' */
  label: string;
  /** The newest instant in the group, for ordering. */
  occurredAt: number;
  items: T[];
  /** The day's effective spend, in and out of the budget alike. */
  totalMinor: Minor;
  /**
   * False when the list was cut mid-day, so the last row loaded is not the
   * day's last and must not be drawn as one.
   */
  isComplete: boolean;
};

/**
 * @param items newest first, as the query returns them. Order is preserved
 * inside each group rather than re-sorted, so the caller's ORDER BY stays the
 * single source of truth for what "newest" means when two rows share a moment.
 */
export function groupByLocalDay<T extends { occurredAt: number; effectiveMinor?: Minor }>(
  items: readonly T[],
  now: number = Date.now(),
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  const byKey = new Map<string, DayGroup<T>>();

  for (const item of items) {
    const key = dayKey(item.occurredAt);
    const existing = byKey.get(key);

    if (existing === undefined) {
      const group: DayGroup<T> = {
        key,
        label: formatDayLabel(item.occurredAt, now),
        occurredAt: item.occurredAt,
        items: [item],
        totalMinor: item.effectiveMinor ?? asMinor(0),
        isComplete: true,
      };
      byKey.set(key, group);
      groups.push(group);
      continue;
    }

    existing.items.push(item);
    existing.totalMinor = asMinor(existing.totalMinor + (item.effectiveMinor ?? 0));
    if (item.occurredAt > existing.occurredAt) existing.occurredAt = item.occurredAt;
  }

  return groups;
}

export type FeedRow<T> =
  | { type: 'header'; key: string; label: string; totalMinor: Minor }
  /* first and last within the day, for rounding the day card's corners. */
  | { type: 'row'; key: string; item: T; isFirst: boolean; isLast: boolean };

/**
 * Flattens the groups into one list of fixed-height rows.
 *
 * A FlatList of variable-height day groups cannot supply `getItemLayout`, which
 * is what leaves blank space behind during a fast scroll. One level of
 * uniformly-sized items can, so the feed stays smooth past a couple of thousand
 * expenses.
 */
export function flattenGroups<T extends { id: string }>(
  groups: readonly DayGroup<T>[],
): FeedRow<T>[] {
  const rows: FeedRow<T>[] = [];

  for (const group of groups) {
    rows.push({
      type: 'header',
      key: `h:${group.key}`,
      label: group.label,
      totalMinor: group.totalMinor,
    });
    group.items.forEach((item, index) => {
      rows.push({
        type: 'row',
        key: item.id,
        item,
        isFirst: index === 0,
        isLast: group.isComplete && index === group.items.length - 1,
      });
    });
  }

  return rows;
}

/**
 * Where each flattened row starts, plus the feed's total height at the end.
 *
 * `getItemLayout` is called for every row FlatList lays out and again on every
 * scroll-to, so summing the rows above on each call made layout quadratic in
 * the feed's length. Computed once per `rows`, each call is a lookup.
 */
export function feedRowOffsets(
  rows: readonly FeedRow<unknown>[],
  heights: { header: number; row: number },
): number[] {
  const offsets = [0];
  let offset = 0;

  for (const row of rows) {
    offset += row.type === 'header' ? heights.header : heights.row;
    offsets.push(offset);
  }

  return offsets;
}
