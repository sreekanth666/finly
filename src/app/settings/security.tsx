import { Typography } from 'heroui-native';
import { TriangleAlert } from '@/components/icons';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { ErrorState } from '@/components/error-state';
import { GroupCard } from '@/components/group-card';
import { Icon } from '@/components/icon';
import { SettingsHeading, SettingsScreenFrame } from '@/components/settings-screen';
import { ToggleRow } from '@/components/toggle';
import { useDbQuery } from '@/db/live';
import { getFlag, getSetting, setFlag } from '@/db/repositories/settings';
import { useAction } from '@/db/use-action';
import { disableEncryption, enableEncryption, isEncrypted } from '@/features/security/encryption';
import { useNavigateOnce } from '@/features/navigation/hooks';

/** After this long without an export, encrypting is a bad bet. */
const STALE_EXPORT_MS = 7 * 86_400_000;

export default function SecuritySettingsScreen() {
  /* One push per press: the row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();

  const [notice, setNotice] = useState<string | null>(null);

  const state = useDbQuery('security:state', ['settings'], (database) => {
    const rawExport = getSetting('last_export_at', database);
    const exportedAt = rawExport === null ? null : Number(rawExport);

    return {
      appLock: getFlag('app_lock_enabled', database),
      encrypted: isEncrypted(),
      hasFreshBackup:
        exportedAt !== null && Number.isFinite(exportedAt) && Date.now() - exportedAt < STALE_EXPORT_MS,
    };
  });

  const toggleLock = useAction((next: boolean) => setFlag('app_lock_enabled', next));
  const encrypt = useAction(enableEncryption);
  const decrypt = useAction(disableEncryption);

  const restartNotice =
    'Done. Close and reopen Finly — the database was replaced, and the app is still holding the old one.';

  const confirmEncrypt = () => {
    Alert.alert(
      'Encrypt this database?',
      state.data?.hasFreshBackup === true
        ? 'The key is kept in the device keychain. If the keychain is ever lost, only your backup can bring the data back.'
        : 'You have no recent backup. The key lives in the device keychain, and if that is lost the data cannot be recovered without one. Export first.',
      [
        { text: 'Cancel', style: 'cancel' },
        ...(state.data?.hasFreshBackup === true
          ? []
          : [
              {
                text: 'Back up first',
                onPress: () => navigate('/settings/data'),
              },
            ]),
        {
          text: 'Encrypt',
          style: 'destructive' as const,
          onPress: async () => {
            const outcome = await encrypt.run();
            if (outcome.ok) setNotice(restartNotice);
            state.refetch();
          },
        },
      ],
    );
  };

  const confirmDecrypt = () => {
    Alert.alert('Remove encryption?', 'The database will be rewritten unencrypted on this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const outcome = await decrypt.run();
          if (outcome.ok) setNotice(restartNotice);
          state.refetch();
        },
      },
    ]);
  };

  const busy = encrypt.isPending || decrypt.isPending;
  const failure = encrypt.errorMessage ?? decrypt.errorMessage ?? toggleLock.errorMessage;

  return (
    <SettingsScreenFrame title="Security">
      {state.error !== null && <ErrorState error={state.error} onRetry={state.refetch} />}

      <SettingsHeading label="App lock" />
      <GroupCard>
        <ToggleRow
          label="Require unlock"
          description="On opening, and on returning after a minute away."
          value={state.data?.appLock ?? false}
          isDisabled={state.data === undefined}
          onValueChange={(next) => {
            void toggleLock.run(next).then(() => state.refetch());
          }}
          accessibilityLabel="Require unlock to open Finly"
        />
      </GroupCard>

      <SettingsHeading label="Encryption" />
      <GroupCard>
        <ToggleRow
          label={state.data?.encrypted === true ? 'Database is encrypted' : 'Encrypt the database'}
          description={
            busy
              ? 'Rewriting the database…'
              : 'Protects your data if the phone is lost or the storage is read directly.'
          }
          value={state.data?.encrypted ?? false}
          isDisabled={busy || state.data === undefined}
          onValueChange={(next) => (next ? confirmEncrypt() : confirmDecrypt())}
          accessibilityLabel="Encrypt the database"
        />
      </GroupCard>

      {/* §10's device-loss risk cuts both ways once a key is involved, and
          that belongs in front of the user rather than in a doc. */}
      <View className="flex-row items-start gap-3 rounded-3xl bg-surface p-5">
        <Icon icon={TriangleAlert} color="warning" size={20} />
        <Typography className="type-caption flex-1 text-muted">
          The key is held in this device&apos;s keychain, never in the database and never anywhere
          else. If the keychain is lost — some restores, some factory resets — an export is the only
          way back. Keep a recent backup.
        </Typography>
      </View>

      {notice !== null && (
        <Typography accessibilityRole="alert" className="type-caption px-1 text-success">
          {notice}
        </Typography>
      )}
      {failure !== null && (
        <Typography accessibilityRole="alert" className="type-caption px-1 text-danger">
          {failure}
        </Typography>
      )}
    </SettingsScreenFrame>
  );
}
