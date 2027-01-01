import { router } from 'expo-router';
import { Typography } from 'heroui-native';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { DetectionAlertCard } from '@/components/detection-alert-card';
import {
  DetectionAppsSheet,
  DetectionNotifySheet,
  DetectionQuietSheet,
  DetectionRetentionSheet,
  retentionLabel,
} from '@/components/detection-sheets';
import { ErrorState } from '@/components/error-state';
import { GroupCard } from '@/components/group-card';
import { SafeAreaView } from '@/components/safe-area-view';
import { ScreenHeader } from '@/components/screen-header';
import { SettingsRow } from '@/components/settings-row';
import { Toggle, ToggleRow } from '@/components/toggle';
import { formatClock, formatDayLabel } from '@/domain/period';
import { PAYMENT_APPS } from '@/domain/txn-detect';
import {
  useCaptureSettings,
  useClearCaptures,
  useForgetLabels,
  useSetCaptureEnabled,
  useSetCaptureNotify,
  useSetCapturePackages,
  useSetDetectorEnabled,
  useSetRetentionDays,
} from '@/features/capture/hooks';
import {
  captureNative,
  useAppChoices,
  useListenerState,
  useNativeStats,
} from '@/features/capture/native';
import { useNavigateOnce } from '@/features/navigation/hooks';
import { useReminderPermission } from '@/features/reminders/hooks';

/** "today, 10:10 am", "Mon 3 Nov, 9:05 am" — reads inside a sentence. */
const alertTime = (ms: number) => {
  const day = formatDayLabel(ms);
  const word = day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day;
  return `${word}, ${formatClock(ms)}`;
};

type SheetName = 'apps' | 'notify' | 'retention' | 'quiet';

/**
 * Transaction detection (D17): switching it on, the apps it may read, and what
 * it has been doing — so a listener Android has quietly stopped is visible
 * here rather than looking like a quiet week.
 */
export default function CaptureSettingsScreen() {
  const navigate = useNavigateOnce();

  const settings = useCaptureSettings();
  const { state, refresh } = useListenerState();
  const stats = useNativeStats();
  const notificationPermission = useReminderPermission();

  const setEnabled = useSetCaptureEnabled();
  const setPackages = useSetCapturePackages();
  const setNotify = useSetCaptureNotify();
  const setRetention = useSetRetentionDays();
  const clear = useClearCaptures();
  const setDetector = useSetDetectorEnabled();
  const forget = useForgetLabels();

  const chosen = settings.data?.packages ?? [];
  const apps = useAppChoices(PAYMENT_APPS, chosen);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  /* Set when switching notices on was refused, so the explanation shows even
     though the switch — correctly — stayed off. */
  const [wasRefused, setWasRefused] = useState(false);

  const isEnabled = settings.data?.enabled ?? false;
  const failure =
    setEnabled.errorMessage ??
    setPackages.errorMessage ??
    setNotify.errorMessage ??
    setRetention.errorMessage ??
    clear.errorMessage ??
    setDetector.errorMessage ??
    forget.errorMessage;

  const toggle = async (next: boolean) => {
    if (!next) {
      await setEnabled.run(false);
      return;
    }
    if (settings.data?.disclosureAcceptedAt == null) {
      navigate('/settings/capture-consent');
      return;
    }
    const outcome = await setEnabled.run(true);
    if (!outcome.ok) return;
    try {
      captureNative?.setEnabled(true);
      if (captureNative?.isGranted() === false) captureNative.openListenerSettings();
    } catch {
      // The notice below offers the same button.
    }
  };

  const toggleApp = (packageName: string, next: boolean) => {
    const updated = next ? [...chosen, packageName] : chosen.filter((name) => name !== packageName);
    void setPackages.run(updated);
  };

  const toggleNotify = async (next: boolean) => {
    if (next && notificationPermission.permission?.granted !== true) {
      const result = await notificationPermission.request();
      if (!result.granted) {
        setWasRefused(true);
        return;
      }
    }
    setWasRefused(false);
    await setNotify.run(next);
  };

  const confirmClear = () => {
    Alert.alert(
      'Clear the inbox?',
      'Every captured message and everything waiting for review is deleted. Expenses you already confirmed keep their copy.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: () => void clear.run() },
      ],
    );
  };

  const confirmForget = () => {
    Alert.alert(
      'Reset what Finly learned?',
      'Your confirmations and “Not a payment” choices stop counting for each sender. Formats you taught, and everything in the inbox, stay as they are.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset', style: 'destructive', onPress: () => void forget.run() },
      ],
    );
  };

  const learned = settings.data?.learnedSenders ?? 0;

  const isReading = state.available && isEnabled;
  const needsAccess = isReading && !state.granted;
  const isStopped = isReading && state.granted && !state.connected;

  /* The listener's own clock first; the newest stored alert if it has none. */
  const lastAlertAt =
    stats != null && stats.lastCaptureAt > 0
      ? stats.lastCaptureAt
      : (settings.data?.stats.lastAlertAt ?? null);

  const status = !state.available
    ? { head: 'Not available', sub: 'Reading notifications needs Android. You can still paste a payment message yourself.' }
    : !isEnabled
      ? { head: 'Turned off', sub: 'You add every expense yourself' }
      : needsAccess
        ? { head: 'Needs attention', sub: 'Notification access is not allowed' }
        : isStopped
          ? { head: 'Needs attention', sub: 'The listener is not running' }
          : { head: 'Working', sub: lastAlertAt === null ? null : `Last alert read ${alertTime(lastAlertAt)}` };

  const chosenApps = (apps ?? []).filter((app) => chosen.includes(app.packageName));
  const appCount = apps === undefined ? chosen.length : chosenApps.length;
  const retentionDays = settings.data?.retentionDays ?? 30;
  const pending = settings.data?.stats.pending ?? 0;

  const restart = () => {
    captureNative?.requestRebind();
    refresh();
  };

  const closeSheet = (open: boolean) => {
    if (!open) setSheet(null);
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <View className="px-5">
        <ScreenHeader title="Payment detection" onBack={() => router.back()} />
      </View>

      {settings.error !== null ? (
        <ErrorState error={settings.error} onRetry={settings.refetch} />
      ) : settings.data === undefined ? null : (
        <ScrollView
          contentContainerClassName="gap-3.5 px-5 pb-8 pt-3.5"
          showsVerticalScrollIndicator={false}>
          <View className="flex-row items-center justify-between gap-3 rounded-3xl bg-surface px-5 py-3.5">
            <View className="flex-1">
              <Typography accessibilityRole="header" className="type-heading-card">
                {status.head}
              </Typography>
              {status.sub !== null && (
                <Typography type="body" color="muted">
                  {status.sub}
                </Typography>
              )}
            </View>
            <Toggle
              value={isEnabled}
              isDisabled={!state.available || setEnabled.isPending}
              onValueChange={(next) => void toggle(next)}
              accessibilityLabel="Read payment notifications"
            />
          </View>

          {failure !== null && (
            <Typography accessibilityRole="alert" className="type-caption px-1 text-danger">
              {failure}
            </Typography>
          )}

          {needsAccess && (
            <DetectionAlertCard
              title="Nothing is being read"
              body="Finly does not have notification access yet. Allow it on the next screen, then come back."
              action={{
                label: 'Allow notification access',
                onPress: () => captureNative?.openListenerSettings(),
              }}
            />
          )}

          {isStopped && (
            <DetectionAlertCard
              title="Android has stopped the listener"
              body="Opening Finly usually restarts it. If it keeps stopping, allow Finly to run in the background in your phone's battery settings."
              action={{ label: 'Restart listener', onPress: restart }}
            />
          )}

          {stats != null && stats.redacted > 0 && (
            <DetectionAlertCard
              title={
                stats.redacted === 1
                  ? 'Android hid 1 message'
                  : `Android hid ${stats.redacted} messages`
              }
              body={`It thought ${stats.redacted === 1 ? 'it' : 'they'} contained a code. If one was a payment, copy it from your SMS app.`}
              action={{ label: 'Paste a message', onPress: () => navigate('/inbox/paste') }}
            />
          )}

          <GroupCard>
            {isReading && (
              <SettingsRow
                label="Apps Finly reads"
                description={
                  chosenApps.length === 0 ? undefined : chosenApps.map((app) => app.label).join(', ')
                }
                value={appCount === 0 ? 'SMS only' : `SMS + ${appCount}`}
                onPress={() => setSheet('apps')}
              />
            )}
            {isReading && (
              <SettingsRow
                label="Tell me when payments arrive"
                value={settings.data.notify ? 'On' : 'Off'}
                onPress={() => setSheet('notify')}
              />
            )}
            <SettingsRow
              label="Keep checked messages"
              value={retentionLabel(retentionDays)}
              onPress={() => setSheet('retention')}
            />
            <SettingsRow label="Formats you taught" onPress={() => navigate('/settings/templates')} />
          </GroupCard>

          <GroupCard>
            <SettingsRow
              label="Open inbox"
              value={pending > 0 ? `${pending} waiting` : undefined}
              onPress={() => navigate('/inbox')}
            />
            <SettingsRow label="Paste a message" onPress={() => navigate('/inbox/paste')} />
          </GroupCard>

          <GroupCard>
            <ToggleRow
              label="Move doubtful payments to Maybe"
              description={
                settings.data.modelCanDoubt === false
                  ? 'This version is still learning and moves nothing yet.'
                  : 'Payments that read like an offer or a notice wait in Maybe. They still count and can still be confirmed.'
              }
              value={settings.data.detectorEnabled}
              isDisabled={setDetector.isPending}
              onValueChange={(next) => void setDetector.run(next)}
              accessibilityLabel="Move doubtful payments to Maybe"
            />
          </GroupCard>
          <Typography className="type-caption px-5 text-muted">
            {learned === 0
              ? 'Confirming a payment or marking a message “Not a payment” teaches Finly about that sender, on this phone. Discarding teaches nothing.'
              : `Your choices have taught Finly about ${learned} ${learned === 1 ? 'sender' : 'senders'}, on this phone. Discarding teaches nothing.`}
          </Typography>

          {(isReading || learned > 0) && (
            <GroupCard>
              {/* Help, not a status: with detection off it would read as a fault. */}
              {isReading && (
                <SettingsRow
                  label="Detection has gone quiet"
                  description="Check battery settings and access"
                  onPress={() => setSheet('quiet')}
                />
              )}
              {learned > 0 && (
                <SettingsRow
                  label="Reset what Finly learned"
                  onPress={forget.isPending ? undefined : confirmForget}
                />
              )}
            </GroupCard>
          )}

          <Typography type="body" color="muted" className="px-5">
            Messages are read on this phone and never leave it. Nothing becomes an expense until you
            confirm it.
          </Typography>
        </ScrollView>
      )}

      <DetectionAppsSheet
        isOpen={sheet === 'apps'}
        onOpenChange={closeSheet}
        apps={apps}
        chosen={chosen}
        isConnected={state.connected}
        onToggle={toggleApp}
        failure={setPackages.errorMessage}
      />
      <DetectionNotifySheet
        isOpen={sheet === 'notify'}
        onOpenChange={closeSheet}
        value={settings.data?.notify ?? false}
        isDisabled={setNotify.isPending}
        onValueChange={(next) => void toggleNotify(next)}
        failure={setNotify.errorMessage}
        isBlocked={
          notificationPermission.permission?.granted === false &&
          (wasRefused || settings.data?.notify === true)
        }
      />
      <DetectionRetentionSheet
        isOpen={sheet === 'retention'}
        onOpenChange={closeSheet}
        days={retentionDays}
        onSelect={(days) => void setRetention.run(days)}
        onClear={confirmClear}
        failure={setRetention.errorMessage ?? clear.errorMessage}
      />
      <DetectionQuietSheet
        isOpen={sheet === 'quiet'}
        onOpenChange={closeSheet}
        state={state}
        isEnabled={isEnabled}
        stats={stats}
        stored={settings.data?.stats}
        onRestart={restart}
        onReport={() => navigate({ pathname: '/settings/contact', params: { topic: 'detection' } })}
      />
    </SafeAreaView>
  );
}
