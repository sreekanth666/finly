import Constants from 'expo-constants';
import { Typography } from 'heroui-native';
import { Alert, View } from 'react-native';

import { Button } from '@/components/button';
import { GroupCard } from '@/components/group-card';
import { useExports } from '@/components/settings-backup';
import { SettingsScreenFrame } from '@/components/settings-screen';
import { SettingsRow } from '@/components/settings-row';
import { useDbQuery } from '@/db/live';
import { getCurrency } from '@/db/repositories/settings';
import { runDevSeed } from '@/db/dev-seed';
import { useAccounts, useCategories } from '@/features/catalog/hooks';
import { useDefaultMonthlyBudget } from '@/features/budget/hooks';
import { useBackupStatus, type BackupStatus } from '@/features/data-transfer/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';
import { useProfileName } from '@/features/profile/hooks';
import { useRules } from '@/features/rules/hooks';
import { useReminderSettings } from '@/features/reminders/hooks';
import { useCaptureEnabled, useReviewCount } from '@/features/capture/hooks';
import { formatMinor } from '@/domain/money';
import { formatDayShort } from '@/domain/period';
import { displayReminderTime } from '@/domain/reminders';

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/**
 * What the backup card has to say, or null when there is nothing to warn about:
 * a recent backup, or nothing on the phone that could be lost. Categories are
 * left out of "something to lose" because a new install already has them.
 */
function backupWarning(status: BackupStatus): { title: string; body: string } | null {
  const { totals, unsaved, state, lastExportAt } = status;
  if (state === 'fresh') return null;

  const held =
    totals.expenses > 0
      ? { count: totals.expenses, one: 'expense', many: 'expenses' }
      : totals.accounts > 0
        ? { count: totals.accounts, one: 'account', many: 'accounts' }
        : totals.rules > 0
          ? { count: totals.rules, one: 'rule', many: 'rules' }
          : null;
  if (held === null) return null;

  if (state === 'never' || lastExportAt === null) {
    return {
      title: 'Your data has no backup',
      body: `${plural(held.count, held.one, held.many)} ${held.count === 1 ? 'exists' : 'exist'} only on this phone.`,
    };
  }

  const since = formatDayShort(lastExportAt);
  const added =
    unsaved.expenses > 0
      ? plural(unsaved.expenses, 'expense', 'expenses')
      : unsaved.accounts > 0
        ? plural(unsaved.accounts, 'account', 'accounts')
        : null;

  return {
    title: 'Your backup is getting old',
    body:
      added === null
        ? `The last one was on ${since}.`
        : `${added} added since the last one on ${since}.`,
  };
}

export default function SettingsScreen() {
  /* One push per press: the row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();

  const budget = useDefaultMonthlyBudget();
  const currency = useDbQuery('settings:currency-code', ['settings'], (database) =>
    getCurrency(database),
  );
  const accountRows = useAccounts();
  const categoryRows = useCategories();
  const reminder = useReminderSettings();
  const capture = useCaptureEnabled();
  const toReview = useReviewCount();
  const rules = useRules();
  const profileName = useProfileName();
  const backupStatus = useBackupStatus();
  const exports = useExports();

  /* A count of 0 and a failed read are different things, and '0' is the more
     damaging of the two to show when it isn't true. */
  const count = (rows: readonly unknown[] | undefined) =>
    rows === undefined ? '—' : String(rows.length);

  const warning = backupStatus.data === undefined ? null : backupWarning(backupStatus.data);

  return (
    <SettingsScreenFrame title="Settings" topClassName="pt-3.5">
      {warning !== null && (
        <View className="gap-3.5 rounded-3xl bg-amber px-5 pb-5 pt-[18px]">
          <View>
            <Typography accessibilityRole="header" className="type-heading-card text-amber-foreground">
              {warning.title}
            </Typography>
            <Typography type="body" className="text-amber-foreground">
              {warning.body}
            </Typography>
            {/* Only left on screen when nothing could be shared to. */}
            {(exports.backup.errorMessage ?? exports.notice) !== null && (
              <Typography accessibilityRole="alert" className="type-caption text-amber-foreground">
                {exports.backup.errorMessage ?? exports.notice}
              </Typography>
            )}
          </View>
          <Button
            tone="amber"
            label="Back up now"
            isBusy={exports.backup.isPending}
            onPress={() => void exports.backup.run()}
          />
        </View>
      )}

      <GroupCard>
        <SettingsRow
          label="Monthly budget"
          value={budget.data === undefined ? '—' : formatMinor(budget.data, { showFraction: false })}
          onPress={() => navigate('/settings/budget')}
        />
        <SettingsRow
          label="Daily reminder"
          value={
            reminder.data === undefined
              ? '—'
              : reminder.data.enabled
                ? displayReminderTime(reminder.data.time)
                : 'Off'
          }
          onPress={() => navigate('/settings/reminders')}
        />
        <SettingsRow
          label="Payment detection"
          value={capture.data === undefined ? '—' : capture.data ? 'On' : 'Off'}
          onPress={() => navigate('/settings/capture')}
        />
        <SettingsRow
          label="Review inbox"
          value={toReview.data ? String(toReview.data) : undefined}
          onPress={() => navigate('/inbox')}
        />
      </GroupCard>

      <GroupCard>
        <SettingsRow
          label="Categories"
          value={count(categoryRows.data)}
          onPress={() => navigate('/settings/categories')}
        />
        <SettingsRow
          label="Auto-fill rules"
          value={count(rules.data)}
          onPress={() => navigate('/settings/rules')}
        />
        <SettingsRow
          label="Accounts"
          value={count(accountRows.data)}
          onPress={() => navigate('/settings/accounts')}
        />
      </GroupCard>

      <GroupCard>
        <SettingsRow
          label="Name"
          value={profileName.data ?? undefined}
          onPress={() => navigate('/profile')}
        />
        <SettingsRow
          label="Currency"
          value={currency.data?.code ?? '—'}
          onPress={() => navigate('/settings/currency')}
        />
        <SettingsRow label="Backup and import" onPress={() => navigate('/settings/data')} />
        <SettingsRow label="Contact the developer" onPress={() => navigate('/settings/contact')} />
      </GroupCard>

      <GroupCard>
        <SettingsRow
          label="App lock and encryption"
          onPress={() => navigate('/settings/security')}
        />
        <SettingsRow
          label="Finly version"
          value={Constants.expoConfig?.version ?? '—'}
          /* Long-press seeds three months of history. __DEV__ only, and
             hidden, so it can never reach real data by accident. */
          onLongPress={
            __DEV__
              ? () => {
                  try {
                    const seeded = runDevSeed();
                    Alert.alert(
                      'Development data added',
                      `${seeded.expenses} expenses, ${seeded.accounts} accounts, ${seeded.settlements} settlement, ${seeded.rules} rule.`,
                    );
                  } catch (cause) {
                    Alert.alert('Could not seed', cause instanceof Error ? cause.message : String(cause));
                  }
                }
              : undefined
          }
        />
      </GroupCard>

      <Typography className="type-caption px-5 text-muted">
        Local-first: there is no account and no server. Your data never leaves the device, so an
        export is the only backup.
      </Typography>
    </SettingsScreenFrame>
  );
}
