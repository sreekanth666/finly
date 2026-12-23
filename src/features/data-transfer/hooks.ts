/**
 * Whether the data on this phone is backed up, for Settings and the Backup screen.
 */

import { useDbQuery, type TableName } from '@/db/live';
import { backupCounts, type BackupCounts } from '@/db/repositories/backup-status';
import { getSetting } from '@/db/repositories/settings';
import { backupState, type BackupState } from '@/domain/export-status';
import { useToday } from '@/features/clock/hooks';

const BACKUP_TABLES: readonly TableName[] = [
  'settings',
  'expenses',
  'accounts',
  'categories',
  'rules',
];

export type BackupStatus = BackupCounts & {
  lastExportAt: number | null;
  state: BackupState;
};

export function useBackupStatus() {
  const today = useToday();
  return useDbQuery<BackupStatus>(`backup:status:${today}`, BACKUP_TABLES, (database) => {
    const value = Number(getSetting('last_export_at', database) ?? NaN);
    const lastExportAt = Number.isFinite(value) && value > 0 ? value : null;
    return {
      lastExportAt,
      state: backupState(lastExportAt),
      ...backupCounts(lastExportAt, database),
    };
  });
}
