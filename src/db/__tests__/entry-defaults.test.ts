/**
 * What the New expense form opens with. An account that has since been archived
 * or deleted must not be preselected, or it is saved to without being chosen.
 */

import type { DatabaseSync } from 'node:sqlite';

import { lastUsedAccountId } from '../repositories/expenses';
import { drizzleOver } from './drizzle-support';
import { insertExpense, NOW, openMigratedDatabase, seedCatalogue } from './support';

jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/db/live', () => ({ withSuppressedInvalidation: async () => undefined }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));

let sqlite: DatabaseSync;
let database: ReturnType<typeof drizzleOver>;

beforeEach(() => {
  sqlite = openMigratedDatabase();
  seedCatalogue(sqlite);
  sqlite.exec(
    `insert into accounts (id,name,type,color_token,sort_order,is_archived,created_at,updated_at)
     values ('a-bank','SBI','bank','accent',1,0,${NOW},${NOW})`,
  );
  database = drizzleOver(sqlite);
  /* An older expense on a live account, which must never be fallen back to. */
  insertExpense(sqlite, { id: 'old', period: '2026-10', amountMinor: 100, accountId: 'a-bank', createdAt: NOW - 1 });
  insertExpense(sqlite, { id: 'new', period: '2026-10', amountMinor: 100, accountId: 'a-card', createdAt: NOW });
});

afterEach(() => sqlite.close());

it('offers the account the last expense was paid from', () => {
  expect(lastUsedAccountId(database)).toBe('a-card');
});

it('offers none when that account is archived', () => {
  sqlite.exec(`update accounts set is_archived = 1 where id = 'a-card'`);
  expect(lastUsedAccountId(database)).toBeNull();
});

it('offers none when that account is deleted', () => {
  sqlite.exec(`update accounts set deleted_at = ${NOW} where id = 'a-card'`);
  expect(lastUsedAccountId(database)).toBeNull();
});

it('offers none when the last expense named no account', () => {
  insertExpense(sqlite, { id: 'cash', period: '2026-10', amountMinor: 100, accountId: null, createdAt: NOW + 1 });
  expect(lastUsedAccountId(database)).toBeNull();
});
