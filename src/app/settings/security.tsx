import { Typography } from 'heroui-native';
import { TriangleAlert } from '@/components/icons';
import { useEffect, useState } from 'react';
import { Alert, AppState, View } from 'react-native';

import { ErrorState } from '@/components/error-state';
import { GroupCard } from '@/components/group-card';
import { Icon } from '@/components/icon';
import { SettingsHeading, SettingsScreenFrame } from '@/components/settings-screen';
import { ToggleRow } from '@/components/toggle';
import { useDbQuery } from '@/db/live';
import { getFlag, getSetting, setFlag } from '@/db/repositories/settings';
import { useAction } from '@/db/use-action';
import { hasNoScreenLock } from '@/features/security/app-lock';
import {
  disableEncryption,
  enableEncryption,
  isEncrypted,
  pendingRestart,
} from '@/features/security/encryption';
import { useNavigateOnce } from '@/features/navigation/hooks';

/** After this long without an export, encrypting is a bad bet. */
const STALE_EXPORT_MS = 7 * 86_400_000;

export default function SecuritySettingsScreen() {
  /* One push per press: the row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();

  /* Set once a conversion has closed the database; nothing here may read or
     write it after that. */
  const [restart, setRestart] = useState(pendingRestart);
  const [noScreenLock, setNoScreenLock] = useState(false);

  useEffect(() => {
    const check = () =>
      void hasNoScreenLock()
        .then(setNoScreenLock)
        .catch(() => {
          // Only a warning; without an answer there is nothing to say.
        });
    check();
    /* Again on return, so setting one up in the phone's settings clears it. */
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') check();
    });
    return () => subscription.remove();
  }, []);

  const state = useDbQuery('security:state', ['settings'], (database) => {
    if (pendingRestart() !== null) {
      return { appLock: false, encrypted: isEncrypted(), hasFreshBackup: false };
    }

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
    'Close and reopen Finly — the database was replaced, and the app is still holding the old one.';

  /* A finished conversion is not re-read: the connection is closed. One that
     failed before closing it left everything as it was, so it is. */
  const settle = () => {
    const pending = pendingRestart();
    setRestart(pending);
    if (pending === null) state.refetch();
  };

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
            await encrypt.run();
            settle();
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
          await decrypt.run();
          settle();
        },
      },
    ]);
  };

  const busy = encrypt.isPending || decrypt.isPending;
  const encrypted = restart?.encrypted ?? state.data?.encrypted ?? false;
  const failure = encrypt.errorMessage ?? decrypt.errorMessage ?? toggleLock.errorMessage;

  return (
    <SettingsScreenFrame title="Security">
      {state.error !== null && <ErrorState error={state.error} onRetry={state.refetch} />}

      <SettingsHeading label="App lock" />
      <GroupCard>
        <ToggleRow
          label="Require unlock"
          description={
            restart === null
              ? 'On opening, and on returning after a minute away.'
              : 'Reopen Finly to change this.'
          }
          value={state.data?.appLock ?? false}
          isDisabled={restart !== null || state.data === undefined}
          onValueChange={(next) => {
            void toggleLock.run(next).then(() => state.refetch());
          }}
          accessibilityLabel="Require unlock to open Finly"
        />
      </GroupCard>
      {noScreenLock && (
        <Typography accessibilityRole="alert" className="type-caption px-1 text-warning">
          This phone has no screen lock, fingerprint or face set up, so Finly will not lock until
          one is.
        </Typography>
      )}

      <SettingsHeading label="Encryption" />
      <GroupCard>
        <ToggleRow
          label={encrypted ? 'Database is encrypted' : 'Encrypt the database'}
          description={
            busy
              ? 'Rewriting the database…'
              : 'Protects your data if the phone is lost or the storage is read directly.'
          }
          value={encrypted}
          isDisabled={busy || restart !== null || state.data === undefined}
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

      {restart !== null && (
        <Typography accessibilityRole="alert" className="type-caption px-1 text-success">
          {restartNotice}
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
