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
 * What to call each account where only a name fits. One that shares its name
 * also gets the last four digits, or its type where there are none.
 */
export function accountLabels(accounts: readonly LabelledAccount[]): Map<string, string> {
  const uses = new Map<string, number>();
  for (const { name } of accounts) uses.set(key(name), (uses.get(key(name)) ?? 0) + 1);

  return new Map(
    accounts.map(({ id, name, type, last4 }) => {
      if (uses.get(key(name)) === 1) return [id, name];
      return [id, last4 ? `${name} ••${last4}` : `${name} · ${ACCOUNT_TYPE_LABELS[type]}`];
    }),
  );
}
