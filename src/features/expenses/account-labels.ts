import type { AccountType } from '@/db/schema';
import { ACCOUNT_TYPE_LABELS } from '@/features/accounts/presentation';

export type LabelledAccount = {
  id: string;
  name: string;
  type: AccountType;
  last4: string | null;
};

const key = (name: string) => name.trim().toLowerCase();

/**
 * 1, 2, 3… for entries that read exactly alike, in the order given, and null for
 * the rest: the last resort once the words have run out.
 */
export function numberAlike(texts: readonly string[]): (number | null)[] {
  const totals = new Map<string, number>();
  for (const text of texts) totals.set(key(text), (totals.get(key(text)) ?? 0) + 1);

  const seen = new Map<string, number>();
  return texts.map((text) => {
    if (totals.get(key(text)) === 1) return null;
    const next = (seen.get(key(text)) ?? 0) + 1;
    seen.set(key(text), next);
    return next;
  });
}

/**
 * What to call each account where only a name fits. One that shares its name
 * also gets the last four digits, or its type where there are none, and a
 * number if that still leaves two alike.
 */
export function accountLabels(accounts: readonly LabelledAccount[]): Map<string, string> {
  const uses = new Map<string, number>();
  for (const { name } of accounts) uses.set(key(name), (uses.get(key(name)) ?? 0) + 1);

  const labels = accounts.map(({ name, type, last4 }) => {
    if (uses.get(key(name)) === 1) return name;
    return last4 ? `${name} ••${last4}` : `${name} · ${ACCOUNT_TYPE_LABELS[type]}`;
  });
  const numbers = numberAlike(labels);

  return new Map(
    accounts.map(({ id }, index) => {
      const number = numbers[index];
      return [id, number == null ? labels[index]! : `${labels[index]} (${number})`];
    }),
  );
}
