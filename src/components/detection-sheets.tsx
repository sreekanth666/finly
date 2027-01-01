import { Typography } from 'heroui-native';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Button } from './button';
import { ChipWrap } from './chip';
import { GroupCard } from './group-card';
import { Mail, Plus, Trash2 } from './icons';
import { Sheet } from './sheet';
import { ToggleRow } from './toggle';

import { formatClock, formatDayLabel } from '@/domain/period';
import { RETENTION_CHOICES } from '@/domain/txn-detect';
import {
  captureNative,
  type AppChoice,
  type ListenerState,
  type NativeCaptureStats,
} from '@/features/capture/native';

export const retentionLabel = (days: number) => (days === 365 ? 'A year' : `${days} days`);

const when = (ms: number) => (ms > 0 ? `${formatDayLabel(ms)}, ${formatClock(ms)}` : 'Never');

type Frame = { isOpen: boolean; onOpenChange: (isOpen: boolean) => void };

/* A sheet covers the screen's own error line, so each one repeats it. */
function Failure({ message }: { message: string | null }) {
  if (message === null) return null;
  return (
    <Typography accessibilityRole="alert" className="type-caption px-1 text-danger">
      {message}
    </Typography>
  );
}

function Note({ children }: { children: string }) {
  return <Typography className="type-caption px-1 text-muted">{children}</Typography>;
}

type AppsProps = {
  apps: AppChoice[] | undefined;
  chosen: readonly string[];
  isConnected: boolean;
  onToggle: (packageName: string, next: boolean) => void;
  failure: string | null;
};

/* Its own component so the list of apps on screen is forgotten when the sheet closes. */
function AppList({ apps, chosen, isConnected, onToggle, failure }: AppsProps) {
  const [onScreen, setOnScreen] = useState<{ packageName: string; label: string }[] | null>(null);

  const findOnScreen = async () => {
    try {
      const found = (await captureNative?.listActivePackages()) ?? [];
      setOnScreen(found.filter((app) => !chosen.includes(app.packageName)));
    } catch {
      setOnScreen([]);
    }
  };

  return (
    <>
      <GroupCard>
        <ToggleRow
          label="SMS app"
          description="Always read — this is where bank alerts arrive"
          value
          isDisabled
          onValueChange={() => undefined}
        />
        {(apps ?? []).map((app) => (
          <ToggleRow
            key={app.packageName}
            label={app.label}
            description={app.isCurated ? undefined : app.packageName}
            value={chosen.includes(app.packageName)}
            onValueChange={(next) => onToggle(app.packageName, next)}
          />
        ))}
      </GroupCard>

      {onScreen === null ? (
        <Button
          icon={Plus}
          label="Add an app from your notifications"
          tone="secondary"
          isDisabled={!isConnected}
          onPress={() => void findOnScreen()}
        />
      ) : (
        <View className="gap-2">
          <Note>
            {onScreen.length === 0
              ? 'No other app has a notification showing right now. Wait for a payment alert from it, then try again.'
              : 'Apps with a notification showing now. Pick the one your payment alert came from.'}
          </Note>
          {onScreen.map((app) => (
            <Pressable
              key={app.packageName}
              accessibilityRole="button"
              accessibilityLabel={`Read notifications from ${app.label}`}
              onPress={() => {
                onToggle(app.packageName, true);
                setOnScreen(null);
              }}
              className="min-h-14 justify-center rounded-[20px] bg-surface px-[18px] py-2 active:opacity-60">
              <Typography type="body" weight="semibold">
                {app.label}
              </Typography>
              <Typography className="type-caption text-muted">{app.packageName}</Typography>
            </Pressable>
          ))}
          <Button label="Done" tone="secondary" onPress={() => setOnScreen(null)} />
        </View>
      )}

      <Failure message={failure} />
    </>
  );
}

export function DetectionAppsSheet({ isOpen, onOpenChange, ...props }: Frame & AppsProps) {
  return (
    <Sheet isOpen={isOpen} onOpenChange={onOpenChange} title="Apps Finly reads" size="80%">
      <AppList {...props} />
    </Sheet>
  );
}

export function DetectionNotifySheet({
  isOpen,
  onOpenChange,
  value,
  isDisabled,
  onValueChange,
  failure,
  isBlocked,
}: Frame & {
  value: boolean;
  isDisabled: boolean;
  onValueChange: (next: boolean) => void;
  failure: string | null;
  /** Android refuses notifications, so none can be shown. */
  isBlocked: boolean;
}) {
  return (
    <Sheet isOpen={isOpen} onOpenChange={onOpenChange} title="While Finly is closed" size="45%">
      <GroupCard>
        <ToggleRow
          label="Tell me when payments arrive"
          description="A count only — never an amount or a payee"
          value={value}
          isDisabled={isDisabled}
          onValueChange={onValueChange}
        />
      </GroupCard>
      {isBlocked && (
        <View className="gap-3.5 rounded-3xl bg-amber px-5 pb-5 pt-[18px]">
          <Typography type="body" className="text-amber-foreground">
            Notifications are turned off for Finly. Allow them in your phone’s settings, then come back here.
          </Typography>
          <Button label="Open settings" tone="amber" onPress={() => void Linking.openSettings()} />
        </View>
      )}
      <Failure message={failure} />
    </Sheet>
  );
}

export function DetectionRetentionSheet({
  isOpen,
  onOpenChange,
  days,
  onSelect,
  onClear,
  failure,
}: Frame & {
  days: number;
  onSelect: (days: number) => void;
  onClear: () => void;
  failure: string | null;
}) {
  return (
    <Sheet isOpen={isOpen} onOpenChange={onOpenChange} title="Keep checked messages">
      <ChipWrap
        tone="surface"
        columns={2}
        options={RETENTION_CHOICES.map((choice) => ({
          id: String(choice),
          label: retentionLabel(choice),
        }))}
        selectedId={String(days)}
        onSelect={(id) => onSelect(Number(id))}
      />
      <Note>
        After that, a reviewed message is deleted for good, and so are offers, OTPs and reminders
        nobody opened. Confirmed expenses keep their own copy of the message. Payments still waiting
        are never cleared by age.
      </Note>
      <Button icon={Trash2} label="Clear the inbox now" tone="danger" onPress={onClear} />
      <Failure message={failure} />
    </Sheet>
  );
}

/** Why detection may have stopped, what it has been doing, and where to report it. */
export function DetectionQuietSheet({
  isOpen,
  onOpenChange,
  state,
  isEnabled,
  stats,
  stored,
  onRestart,
  onReport,
}: Frame & {
  state: ListenerState;
  isEnabled: boolean;
  stats: NativeCaptureStats | null | undefined;
  stored: { messages: number; pending: number } | undefined;
  onRestart: () => void;
  onReport: () => void;
}) {
  const lines = [
    `Notification access: ${state.granted ? 'allowed' : 'not allowed'}`,
    `Listener: ${state.connected ? 'running' : 'not running'}`,
    ...(stats == null
      ? []
      : [
          `Last payment alert read: ${when(stats.lastCaptureAt)}`,
          `Last started: ${when(stats.lastConnectedAt)}`,
          `Set aside as not payments: ${stats.rejected} · Hidden by Android: ${stats.redacted} · Unreadable: ${stats.unreadable}`,
        ]),
    ...(stored === undefined
      ? []
      : [`Stored now: ${stored.messages} messages, ${stored.pending} waiting`]),
  ];

  return (
    <Sheet isOpen={isOpen} onOpenChange={onOpenChange} title="Detection has gone quiet" size="80%">
      <Typography type="body" className="px-1">
        On Xiaomi, Oppo, Vivo, OnePlus and Realme phones, battery savers often stop apps that read
        notifications. If detection goes quiet, set Finly’s battery use to Unrestricted in your
        phone’s app settings.
      </Typography>
      <View className="gap-1.5 rounded-3xl bg-surface p-5">
        {lines.map((line) => (
          <Typography key={line} className="type-caption text-muted">
            {line}
          </Typography>
        ))}
      </View>
      {isEnabled && !state.granted && (
        <Button
          label="Allow notification access"
          onPress={() => captureNative?.openListenerSettings()}
        />
      )}
      {isEnabled && state.granted && !state.connected && (
        <Button label="Restart listener" onPress={onRestart} />
      )}
      <Button
        icon={Mail}
        label="Report a detection problem"
        tone="secondary"
        onPress={() => {
          onOpenChange(false);
          onReport();
        }}
      />
    </Sheet>
  );
}
