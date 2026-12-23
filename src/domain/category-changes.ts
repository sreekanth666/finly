/** Which categories moved most against another month. */

import { asMinor, type Minor } from './money';

export type CategoryTotal = { id: string; amountMinor: Minor };

export type CategoryChange<T extends CategoryTotal> = {
  /** The current month's row, or last month's for a category with nothing yet. */
  category: T;
  nowMinor: Minor;
  previousMinor: Minor;
  /** Now less before: negative is less spent. */
  deltaMinor: Minor;
};

/**
 * The biggest movers either way, largest first. Empty when the previous month
 * has nothing at all, because then every category is only "new".
 */
export function categoryChanges<T extends CategoryTotal>(
  current: readonly T[],
  previous: readonly T[],
  limit = 3,
): CategoryChange<T>[] {
  if (previous.every((row) => row.amountMinor === 0)) return [];

  const now = new Map(current.map((row) => [row.id, row]));
  const before = new Map(previous.map((row) => [row.id, row]));

  return [...new Set([...now.keys(), ...before.keys()])]
    .map((id) => {
      const nowMinor = now.get(id)?.amountMinor ?? asMinor(0);
      const previousMinor = before.get(id)?.amountMinor ?? asMinor(0);
      return {
        category: (now.get(id) ?? before.get(id))!,
        nowMinor,
        previousMinor,
        deltaMinor: asMinor(nowMinor - previousMinor),
      };
    })
    .filter((change) => change.deltaMinor !== 0)
    .sort((a, b) => Math.abs(b.deltaMinor) - Math.abs(a.deltaMinor))
    .slice(0, limit);
}
