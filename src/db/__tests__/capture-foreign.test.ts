/**
 * An alert in another currency (D17): its figure is not in minor units of the
 * app's currency, so nothing may be recorded from it without a typed amount.
 */

import type { DatabaseSync } from 'node:sqlite';

import { rupees } from '@/domain/money';

import { ValidationError } from '../errors';
import { recordCandidateAsCardPayment, settleCandidate } from '../repositories/captures';
import { drizzleOver } from './drizzle-support';
import { insertExpense, openMigratedDatabase, seedCatalogue } from './support';

jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const NOW = new Date(2026, 11, 20, 12).getTime();

let sqlite: DatabaseSync;
let database: ReturnType<typeof drizzleOver>;

beforeEach(() => {
  sqlite = openMigratedDatabase();
  seedCatalogue(sqlite);
  database = drizzleOver(sqlite);
  insertExpense(sqlite, { id: 'e1', period: '2026-12', amountMinor: 500000 });
});

afterEach(() => {
  sqlite.close();
});

function credit(currency: string): void {
  sqlite.exec(
    `insert into captured_messages (id,source,body,posted_at,received_at,content_hash,created_at)
     values ('m1','notification','x',${NOW},${NOW},'h1',${NOW})`,
  );
  sqlite.exec(
    `insert into detected_transactions
       (id,message_id,kind,direction,amount_minor,currency,occurred_at,date_confidence,item,confidence,status,parser_version,created_at,updated_at)
     values ('d1','m1','transaction','credit',1299,'${currency}',${NOW},'exact','Shop','high','pending',4,${NOW},${NOW})`,
  );
}

const stored = (table: 'settlements' | 'card_payments') =>
  sqlite.prepare(`select amount_minor as amount from ${table}`).all().map((row) => (row as { amount: number }).amount);

describe('money back in another currency', () => {
  it('is refused without a typed amount', () => {
    credit('USD');
    expect(() => settleCandidate('d1', 'e1', undefined, database)).toThrow(ValidationError);
    expect(stored('settlements')).toEqual([]);
  });

  it('stores the typed amount', () => {
    credit('USD');
    settleCandidate('d1', 'e1', rupees(1100), database);
    expect(stored('settlements')).toEqual([rupees(1100)]);
  });

  it('stores what was read in the app currency', () => {
    credit('INR');
    settleCandidate('d1', 'e1', undefined, database);
    expect(stored('settlements')).toEqual([1299]);
  });
});

describe('a card payment in another currency', () => {
  const record = (amountMinor?: ReturnType<typeof rupees>) =>
    recordCandidateAsCardPayment('d1', { cardId: 'a-card', fromAccountId: null, amountMinor }, database);

  it('is refused without a typed amount', () => {
    credit('USD');
    expect(() => record()).toThrow(ValidationError);
    expect(stored('card_payments')).toEqual([]);
  });

  it('stores the typed amount', () => {
    credit('USD');
    record(rupees(1100));
    expect(stored('card_payments')).toEqual([rupees(1100)]);
  });

  it('stores what was read in the app currency', () => {
    credit('INR');
    record();
    expect(stored('card_payments')).toEqual([1299]);
  });
});
