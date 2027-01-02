/**
 * The queries the redesigned screens read, run through the real repositories
 * and hooks. `useDbQuery` is replaced by a plain call of its read, so what is
 * tested is what a screen gets.
 */

import type { DatabaseSync } from 'node:sqlite';

import { useAccountsOverview, useCard } from '@/features/accounts/hooks';
import { useBudgetSummary } from '@/features/budget/hooks';
import { useInbox, useReviewSummary } from '@/features/capture/hooks';
import { useBackupStatus } from '@/features/data-transfer/hooks';
import { buildBackup, restoreBackup, validateBackup } from '@/features/data-transfer/backup';
import { useExpenseFeed } from '@/features/expenses/hooks';
import { useInsightsMore, useInsightsTop } from '@/features/insights/hooks';
import { rupees } from '@/domain/money';

import { flushCarryOver, getCarryOverNotice, markCarryDirty, setCarryOverEnabled } from '../carry-over';
import { buildBudgetHistory, getBudget } from '../repositories/budgets';
import { createAccount, getAccount, updateAccount } from '../repositories/accounts';
import { captureStats, confirmCandidate, getCandidateDetail, undoConfirm } from '../repositories/captures';
import { sumExpenses, updateExpenseFields } from '../repositories/expenses';
import { listRules } from '../repositories/rules';
import { deleteSetting, getSetting, isCarryOverEnabled, setSetting } from '../repositories/settings';
import { drizzleOver } from './drizzle-support';
import { insertExpense, insertSettlement, openMigratedDatabase, seedCatalogue } from './support';

/* The one handle every repository defaults to; replaced per test. */
const mockClient: { db: unknown } = { db: null };
jest.mock('@/db/client', () => ({
  get db() {
    return mockClient.db;
  },
  sqlite: {},
}));
jest.mock('@/db/live', () => ({
  useDbQuery: (_key: string, _tables: unknown, read: (database: unknown) => unknown) => ({
    data: read(mockClient.db),
  }),
  withSuppressedInvalidation: async (task: () => unknown) => task(),
}));
jest.mock('@/features/clock/hooks', () => ({ useToday: () => '2026-12-23' }));
jest.mock('@/db/use-action', () => ({ useAction: (run: unknown) => ({ run }) }));
jest.mock('@/features/capture/ingest', () => ({}));
jest.mock('@/features/capture/presentation', () => ({}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const at = (month1: number, day: number, hour = 12): number =>
  new Date(2026, month1 - 1, day, hour).getTime();

const NOW = at(12, 23);

let sqlite: DatabaseSync;
let database: ReturnType<typeof drizzleOver>;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  sqlite = openMigratedDatabase();
  seedCatalogue(sqlite);
  database = drizzleOver(sqlite);
  mockClient.db = database;
});

afterEach(() => {
  sqlite.close();
  jest.useRealTimers();
});

let serial = 0;
function spend(
  month: number,
  day: number,
  major: number,
  extra: {
    item?: string;
    countsToBudget?: boolean;
    accountId?: string | null;
    year?: number;
    deleted?: boolean;
  } = {},
): string {
  const year = extra.year ?? 2026;
  return insertExpense(sqlite, {
    id: `e${(serial += 1)}`,
    period: `${year}-${String(month).padStart(2, '0')}`,
    occurredAt: new Date(year, month - 1, day, 12).getTime(),
    createdAt: new Date(year, month - 1, day, 12).getTime(),
    amountMinor: major * 100,
    ...extra,
  });
}

describe('updateExpenseFields', () => {
  it('changes only what it is given and marks the month when the budget flag moves', () => {
    const id = spend(11, 5, 100, { item: 'Laptop' });
    const read = () =>
      sqlite.prepare('select * from expenses where id = ?').get(id) as Record<string, unknown>;

    updateExpenseFields(id, { note: '  for work ' }, database);
    expect(read()).toMatchObject({ note: 'for work', item: 'Laptop', category_id: 'c-food' });
    expect(getSetting('carry_dirty_from', database)).toBeNull();

    updateExpenseFields(id, { categoryId: null, countsToBudget: false }, database);
    expect(read()).toMatchObject({ category_id: null, counts_to_budget: 0, note: 'for work' });
    expect(getSetting('carry_dirty_from', database)).toBe('2026-11');

    expect(() => updateExpenseFields('nope', { note: 'x' }, database)).toThrow();
  });
});

describe('payment due day', () => {
  const card = {
    name: 'One Card',
    type: 'credit_card' as const,
    creditLimitMinor: rupees(1000),
    colorToken: 'accent',
  };

  it('is kept for cards, survives an update that does not mention it, and is validated', () => {
    const id = createAccount({ ...card, paymentDueDay: 16 }, database);
    updateAccount(id, card, database);
    expect(getAccount(id, database)?.paymentDueDay).toBe(16);
    updateAccount(id, { ...card, paymentDueDay: null }, database);
    expect(getAccount(id, database)?.paymentDueDay).toBeNull();
    expect(() => updateAccount(id, { ...card, paymentDueDay: 32 }, database)).toThrow();

    updateAccount(id, { ...card, paymentDueDay: 5 }, database);
    updateAccount(id, { ...card, type: 'bank', paymentDueDay: 5 }, database);
    expect(getAccount(id, database)?.paymentDueDay).toBeNull();
  });

  it('round-trips through a backup, and is null from an older one', async () => {
    const backup = validateBackup(JSON.parse(JSON.stringify(buildBackup(database))));
    expect(backup.version).toBe(5);
    await restoreBackup(backup, database);
    expect(getAccount('a-card', database)?.paymentDueDay).toBe(18);

    const older = JSON.parse(JSON.stringify(backup)) as typeof backup;
    older.version = 4;
    for (const account of older.data.accounts) delete (account as Partial<typeof account>).paymentDueDay;
    await restoreBackup(validateBackup(older), database);
    expect(getAccount('a-card', database)?.paymentDueDay).toBeNull();
  });
});

describe('the feed', () => {
  it('totals a whole day even when the page stops inside it', () => {
    spend(12, 21, 510);
    spend(12, 21, 2410, { countsToBudget: false });
    const repaid = spend(12, 21, 236);
    insertSettlement(sqlite, 's1', repaid, 3600);
    spend(12, 21, 999, { deleted: true });

    const whole = useExpenseFeed({}, 10).data!.groups[0]!;
    const cut = useExpenseFeed({}, 2).data!.groups[0]!;

    expect(whole).toMatchObject({ totalMinor: rupees(3120), isComplete: true });
    expect(cut).toMatchObject({ totalMinor: rupees(3120), isComplete: false });
    expect(sumExpenses({ budgetScope: 'budget', period: '2026-12' }, database)).toEqual({
      count: 2,
      totalMinor: rupees(710),
    });
  });
});

describe('budget summary', () => {
  it('reads days, allowance, streak and totals', () => {
    spend(10, 5, 1270);
    spend(11, 5, 4923);
    spend(12, 5, 2576);
    spend(12, 6, 7300, { countsToBudget: false });

    const summary = useBudgetSummary('2026-12').data!;
    expect(summary).toMatchObject({
      spentMinor: rupees(2576),
      remainingMinor: rupees(2424),
      allowanceMinor: rupees(269),
      offBudgetMinor: rupees(7300),
      totalSpentMinor: rupees(9876),
      streakMonths: 2,
      usualSpendMinor: rupees(3096.5),
    });
    expect(summary.days).toMatchObject({ budgetDaysUsed: 16, dayDelta: 6 });
    expect(summary.recentMonths.map((m) => m.period)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(useBudgetSummary('2025-01').data!.spentMinor).toBe(0);
  });
});

describe('the carry-over switch', () => {
  /* 5,000 a month: October is over by 1,000 and November by 500 more. */
  beforeEach(() => {
    spend(10, 5, 6000);
    spend(11, 5, 5500);
    spend(12, 5, 2000);
    markCarryDirty('2026-10', database);
    flushCarryOver(database);
  });

  const carried = () => buildBudgetHistory(database).map((month) => month.carryOver);

  it('is on until it is turned off', () => {
    expect(isCarryOverEnabled(database)).toBe(true);
    expect(carried()).toEqual([0, rupees(1000), rupees(1500)]);
  });

  it('gives every month its whole budget when off, and puts it all back when on', () => {
    setCarryOverEnabled(false, database);
    expect(carried()).toEqual([0, 0, 0]);
    expect(useBudgetSummary('2026-12').data).toMatchObject({
      carryOverMinor: 0,
      remainingMinor: rupees(3000),
    });

    setCarryOverEnabled(true, database);
    expect(carried()).toEqual([0, rupees(1000), rupees(1500)]);
  });

  it('brings the snapshots along without announcing that past months changed', () => {
    setCarryOverEnabled(false, database);
    expect(getBudget('2026-11', database)?.carryOverMinor).toBe(0);
    expect(flushCarryOver(database)).toEqual([]);
    expect(getCarryOverNotice(database).periods).toEqual([]);

    setCarryOverEnabled(true, database);
    expect(getBudget('2026-12', database)?.carryOverMinor).toBe(rupees(1500));
    expect(getCarryOverNotice(database).periods).toEqual([]);
  });

  it('still announces a past month that an edit moved', () => {
    spend(10, 6, 300);
    markCarryDirty('2026-10', database);
    expect(flushCarryOver(database)).toEqual(['2026-11']);
    expect(getCarryOverNotice(database).periods).toEqual(['2026-11']);
  });

  it('survives a backup, and is on after restoring one from before it existed', async () => {
    setCarryOverEnabled(false, database);
    const backup = validateBackup(JSON.parse(JSON.stringify(buildBackup(database))));
    deleteSetting('carry_over_enabled', database);
    const older = validateBackup(JSON.parse(JSON.stringify(buildBackup(database))));

    await restoreBackup(backup, database);
    expect(isCarryOverEnabled(database)).toBe(false);
    await restoreBackup(older, database);
    expect(isCarryOverEnabled(database)).toBe(true);
  });
});

describe('insights', () => {
  beforeEach(() => {
    spend(11, 5, 1980, { item: 'Dinner' });
    spend(11, 28, 500, { item: 'Late' });
    spend(12, 1, 757, { item: 'Lunch' });
    spend(12, 20, 7300, { item: 'Computer', countsToBudget: false });
    spend(12, 21, 510, { item: 'Petrol', accountId: null });
    for (const month of [9, 10, 11]) spend(month, 3, 649, { item: 'Netflix' });
    spend(12, 3, 649, { item: 'Netflix' });
    spend(12, 4, 8000, { item: 'Gone', deleted: true });
    spend(12, 16, 8613, { item: 'Insurance', countsToBudget: false });
    spend(12, 16, 8000, { item: 'Insurance', countsToBudget: false, year: 2025 });
  });

  it('keeps budget and off-budget apart at the top', () => {
    const top = useInsightsTop('2026-12').data!;
    expect(top).toMatchObject({
      spentMinor: rupees(1916),
      offBudgetMinor: rupees(15913),
      totalMinor: rupees(17829),
      previousSpentMinor: rupees(3129),
    });
    expect(top.offBudgetItems.map((row) => row.item)).toEqual(['Insurance', 'Computer']);
    expect(top.categories.budget).toEqual([
      expect.objectContaining({ id: 'c-food', label: 'Food', amountMinor: rupees(1916) }),
    ]);
    expect(top.categoryChanges[0]).toMatchObject({ deltaMinor: rupees(-1213) });
    expect(top.comparison.direction).toBe('less');
    expect(top.paceMinor).not.toBeNull();
    /* A past month is compared whole with whole. */
    expect(useInsightsTop('2026-11').data!.comparison.direction).toBe('more');
  });

  it('waits until asked, then reads the rest', () => {
    expect(useInsightsMore('2026-12', false).data).toBeNull();

    const more = useInsightsMore('2026-12').data!;
    expect(more.biggest.scope).toBe('week');
    expect(more.biggest.items.map((row) => row.item)).toEqual(['Computer', 'Petrol']);
    expect(more.mostOften[0]).toMatchObject({ item: 'Netflix', count: 4, since: at(9, 3) });
    expect(more.paidFrom.map((row) => [row.name, row.amountMinor])).toEqual([
      ['HDFC', rupees(17319)],
      [null, rupees(510)],
    ]);
    expect(more.repeats.map((row) => [row.item, row.cadence])).toEqual([
      ['Netflix', 'monthly'],
      ['Insurance', 'yearly'],
    ]);

    const past = useInsightsMore('2026-11').data!;
    expect(past.biggest.scope).toBe('month');
    expect(past.repeats).toEqual([]);
  });
});

describe('accounts', () => {
  it('sorts cards by their next date and lists the rest by kind', () => {
    createAccount(
      { name: 'TATA', type: 'credit_card', creditLimitMinor: rupees(1), statementDay: 12, paymentDueDay: 30, colorToken: 'accent' },
      database,
    );
    createAccount({ name: 'Savings', type: 'bank', colorToken: 'accent' }, database);
    createAccount({ name: 'Cash', type: 'cash', colorToken: 'accent' }, database);
    spend(12, 21, 500);
    spend(11, 1, 90);

    const overview = useAccountsOverview().data!;
    /* The seeded card: statement the 31st (8 days), due the 18th. TATA: due the 30th. */
    expect(overview.cards.map((c) => c.name)).toEqual(['TATA', 'HDFC']);
    expect(overview.banks.map((a) => a.name)).toEqual(['Savings']);
    expect(overview.cash.map((a) => a.name)).toEqual(['Cash']);

    const card = useCard('a-card').data!;
    expect(card.cycleExpenses.map((e) => e.amountMinor)).toEqual([rupees(500)]);
    expect(card.standing.cycleSpendMinor).toBe(rupees(500));
    expect(card.standing.schedule.daysToStatement).toBe(card.standing.daysToStatement);
  });
});

describe('backup status', () => {
  it('counts what no backup has seen', () => {
    spend(12, 1, 10);
    spend(12, 20, 10);
    expect(useBackupStatus().data).toMatchObject({
      state: 'never',
      unsaved: { expenses: 2, accounts: 1 },
      totals: { expenses: 2, accounts: 1, categories: 1, rules: 0 },
    });

    setSetting('last_export_at', String(at(12, 10)), database);
    expect(useBackupStatus().data).toMatchObject({ state: 'fresh', unsaved: { expenses: 1 } });
  });

  it('dates a restored phone from the file, which cannot know its own export', async () => {
    const backup = buildBackup(database);
    expect(backup.data.settings.some((row) => row.key === 'last_export_at')).toBe(false);
    await restoreBackup(backup, database);
    expect(useBackupStatus().data?.lastExportAt).toBe(NOW);

    /* Nor may the export before it, which the file does hold, win. */
    setSetting('last_export_at', String(at(6, 1)), database);
    await restoreBackup(buildBackup(database), database);
    expect(useBackupStatus().data?.lastExportAt).toBe(NOW);
  });
});

describe('the inbox', () => {
  const candidate = (id: string, amount: number, status = 'pending', confidence = 'high') => {
    sqlite.exec(
      `insert into captured_messages (id,source,body,posted_at,received_at,content_hash,created_at)
       values ('m-${id}','notification','x',${NOW},${NOW},'h-${id}',${NOW})`,
    );
    sqlite.exec(
      `insert into detected_transactions
         (id,message_id,kind,direction,amount_minor,currency,occurred_at,date_confidence,item,confidence,status,parser_version,created_at,updated_at)
       values ('${id}','m-${id}','transaction','debit',${amount * 100},'INR',${at(12, 21)},'exact','${id}','${confidence}','${status}',4,${NOW},${NOW})`,
    );
  };

  it('counts what can be added in one tap and flags a possible second copy', () => {
    candidate('a', 2900);
    candidate('b', 2410);
    candidate('c', 100, 'pending', 'medium');
    candidate('d', 5, 'dismissed');
    spend(12, 21, 2410, { item: 'Bike Service', accountId: null });

    const inbox = useInbox().data!;
    expect(inbox.ready).toEqual({ count: 1, totalMinor: rupees(2900) });
    expect(inbox.review.find((row) => row.id === 'b')?.sameAs?.item).toBe('Bike Service');
    expect(useReviewSummary().data).toEqual({
      count: 3,
      totalMinor: rupees(5410),
      readyCount: 1,
      readyTotalMinor: rupees(2900),
    });
    expect(captureStats(database).lastAlertAt).toBe(NOW);
  });

  it('does not take a foreign amount for the same number typed in', () => {
    candidate('a', 20);
    spend(12, 21, 20, { item: 'Tea', accountId: null });
    expect(getCandidateDetail('a', database)?.linkable).toHaveLength(1);

    sqlite.exec(`update detected_transactions set currency = 'USD' where id = 'a'`);
    expect(getCandidateDetail('a', database)?.linkable).toEqual([]);
    expect([...useInbox().data!.review, ...useInbox().data!.maybe].map((row) => row.sameAs)).toEqual([null]);
  });

  describe('undoing an add', () => {
    const confirm = (accountId: string) =>
      confirmCandidate(
        'a',
        {
          expense: {
            item: 'Swiggy',
            amountMinor: rupees(20),
            occurredAt: at(12, 21),
            categoryId: null,
            accountId,
            countsToBudget: true,
            note: null,
          },
          rememberAccount: true,
          rememberCategoryId: 'c-food',
          appliedRuleId: null,
        },
        database,
      );

    beforeEach(() => {
      candidate('a', 20);
      sqlite.exec(
        `update detected_transactions
         set instrument_type = 'card', instrument_tail = '4321', issuer = 'HDFC Bank', counterparty = 'Swiggy'
         where id = 'a'`,
      );
    });

    it('takes back the card number and the rule remembered with it', () => {
      const id = createAccount({ name: 'New', type: 'bank', colorToken: 'accent' }, database);
      confirm(id);
      expect(getAccount(id, database)).toMatchObject({ last4: '4321', issuer: 'HDFC Bank' });
      expect(listRules(database)).toHaveLength(1);

      undoConfirm('a', database);
      expect(getAccount(id, database)).toMatchObject({ last4: null, issuer: null });
      expect(listRules(database)).toEqual([]);
      expect(getCandidateDetail('a', database)?.status).toBe('pending');
    });

    it('leaves what the account already said', () => {
      const id = createAccount({ name: 'New', type: 'bank', last4: '9999', colorToken: 'accent' }, database);
      confirm(id);
      undoConfirm('a', database);
      expect(getAccount(id, database)).toMatchObject({ last4: '9999', issuer: null });
    });
  });
});
