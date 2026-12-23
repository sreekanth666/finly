/**
 * Accounts, and what each card owes or is carrying this cycle.
 */

import type { Db } from '@/db/client';
import { useDbQuery, type TableName } from '@/db/live';
import {
  countAccountReferences,
  getAccount,
  listAccounts,
  listCreditCards,
  type AccountReferences,
} from '@/db/repositories/accounts';
import {
  listCardPayments,
  paidSince,
  type CardPaymentListItem,
} from '@/db/repositories/card-payments';
import {
  cardSpendSince,
  cycleSpend,
  listExpensePage,
  type ExpenseListItem,
} from '@/db/repositories/expenses';
import type { AccountRow } from '@/db/schema';
import { cardBalance } from '@/domain/card-balance';
import { cardSchedule, compareCardSchedules, type CardSchedule } from '@/domain/card-schedule';
import { asMinor, ZERO_MINOR, type Minor } from '@/domain/money';
import { cycleWindow, type UtilisationBand } from '@/domain/utilisation';
import { useToday } from '@/features/clock/hooks';

const CARD_TABLES: readonly TableName[] = ['accounts', 'expenses', 'settlements', 'card_payments'];

export type CardStanding = {
  id: string;
  name: string;
  issuer: string | null;
  last4: string | null;
  colorToken: string;
  /** What the card owes (D20), or null when it has not been anchored yet. */
  owedMinor: Minor | null;
  /** When the owed figure counts from. Null alongside `owedMinor`. */
  trackedSince: number | null;
  cycleSpendMinor: Minor;
  creditLimitMinor: Minor;
  /** Owed over the limit for a tracked card, cycle spend over it otherwise. */
  utilisation: number;
  band: UtilisationBand;
  daysToStatement: number;
  statementDay: number | null;
  paymentDueDay: number | null;
  /** Next statement and due dates; nulls where the card lacks the day. */
  schedule: CardSchedule;
};

/**
 * `counts_to_budget` is deliberately not a filter anywhere in here (§4.5): a
 * laptop excluded from the monthly budget is still very much on the card, and
 * pretending otherwise would understate exactly the number this exists to show.
 */
function standingOf(card: AccountRow, now: number, database: Db): CardStanding {
  const limit = card.creditLimitMinor ?? asMinor(0);
  // A card with no statement day still has a limit worth showing against;
  // treat it as billing on the 1st rather than dropping it from the list.
  const window = cycleWindow(card.statementDay ?? 1, now);
  const spent = cycleSpend(card.id, window, database);

  const anchor =
    card.openingOwedMinor === null || card.openingOwedAt === null
      ? null
      : { owedMinor: card.openingOwedMinor, at: card.openingOwedAt };

  const balance = cardBalance({
    creditLimitMinor: limit,
    cycleSpendMinor: spent,
    anchor,
    spentSinceMinor: anchor === null ? ZERO_MINOR : cardSpendSince(card.id, anchor.at, database),
    paidSinceMinor: anchor === null ? ZERO_MINOR : paidSince(card.id, anchor.at, database),
  });

  return {
    id: card.id,
    name: card.name,
    issuer: card.issuer,
    last4: card.last4,
    colorToken: card.colorToken,
    owedMinor: balance.owedMinor,
    trackedSince: anchor?.at ?? null,
    cycleSpendMinor: spent,
    creditLimitMinor: limit,
    utilisation: balance.utilisation,
    band: balance.band,
    daysToStatement: window.daysToStatement,
    statementDay: card.statementDay,
    paymentDueDay: card.paymentDueDay,
    schedule: cardSchedule(card, now),
  };
}

/** One row per credit card: what it owes, or what it has carried this cycle. */
export function useCardStandings() {
  const today = useToday();
  return useDbQuery<CardStanding[]>(`card-standings:${today}`, CARD_TABLES, (database) => {
    const now = Date.now();
    return listCreditCards(database).map((card) => standingOf(card, now, database));
  });
}

export type CardView = {
  account: AccountRow;
  standing: CardStanding;
  payments: CardPaymentListItem[];
  /** What `standing.cycleSpendMinor` adds up, newest first. */
  cycleExpenses: ExpenseListItem[];
} | null;

/** More than a card sees in a month. */
const CYCLE_LIMIT = 500;

/**
 * One card, for its own screen. Null when it is gone or is not a card — an
 * account turned into a bank account while its screen was open. Unlike the
 * list, a card with no limit is still shown: it can owe and be paid.
 */
export function useCard(id: string) {
  const today = useToday();
  return useDbQuery<CardView>(`card:${id}:${today}`, CARD_TABLES, (database) => {
    const account = getAccount(id, database);
    if (account === null || account.deletedAt !== null || account.type !== 'credit_card') return null;

    const now = Date.now();
    const window = cycleWindow(account.statementDay ?? 1, now);

    return {
      account,
      standing: standingOf(account, now, database),
      payments: listCardPayments(id, database),
      cycleExpenses: listExpensePage(
        { accountIds: [id], fromMs: window.startMs, toMs: window.endMs },
        { limit: CYCLE_LIMIT, offset: 0 },
        database,
      ),
    };
  });
}

export type AccountsOverview = {
  /** Every card, next date first; cards without dates keep their own order, last. */
  cards: CardStanding[];
  banks: AccountRow[];
  /** Cash and wallets. */
  cash: AccountRow[];
};

/** The Accounts tab. Archived accounts are left out. */
export function useAccountsOverview() {
  const today = useToday();
  return useDbQuery<AccountsOverview>(`accounts-overview:${today}`, CARD_TABLES, (database) => {
    const now = Date.now();
    const rows = listAccounts({}, database);

    return {
      cards: rows
        .filter((row) => row.type === 'credit_card')
        .map((row) => standingOf(row, now, database))
        .sort((a, b) => compareCardSchedules(a.schedule, b.schedule)),
      banks: rows.filter((row) => row.type === 'bank'),
      cash: rows.filter((row) => row.type === 'cash' || row.type === 'wallet'),
    };
  });
}

export function useAccount(id: string) {
  return useDbQuery<AccountRow | null>(`account:${id}`, ['accounts'], (database) =>
    getAccount(id, database),
  );
}

export function useAccountReferences(id: string) {
  return useDbQuery<AccountReferences>(
    `account-refs:${id}`,
    ['expenses', 'settlements', 'card_payments', 'rule_actions'],
    (database) => countAccountReferences(id, database),
  );
}
