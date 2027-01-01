/**
 * JSON backup and restore.
 *
 * §10 names device loss as the risk with no server behind it, and calls for a
 * backup that "restores fully". That is why this exports **raw rows**, including
 * soft-deleted ones: a restore that quietly dropped what was in the bin, or
 * re-minted ids, would be a migration rather than a restore, and the settlements
 * pointing at those expenses would land nowhere.
 */

import {
  accounts,
  budgets,
  capturedMessages,
  cardPayments,
  captureTemplates,
  categories,
  detectedTransactions,
  detectorLabels,
  expenses,
  ruleActions,
  ruleConditions,
  rules,
  settings,
  type AccountRow,
  type BudgetRow,
  type CapturedMessageRow,
  type CardPaymentRow,
  type CaptureTemplateRow,
  type CategoryRow,
  type DetectedTransactionRow,
  type DetectorLabelRow,
  type ExpenseRow,
  type RuleActionRow,
  type RuleConditionRow,
  type RuleRow,
  type SettingRow,
  type SettlementRow,
} from '@/db/schema';
import { settlements } from '@/db/schema';
import { db, type DbLike } from '@/db/client';
import { withSuppressedInvalidation } from '@/db/live';
import { RepositoryError } from '@/db/errors';
import { setSetting } from '@/db/repositories/settings';
import { writeTransaction } from '@/db/transaction';
import { sql } from 'drizzle-orm';

export const BACKUP_FORMAT = 'finly.backup';
/**
 * 2 added the review inbox's two tables (D17). 3 added taught templates
 * (D18). 4 added card payments (D20); the owed anchor rides along on the
 * account rows. 5 added the accounts' payment due day. An older file restores
 * with the newer tables empty (`insertAll` treats a missing table as none) and
 * the newer columns null.
 */
export const BACKUP_VERSION = 5;

export type BackupData = {
  categories: CategoryRow[];
  accounts: AccountRow[];
  expenses: ExpenseRow[];
  settlements: SettlementRow[];
  budgets: BudgetRow[];
  rules: RuleRow[];
  ruleConditions: RuleConditionRow[];
  ruleActions: RuleActionRow[];
  settings: SettingRow[];
  capturedMessages?: CapturedMessageRow[];
  detectedTransactions?: DetectedTransactionRow[];
  captureTemplates?: CaptureTemplateRow[];
  cardPayments?: CardPaymentRow[];
  /** D21: what the user taught the detector, per sender. Absent in older backups. */
  detectorLabels?: DetectorLabelRow[];
};

export type Backup = {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: number;
  data: BackupData;
};

export function buildBackup(database: DbLike = db): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    data: {
      categories: database.select().from(categories).all(),
      accounts: database.select().from(accounts).all(),
      expenses: database.select().from(expenses).all(),
      settlements: database.select().from(settlements).all(),
      budgets: database.select().from(budgets).all(),
      rules: database.select().from(rules).all(),
      ruleConditions: database.select().from(ruleConditions).all(),
      ruleActions: database.select().from(ruleActions).all(),
      settings: database.select().from(settings).all(),
      capturedMessages: database.select().from(capturedMessages).all(),
      detectedTransactions: database.select().from(detectedTransactions).all(),
      captureTemplates: database.select().from(captureTemplates).all(),
      cardPayments: database.select().from(cardPayments).all(),
      detectorLabels: database.select().from(detectorLabels).all(),
    },
  };
}

export class BackupFormatError extends RepositoryError {
  constructor(
    message: string,
    readonly userMessage: string = 'That file is not a Finly backup.',
  ) {
    super(message);
  }
}

export function validateBackup(value: unknown): Backup {
  if (typeof value !== 'object' || value === null) throw new BackupFormatError('not an object');

  const candidate = value as Partial<Backup>;
  if (candidate.format !== BACKUP_FORMAT) throw new BackupFormatError('wrong format marker');
  if (typeof candidate.version !== 'number') throw new BackupFormatError('no version');
  if (candidate.version > BACKUP_VERSION) {
    const newer = `This backup was written by a newer version of Finly (v${candidate.version}).`;
    throw new BackupFormatError(newer, newer);
  }
  if (typeof candidate.data !== 'object' || candidate.data === null) {
    throw new BackupFormatError('no data');
  }
  if (!Array.isArray(candidate.data.expenses)) throw new BackupFormatError('no expenses');

  return candidate as Backup;
}

/** A picked file's text, as a backup. */
export function parseBackup(content: string): Backup {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    throw new BackupFormatError('not JSON');
  }
  return validateBackup(value);
}

export type RestoreSummary = {
  expenses: number;
  settlements: number;
  accounts: number;
  categories: number;
  rules: number;
};

/**
 * Replaces everything on the device with the contents of the backup.
 *
 * One transaction, so a failure halfway leaves the existing data untouched
 * rather than half-replaced. Foreign keys are deferred for the duration: rows
 * arrive parent-first, but a settlement in the file may reference an expense
 * that has not been inserted yet within the same statement batch, and deferring
 * checks the whole graph at commit instead of row by row.
 */
export async function restoreBackup(
  backup: Backup,
  database: DbLike = db,
): Promise<RestoreSummary> {
  const { data } = backup;

  return withSuppressedInvalidation(() =>
    writeTransaction((tx) => {
      tx.run(sql`PRAGMA defer_foreign_keys = ON`);

      // Children first on the way out, so nothing is orphaned mid-delete.
      tx.delete(detectedTransactions).run();
      tx.delete(capturedMessages).run();
      tx.delete(captureTemplates).run();
      tx.delete(ruleActions).run();
      tx.delete(ruleConditions).run();
      tx.delete(settlements).run();
      /* After the inbox, which points at payments, and before the expenses and
         accounts payments point at. */
      tx.delete(cardPayments).run();
      tx.delete(expenses).run();
      tx.delete(rules).run();
      tx.delete(budgets).run();
      tx.delete(accounts).run();
      tx.delete(categories).run();
      tx.delete(settings).run();
      /* Restored with the candidates they were counted from; an older backup
         has none, so nothing is left counting candidates that are gone. */
      tx.delete(detectorLabels).run();

      const insertAll = <T extends Record<string, unknown>>(
        table: Parameters<typeof tx.insert>[0],
        rows: T[] | undefined,
      ) => {
        if (rows === undefined || rows.length === 0) return 0;
        // Chunked: SQLite has a bound-parameter ceiling, and a few thousand
        // expenses times thirteen columns clears it comfortably.
        for (let index = 0; index < rows.length; index += 100) {
          tx.insert(table).values(rows.slice(index, index + 100)).run();
        }
        return rows.length;
      };

      insertAll(categories, data.categories);
      insertAll(accounts, data.accounts);
      insertAll(budgets, data.budgets);
      const expenseCount = insertAll(expenses, data.expenses);
      const settlementCount = insertAll(settlements, data.settlements);
      insertAll(cardPayments, data.cardPayments);
      const ruleCount = insertAll(rules, data.rules);
      insertAll(ruleConditions, data.ruleConditions);
      insertAll(ruleActions, data.ruleActions);
      insertAll(settings, data.settings);
      /* The file was written before its own export was recorded, so without this
         a restored phone says it was never backed up. */
      if (Number.isFinite(backup.exportedAt)) {
        setSetting('last_export_at', String(backup.exportedAt), tx);
      }
      insertAll(capturedMessages, data.capturedMessages);
      insertAll(detectedTransactions, data.detectedTransactions);
      insertAll(captureTemplates, data.captureTemplates);
      insertAll(detectorLabels, data.detectorLabels);

      return {
        expenses: expenseCount,
        settlements: settlementCount,
        accounts: data.accounts?.length ?? 0,
        categories: data.categories?.length ?? 0,
        rules: ruleCount,
      };
    }),
  );
}
