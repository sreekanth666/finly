import { Typography } from 'heroui-native';
import { Alert, View } from 'react-native';

import { Button } from '@/components/button';
import { GroupCard } from '@/components/group-card';
import { useExports } from '@/components/settings-backup';
import { SettingsRow } from '@/components/settings-row';
import { SettingsScreenFrame } from '@/components/settings-screen';
import { getCurrency } from '@/db/repositories/settings';
import { useAction } from '@/db/use-action';
import type { BackupState } from '@/domain/export-status';
import { setActiveCurrency } from '@/domain/money';
import { formatDayLabel } from '@/domain/period';
import { plural } from '@/domain/plural';
import { parseBackup, restoreBackup } from '@/features/data-transfer/backup';
import { pickBackupFile } from '@/features/data-transfer/files';
import { useBackupStatus } from '@/features/data-transfer/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';

const TITLES: Record<BackupState, string> = {
  never: 'Keep a copy in case you lose this phone',
  stale: 'Your backup is getting old',
  fresh: 'You have a recent backup',
};

export default function DataTransferScreen() {
  /* One push per press: the row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();

  const status = useBackupStatus();
  const { backup, csv, notice, setNotice } = useExports();

  /* Every count here has to be real. "Saves 0 expenses" next to a Backup
     button is an actively dangerous thing to show when the read simply failed. */
  const totals = status.data?.totals;
  const contents =
    totals === undefined
      ? status.error === null
        ? 'Counting what this covers…'
        : 'Could not count what this covers.'
      : `Saves ${plural(totals.expenses, 'expense', 'expenses')}, ${plural(totals.accounts, 'account', 'accounts')}, ${plural(totals.categories, 'category', 'categories')} and ${plural(totals.rules, 'rule', 'rules')}.`;

  const lastExportAt = status.data?.lastExportAt ?? null;
  const added = status.data?.unsaved.expenses ?? 0;
  const lastBackup =
    lastExportAt === null
      ? 'Never backed up'
      : `Last backup: ${formatDayLabel(lastExportAt)}${added > 0 ? ` · ${plural(added, 'expense', 'expenses')} added since` : ''}`;

  const restore = useAction(async () => {
    const picked = await pickBackupFile();
    if (picked === null) return null;

    const summary = await restoreBackup(parseBackup(picked.content));
    /* The backup carries its own currency. */
    setActiveCurrency(getCurrency());
    setNotice(
      `Restored ${plural(summary.expenses, 'expense', 'expenses')}, ${plural(summary.accounts, 'account', 'accounts')} and ${plural(summary.rules, 'rule', 'rules')}.`,
    );
    return summary;
  });

  const confirmRestore = () => {
    Alert.alert(
      'Replace everything on this device?',
      'A restore removes what is here now and puts the backup in its place. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Choose a backup', style: 'destructive', onPress: () => void restore.run() },
      ],
    );
  };

  const failure = backup.errorMessage ?? csv.errorMessage ?? restore.errorMessage;

  return (
    <SettingsScreenFrame title="Backup and import" contentClassName="gap-4" topClassName="pt-4">
      {/* The one risk with no server behind it: §10 puts device loss first. */}
      <View className="gap-5 rounded-[28px] bg-hero px-[22px] pb-[22px] pt-6">
        <View className="gap-2">
          <Typography
            accessibilityRole="header"
            weight="bold"
            className="text-[30px] leading-[35px] text-hero-foreground">
            {TITLES[status.data?.state ?? 'never']}
          </Typography>
          <Typography className="type-field text-hero-muted">{contents}</Typography>
          {status.data !== undefined && (
            <Typography className="type-caption text-hero-muted">
              {lastBackup}
            </Typography>
          )}
        </View>
        <Button
          tone="highlight"
          label="Back up now"
          isBusy={backup.isPending}
          onPress={() => void backup.run()}
        />
      </View>

      {notice !== null && (
        <Typography accessibilityRole="alert" className="type-body-sm px-1 text-success">
          {notice}
        </Typography>
      )}
      {failure !== null && (
        <Typography accessibilityRole="alert" className="type-body-sm px-1 text-danger">
          {failure}
        </Typography>
      )}

      <GroupCard>
        <SettingsRow
          label="Export to a spreadsheet"
          description="Expenses only, CSV"
          onPress={() => void csv.run()}
        />
        <SettingsRow
          label="Import a spreadsheet"
          description="Check everything before it is added"
          onPress={() => navigate('/settings/import')}
        />
      </GroupCard>

      {/* §10 promises a backup that "restores fully". */}
      <GroupCard>
        <SettingsRow
          label="Restore a backup"
          description="Replaces everything on this phone"
          onPress={confirmRestore}
        />
      </GroupCard>

      <Typography className="type-caption px-5 text-muted">
        Everything lives on this phone and nowhere else. Only a full backup can bring it all back,
        and restoring one leaves the phone exactly as it was when the backup was written.
      </Typography>
    </SettingsScreenFrame>
  );
}
