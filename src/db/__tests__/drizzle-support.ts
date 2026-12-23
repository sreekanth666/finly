/**
 * Runs the real repositories under jest.
 *
 * expo-sqlite is native, but drizzle only asks its client for `prepareSync`, so
 * a few lines over `node:sqlite` give the repositories a database. A test mocks
 * `@/db/client` and passes this handle to them.
 */

import type { DatabaseSync, SQLValue } from 'node:sqlite';

import { drizzle } from 'drizzle-orm/expo-sqlite/driver';

import type { DbLike } from '../client';

export function drizzleOver(database: DatabaseSync): DbLike {
  const client = {
    prepareSync: (sql: string) => ({
      executeSync(params: SQLValue[]) {
        const statement = database.prepare(sql);
        if (/^\s*(select|with)\b/i.test(sql)) {
          const rows = statement.all(...params);
          return { changes: 0, lastInsertRowId: 0, getAllSync: () => rows, getFirstSync: () => rows[0] };
        }
        const { changes, lastInsertRowid } = statement.run(...params);
        return { changes, lastInsertRowId: lastInsertRowid };
      },
      executeForRawResultSync(params: SQLValue[]) {
        const statement = database.prepare(sql);
        statement.setReturnArrays(true);
        const rows = statement.all(...params);
        return { getAllSync: () => rows };
      },
    }),
  };
  return drizzle(client as never) as unknown as DbLike;
}
