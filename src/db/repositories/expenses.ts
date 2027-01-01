/**
 * Expenses — the table the whole app is about.
 *
 * Three things here are load-bearing:
 *
 * - `budget_period` is derived from `occurred_at` at write time (§4.2). Editing
 *   the date rewrites it, and marks **both** the old month and the new one as
 *   needing their carry-over snapshot recomputed.
 * - Soft delete, everywhere. Every read filters `deleted_at IS NULL` through one
 *   shared predicate so it cannot be forgotten in a single query.
 * - The settled total arrives from a grouped subquery joined once, never by
 *   loading an expense's child rows per row of a list.
 */

import { and, asc, count, desc, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';

import { asMinor, getActiveCurrency, type Minor } from '@/domain/money';
import { periodOf, type PeriodKey } from '@/domain/period';
import { summariseSettlements } from '@/domain/settlement';
import type { BudgetScope } from '@/domain/spend';

import { markCarryDirty, markCarryDirtyForMove } from '../carry-over';
import { db, type DbLike } from '../client';
import { NotFoundError, SettlementExceedsExpenseError, ValidationError } from '../errors';
import { newId } from '../id';
import {
  accounts,
  categories,
  expenses,
  settlements,
  type ExpenseRow,
  type ExpenseSource,
} from '../schema';
import { writeTransaction } from '../transaction';

const alive = isNull(expenses.deletedAt);

export type ExpenseInput = {
  occurredAt: number;
  amountMinor: Minor;
  item: string;
  note?: string | null;
  categoryId?: string | null;
  accountId?: string | null;
  countsToBudget: boolean;
  /**
   * Where it came from (D17). Written once, at creation — an edit never changes
   * where an expense came from, which is why `updateExpense` ignores both.
   */
  source?: ExpenseSource;
  /** The alert a detected expense was confirmed from, kept verbatim. */
  sourceText?: string | null;
};

export type ExpenseCategory = {
  id: string;
  name: string;
  icon: string;
  colorToken: string;
  chartTone: string;
};

export type ExpenseAccount = { id: string; name: string; colorToken: string };

export type ExpenseListItem = {
  id: string;
  occurredAt: number;
  budgetPeriod: PeriodKey;
  item: string;
  note: string | null;
  amountMinor: Minor;
  settledMinor: Minor;
  effectiveMinor: Minor;
  countsToBudget: boolean;
  category: ExpenseCategory | null;
  account: ExpenseAccount | null;
  source: ExpenseSource;
  sourceText: string | null;
};

export type ExpenseFilter = {
  period?: PeriodKey;
  categoryIds?: readonly string[];
  accountIds?: readonly string[];
  /** Matched against item and note, case-insensitively. */
  search?: string;
  /** One side of the counts-to-budget flag (D3). Absent means both. */
  budgetScope?: BudgetScope;
  /** A half-open stretch of time, narrower than a month: one day, one card cycle. */
  fromMs?: number;
  toMs?: number;
};

/* -------------------------------------------------------------------------- */
/* Reads                                                                        */
/* -------------------------------------------------------------------------- */

/** Settled totals per expense, as one grouped subquery to join against. */
const settledTotals = (database: DbLike) =>
  database
    .select({
      expenseId: settlements.expenseId,
      total: sql<number>`sum(${settlements.amountMinor})`.as('settled_total'),
    })
    .from(settlements)
    .where(isNull(settlements.deletedAt))
    .groupBy(settlements.expenseId)
    .as('settled');

function buildWhere(filter: ExpenseFilter) {
  const clauses = [alive];

  if (filter.period !== undefined) {
    clauses.push(eq(expenses.budgetPeriod, filter.period));
  }
  if (filter.categoryIds !== undefined && filter.categoryIds.length > 0) {
    clauses.push(inArray(expenses.categoryId, [...filter.categoryIds]));
  }
  if (filter.accountIds !== undefined && filter.accountIds.length > 0) {
    clauses.push(inArray(expenses.accountId, [...filter.accountIds]));
  }
  if (filter.budgetScope !== undefined) {
    clauses.push(eq(expenses.countsToBudget, filter.budgetScope === 'budget'));
  }

  if (filter.fromMs !== undefined) {
    clauses.push(gte(expenses.occurredAt, filter.fromMs));
  }
  if (filter.toMs !== undefined) {
    clauses.push(lt(expenses.occurredAt, filter.toMs));
  }

  const search = filter.search?.trim();
  if (search !== undefined && search.length > 0) {
    /*
     * LIKE will scan; at a few thousand rows that is about a millisecond, and
     * FTS5 is the answer if that ever stops being true.
     *
     * SQLite has no default escape character, so escaping the wildcards is only
     * half the job — without the ESCAPE clause a search for a literal '%' looks
     * for a backslash followed by '%' and finds nothing.
     */
    const pattern = `%${search.replace(/[%_\\]/g, (char) => `\\${char}`)}%`;
    clauses.push(
      or(
        sql`${expenses.item} like ${pattern} escape '\\'`,
        sql`${expenses.note} like ${pattern} escape '\\'`,
      )!,
    );
  }

  return and(...clauses);
}

const toListItem = (row: {
  expense: ExpenseRow;
  settled: number | null;
  category: ExpenseCategory | null;
  account: ExpenseAccount | null;
}): ExpenseListItem => {
  const settledMinor = asMinor(row.settled ?? 0);
  const { effectiveMinor } = summariseSettlements(row.expense.amountMinor, settledMinor);

  return {
    id: row.expense.id,
    occurredAt: row.expense.occurredAt,
    budgetPeriod: row.expense.budgetPeriod,
    item: row.expense.item,
    note: row.expense.note,
    amountMinor: row.expense.amountMinor,
    settledMinor,
    effectiveMinor,
    countsToBudget: row.expense.countsToBudget,
    category: row.category?.id == null ? null : row.category,
    account: row.account?.id == null ? null : row.account,
    source: row.expense.source,
    sourceText: row.expense.sourceText,
  };
};

const selection = (settled: ReturnType<typeof settledTotals>) => ({
  expense: expenses,
  settled: settled.total,
  category: {
    id: categories.id,
    name: categories.name,
    icon: categories.icon,
    colorToken: categories.colorToken,
    chartTone: categories.chartTone,
  },
  account: {
    id: accounts.id,
    name: accounts.name,
    colorToken: accounts.colorToken,
  },
});

export function listExpensePage(
  filter: ExpenseFilter,
  page: { limit: number; offset: number },
  database: DbLike = db,
): ExpenseListItem[] {
  const settled = settledTotals(database);

  return database
    .select(selection(settled))
    .from(expenses)
    .leftJoin(settled, eq(settled.expenseId, expenses.id))
    .leftJoin(categories, eq(categories.id, expenses.categoryId))
    .leftJoin(accounts, eq(accounts.id, expenses.accountId))
    .where(buildWhere(filter))
    .orderBy(desc(expenses.occurredAt), desc(expenses.createdAt))
    .limit(page.limit)
    .offset(page.offset)
    .all()
    .map(toListItem);
}

export const countExpenses = (filter: ExpenseFilter, database: DbLike = db): number =>
  database.select({ n: count() }).from(expenses).where(buildWhere(filter)).get()?.n ?? 0;

/** How many rows a filter matches and what they come to, settlements deducted. */
export function sumExpenses(
  filter: ExpenseFilter,
  database: DbLike = db,
): { count: number; totalMinor: Minor } {
  const settled = settledTotals(database);

  const row = database
    .select({
      n: sql<number>`count(*)`,
      total: sql<number>`coalesce(sum(max(0, ${expenses.amountMinor} - coalesce(${settled.total}, 0))), 0)`,
    })
    .from(expenses)
    .leftJoin(settled, eq(settled.expenseId, expenses.id))
    .where(buildWhere(filter))
    .get();

  return { count: row?.n ?? 0, totalMinor: asMinor(row?.total ?? 0) };
}

export type SpendRow = {
  id: string;
  item: string;
  occurredAt: number;
  budgetPeriod: PeriodKey;
  effectiveMinor: Minor;
  countsToBudget: boolean;
  categoryName: string | null;
  accountId: string | null;
  accountName: string | null;
  accountColorToken: string | null;
};

/**
 * Every expense of a run of months, in and out of the budget, with only the
 * columns Insights reads. It looks back two years, so no message text or notes.
 */
export function listSpendRows(from: PeriodKey, to: PeriodKey, database: DbLike = db): SpendRow[] {
  const settled = settledTotals(database);

  return database
    .select({
      id: expenses.id,
      item: expenses.item,
      occurredAt: expenses.occurredAt,
      budgetPeriod: expenses.budgetPeriod,
      effective: sql<number>`max(0, ${expenses.amountMinor} - coalesce(${settled.total}, 0))`,
      countsToBudget: expenses.countsToBudget,
      categoryName: categories.name,
      accountId: expenses.accountId,
      accountName: accounts.name,
      accountColorToken: accounts.colorToken,
    })
    .from(expenses)
    .leftJoin(settled, eq(settled.expenseId, expenses.id))
    .leftJoin(categories, eq(categories.id, expenses.categoryId))
    .leftJoin(accounts, eq(accounts.id, expenses.accountId))
    .where(
      and(alive, gte(expenses.budgetPeriod, from), sql`${expenses.budgetPeriod} <= ${to}`),
    )
    .all()
    .map(({ effective, ...row }) => ({ ...row, effectiveMinor: asMinor(effective) }));
}

export const listRecentExpenses = (limit: number, database: DbLike = db): ExpenseListItem[] =>
  listExpensePage({}, { limit, offset: 0 }, database);

export type ExpenseDetail = ExpenseListItem & {
  createdAt: number;
  updatedAt: number;
};

export function getExpenseDetail(id: string, database: DbLike = db): ExpenseDetail | null {
  const settled = settledTotals(database);

  const row = database
    .select(selection(settled))
    .from(expenses)
    .leftJoin(settled, eq(settled.expenseId, expenses.id))
    .leftJoin(categories, eq(categories.id, expenses.categoryId))
    .leftJoin(accounts, eq(accounts.id, expenses.accountId))
    .where(and(eq(expenses.id, id), alive))
    .get();

  if (row === undefined) return null;

  return {
    ...toListItem(row),
    createdAt: row.expense.createdAt,
    updatedAt: row.expense.updatedAt,
  };
}

/**
 * Distinct recent descriptions, most recent first — the §7.2 suggestions.
 *
 * Grouped rather than `SELECT DISTINCT … ORDER BY occurred_at`: that form orders
 * by a column outside the result set, which SQLite permits and answers with an
 * arbitrary row per group, so the suggestions were not actually the recent ones.
 * Ordering by `max(occurred_at)` asks the question that was meant.
 */
export const listRecentItems = (limit: number, database: DbLike = db): string[] =>
  database
    .select({ item: expenses.item, lastUsed: sql<number>`max(${expenses.occurredAt})` })
    .from(expenses)
    .where(alive)
    .groupBy(expenses.item)
    .orderBy(desc(sql`max(${expenses.occurredAt})`))
    .limit(limit)
    .all()
    .map((row) => row.item);

/** What the rules editor previews against, and what entry matches while typing. */
export const listMatchTargets = (
  limit: number,
  database: DbLike = db,
): { id: string; item: string; note: string }[] =>
  database
    .select({ id: expenses.id, item: expenses.item, note: expenses.note })
    .from(expenses)
    .where(alive)
    .orderBy(desc(expenses.occurredAt))
    .limit(limit)
    .all()
    .map((row) => ({ id: row.id, item: row.item, note: row.note ?? '' }));

/** Effective spend per period, for the carry-over walk and the trend chart. */
export function spentByPeriod(
  from: PeriodKey,
  to: PeriodKey,
  database: DbLike = db,
): Map<PeriodKey, Minor> {
  const settled = settledTotals(database);

  const rows = database
    .select({
      period: expenses.budgetPeriod,
      spent: sql<number>`sum(max(0, ${expenses.amountMinor} - coalesce(${settled.total}, 0)))`,
    })
    .from(expenses)
    .leftJoin(settled, eq(settled.expenseId, expenses.id))
    .where(
      and(
        alive,
        eq(expenses.countsToBudget, true),
        gte(expenses.budgetPeriod, from),
        // Period keys are zero-padded, so a string comparison is the calendar
        // comparison and the index on budget_period still applies.
        sql`${expenses.budgetPeriod} <= ${to}`,
      ),
    )
    .groupBy(expenses.budgetPeriod)
    .all();

  return new Map(rows.map((row) => [row.period, asMinor(row.spent ?? 0)]));
}

/**
 * Every budget-counting expense in the given months, one row each, with what it
 * still cost after settlements — the raw material for the home chart.
 *
 * Deliberately not grouped by day here. Grouping would mean SQLite's
 * 'localtime', which is not reliably the zone JavaScript sees (see
 * domain/feed.ts), so the rows come back and `cumulativeDailySpend` buckets them.
 * A month of expenses is a few hundred small rows.
 */
export function budgetSpendEntries(
  periods: readonly PeriodKey[],
  database: DbLike = db,
): { occurredAt: number; budgetPeriod: PeriodKey; effectiveMinor: Minor }[] {
  if (periods.length === 0) return [];

  const settled = settledTotals(database);

  return database
    .select({
      occurredAt: expenses.occurredAt,
      budgetPeriod: expenses.budgetPeriod,
      effective: sql<number>`max(0, ${expenses.amountMinor} - coalesce(${settled.total}, 0))`,
    })
    .from(expenses)
    .leftJoin(settled, eq(settled.expenseId, expenses.id))
    .where(
      and(alive, eq(expenses.countsToBudget, true), inArray(expenses.budgetPeriod, [...periods])),
    )
    .all()
    .map((row) => ({
      occurredAt: row.occurredAt,
      budgetPeriod: row.budgetPeriod,
      effectiveMinor: asMinor(row.effective),
    }));
}

/**
 * What a month spent that deliberately does not count toward the budget (D3) —
 * the laptop, not the groceries. Real spending, and worth seeing, but it is not
 * what the ring is measuring.
 */
export function offBudgetSpend(period: PeriodKey, database: DbLike = db): Minor {
  const settled = settledTotals(database);

  const row = database
    .select({
      spent: sql<number>`coalesce(sum(max(0, ${expenses.amountMinor} - coalesce(${settled.total}, 0))), 0)`,
    })
    .from(expenses)
    .leftJoin(settled, eq(settled.expenseId, expenses.id))
    .where(and(alive, eq(expenses.countsToBudget, false), eq(expenses.budgetPeriod, period)))
    .get();

  return asMinor(row?.spent ?? 0);
}

/**
 * Category ids, most-used first — §7.2's "chips, most-used first".
 *
 * Counted over recent expenses rather than all of history, so the order tracks
 * what someone is buying now rather than what they bought two years ago.
 */
export function categoriesByUse(limit: number, database: DbLike = db): string[] {
  return database
    .select({ categoryId: expenses.categoryId, uses: sql<number>`count(*)` })
    .from(expenses)
    .where(and(alive, sql`${expenses.categoryId} is not null`))
    .groupBy(expenses.categoryId)
    .orderBy(desc(sql`count(*)`))
    .limit(limit)
    .all()
    .map((row) => row.categoryId)
    .filter((id): id is string => id !== null);
}

export const earliestActivityPeriod = (database: DbLike = db): PeriodKey | null =>
  database
    .select({ period: expenses.budgetPeriod })
    .from(expenses)
    .where(alive)
    .orderBy(asc(expenses.budgetPeriod))
    .limit(1)
    .get()?.period ?? null;

/** Cycle spend for a card, over a half-open window. Utilisation ignores D3. */
export function cycleSpend(
  accountId: string,
  window: { startMs: number; endMs: number },
  database: DbLike = db,
): Minor {
  const settled = settledTotals(database);

  const row = database
    .select({
      spent: sql<number>`sum(max(0, ${expenses.amountMinor} - coalesce(${settled.total}, 0)))`,
    })
    .from(expenses)
    .leftJoin(settled, eq(settled.expenseId, expenses.id))
    .where(
      and(
        alive,
        eq(expenses.accountId, accountId),
        gte(expenses.occurredAt, window.startMs),
        lt(expenses.occurredAt, window.endMs),
      ),
    )
    .get();

  return asMinor(row?.spent ?? 0);
}

/**
 * Everything a card has spent since a moment — the spending half of what it
 * owes (D20). The same effective amount as `cycleSpend`, with no end: a card
 * owes for what it bought until that is paid, whichever cycle it fell in.
 */
export function cardSpendSince(accountId: string, since: number, database: DbLike = db): Minor {
  const settled = settledTotals(database);

  const row = database
    .select({
      spent: sql<number>`sum(max(0, ${expenses.amountMinor} - coalesce(${settled.total}, 0)))`,
    })
    .from(expenses)
    .leftJoin(settled, eq(settled.expenseId, expenses.id))
    .where(and(alive, eq(expenses.accountId, accountId), gte(expenses.occurredAt, since)))
    .get();

  return asMinor(row?.spent ?? 0);
}

/**
 * The account the last expense was paid from — the entry form's default (§7.2).
 * None if it has since been archived or deleted: filtering those out in the
 * query instead would quietly offer an older expense's account.
 */
export function lastUsedAccountId(database: DbLike = db): string | null {
  const last = database
    .select({
      accountId: accounts.id,
      isArchived: accounts.isArchived,
      deletedAt: accounts.deletedAt,
    })
    .from(expenses)
    .leftJoin(accounts, eq(accounts.id, expenses.accountId))
    .where(alive)
    .orderBy(desc(expenses.createdAt))
    .limit(1)
    .get();

  if (last === undefined || last.isArchived || last.deletedAt !== null) return null;
  return last.accountId;
}

/**
 * Whether anything was *entered* in `[startMs, endMs)` — by `created_at`, not
 * `occurred_at`. The daily reminder (D16) asks whether someone has logged
 * today, and backfilling yesterday's cab this morning counts as logging.
 */
export const hasExpenseCreatedBetween = (
  startMs: number,
  endMs: number,
  database: DbLike = db,
): boolean =>
  database
    .select({ id: expenses.id })
    .from(expenses)
    .where(and(alive, gte(expenses.createdAt, startMs), lt(expenses.createdAt, endMs)))
    .limit(1)
    .get() !== undefined;

/* -------------------------------------------------------------------------- */
/* Writes                                                                       */
/* -------------------------------------------------------------------------- */

function validate(input: ExpenseInput): void {
  if (input.item.trim().length === 0) {
    throw new ValidationError('item', 'An expense needs a description.');
  }
  if (input.amountMinor <= 0) {
    throw new ValidationError('amount', 'An expense needs an amount.');
  }
  if (!Number.isFinite(input.occurredAt)) {
    throw new ValidationError('date', 'That is not a valid date.');
  }
}

const normalise = (input: ExpenseInput) => {
  const note = input.note?.trim() ?? '';
  return {
    occurredAt: input.occurredAt,
    budgetPeriod: periodOf(input.occurredAt),
    amountMinor: input.amountMinor,
    item: input.item.trim(),
    note: note.length > 0 ? note : null,
    categoryId: input.categoryId ?? null,
    accountId: input.accountId ?? null,
    countsToBudget: input.countsToBudget,
  };
};

export function createExpense(input: ExpenseInput, database: DbLike = db): string {
  validate(input);

  const id = newId();
  const now = Date.now();
  const values = normalise(input);

  writeTransaction((tx) => {
    /* The row records what the amount was entered in, so a later currency
       change never rewrites history. */
    tx.insert(expenses)
      .values({
        id,
        ...values,
        currency: getActiveCurrency().code,
        source: input.source ?? 'manual',
        sourceText: input.sourceText ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    markCarryDirty(values.budgetPeriod, tx);
  }, database);

  return id;
}

export function updateExpense(id: string, input: ExpenseInput, database: DbLike = db): void {
  validate(input);

  const existing = database
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, id), alive))
    .get();
  if (existing === undefined) throw new NotFoundError('Expense', id);

  const values = normalise(input);

  writeTransaction((tx) => {
    /*
     * §5's rule is that settlements may never exceed the expense, and lowering
     * the amount can break it just as surely as adding a settlement can. Read
     * the settled total inside the same transaction that writes, for the same
     * reason addSettlement does.
     */
    const settled = tx
      .select({ total: sql<number>`coalesce(sum(${settlements.amountMinor}), 0)` })
      .from(settlements)
      .where(and(eq(settlements.expenseId, id), isNull(settlements.deletedAt)))
      .get();
    const settledMinor = asMinor(settled?.total ?? 0);

    if (values.amountMinor < settledMinor) {
      throw new SettlementExceedsExpenseError(settledMinor, 'lowering-below-settled');
    }

    tx.update(expenses)
      .set({ ...values, updatedAt: Date.now() })
      .where(eq(expenses.id, id))
      .run();

    /*
     * Moving the date takes spend out of one month and puts it in another, so
     * both are stale. Changing only the description changes no total, but
     * marking is cheap and a missed mark is a wrong number on the home screen —
     * so anything but a pure text edit marks.
     */
    if (
      existing.budgetPeriod !== values.budgetPeriod ||
      existing.amountMinor !== values.amountMinor ||
      existing.countsToBudget !== values.countsToBudget
    ) {
      markCarryDirtyForMove(existing.budgetPeriod, values.budgetPeriod, tx);
    }
  }, database);
}

/** The fields that can be changed where they are shown. Absent means unchanged. */
export type ExpenseFieldsPatch = {
  categoryId?: string | null;
  accountId?: string | null;
  countsToBudget?: boolean;
  note?: string | null;
};

/**
 * One field of an expense, without touching the rest. Amount, item and date are
 * left to `updateExpense`, so nothing here can fall below what was settled or
 * move the expense to another month.
 */
export function updateExpenseFields(
  id: string,
  patch: ExpenseFieldsPatch,
  database: DbLike = db,
): void {
  writeTransaction((tx) => {
    const existing = tx
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, id), alive))
      .get();
    if (existing === undefined) throw new NotFoundError('Expense', id);

    const note = patch.note === undefined ? undefined : patch.note?.trim() || null;

    tx.update(expenses)
      .set({
        ...(patch.categoryId === undefined ? {} : { categoryId: patch.categoryId }),
        ...(patch.accountId === undefined ? {} : { accountId: patch.accountId }),
        ...(patch.countsToBudget === undefined ? {} : { countsToBudget: patch.countsToBudget }),
        ...(note === undefined ? {} : { note }),
        updatedAt: Date.now(),
      })
      .where(eq(expenses.id, id))
      .run();

    if (patch.countsToBudget !== undefined && patch.countsToBudget !== existing.countsToBudget) {
      markCarryDirty(existing.budgetPeriod, tx);
    }
  }, database);
}

export function softDeleteExpense(id: string, database: DbLike = db): void {
  const existing = database.select().from(expenses).where(eq(expenses.id, id)).get();
  if (existing === undefined) throw new NotFoundError('Expense', id);

  writeTransaction((tx) => {
    tx.update(expenses).set({ deletedAt: Date.now(), updatedAt: Date.now() }).where(eq(expenses.id, id)).run();
    markCarryDirty(existing.budgetPeriod, tx);
  }, database);
}

/** The undo behind the swipe. Soft delete is what makes it free. */
export function restoreExpense(id: string, database: DbLike = db): void {
  const existing = database.select().from(expenses).where(eq(expenses.id, id)).get();
  if (existing === undefined) throw new NotFoundError('Expense', id);

  writeTransaction((tx) => {
    tx.update(expenses).set({ deletedAt: null, updatedAt: Date.now() }).where(eq(expenses.id, id)).run();
    markCarryDirty(existing.budgetPeriod, tx);
  }, database);
}

/**
 * Keeps a payment alert on an expense the user had already typed in (D17), when
 * they say the alert is that expense. Where the expense came from does not
 * change — it is still manual — and text already there is never replaced.
 */
export function attachSourceText(id: string, text: string, database: DbLike = db): void {
  database
    .update(expenses)
    .set({ sourceText: text, updatedAt: Date.now() })
    .where(and(eq(expenses.id, id), alive, isNull(expenses.sourceText)))
    .run();
}

/**
 * Expenses the user entered that a detected payment might be (D17): the same
 * amount, around the same day, not already claimed by another alert. The
 * caller narrows with `looksLikeManual`; this only keeps the scan small.
 */
export function listLinkableExpenses(
  amountMinor: Minor,
  aroundMs: number,
  database: DbLike = db,
): { id: string; item: string; amountMinor: Minor; occurredAt: number; accountId: string | null }[] {
  const DAY = 86_400_000;
  return database
    .select({
      id: expenses.id,
      item: expenses.item,
      amountMinor: expenses.amountMinor,
      occurredAt: expenses.occurredAt,
      accountId: expenses.accountId,
    })
    .from(expenses)
    .where(
      and(
        alive,
        eq(expenses.amountMinor, amountMinor),
        gte(expenses.occurredAt, aroundMs - DAY),
        lt(expenses.occurredAt, aroundMs + DAY),
        sql`not exists (select 1 from detected_transactions d where d.expense_id = ${expenses.id} and d.deleted_at is null)`,
      ),
    )
    .orderBy(desc(expenses.occurredAt))
    .limit(5)
    .all();
}

