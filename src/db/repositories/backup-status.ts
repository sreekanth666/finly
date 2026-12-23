/**
 * How much is on this phone, and how much of it no backup has seen.
 */

import { and, count, gt, isNull } from 'drizzle-orm';

import { db, type DbLike } from '../client';
import { accounts, categories, expenses, rules } from '../schema';

export type BackupCounts = {
  totals: { expenses: number; accounts: number; categories: number; rules: number };
  /** Added since the last backup; everything when there has never been one. */
  unsaved: { expenses: number; accounts: number };
};

export function backupCounts(since: number | null, database: DbLike = db): BackupCounts {
  const counted = (
    table: typeof expenses | typeof accounts | typeof categories | typeof rules,
    after: number | null = null,
  ): number =>
    database
      .select({ n: count() })
      .from(table)
      .where(and(isNull(table.deletedAt), after === null ? undefined : gt(table.createdAt, after)))
      .get()?.n ?? 0;

  return {
    totals: {
      expenses: counted(expenses),
      accounts: counted(accounts),
      categories: counted(categories),
      rules: counted(rules),
    },
    unsaved: { expenses: counted(expenses, since), accounts: counted(accounts, since) },
  };
}
