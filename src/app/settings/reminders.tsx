import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { Typography } from 'heroui-native';
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { Button } from '@/components/button';
import { ErrorState } from '@/components/error-state';
import { GroupCard } from '@/components/group-card';
import { SettingsRow } from '@/components/settings-row';
import { SettingsScreenFrame } from '@/components/settings-screen';
import { ToggleRow } from '@/components/toggle';
import { displayReminderTime, REMINDER_DAYS, type ReminderTime } from '@/domain/reminders';
import {
  useReminderPermission,
  useReminderSettings,
  useSetReminderEnabled,
  useSetReminderTime,
} from '@/features/reminders/hooks';
import { useAppColor } from '@/theme';

/** A Date on today's calendar at `time`, which is all the picker wants to be seeded with. */
const dateAt = ({ hour, minute }: ReminderTime): Date => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute);
};

export default function RemindersSettingsScreen() {
  const settings = useReminderSettings();
  const { permission, request } = useReminderPermission();
  const setEnabled = useSetReminderEnabled();
  const setTime = useSetReminderTime();
  const accentColor = useAppColor('accent');

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  /* Set when switching on was refused, so the explanation shows even though
     the switch — correctly — stayed off. */
  const [wasRefused, setWasRefused] = useState(false);

  const isEnabled = settings.data?.enabled ?? false;
  const time = settings.data?.time;

  /*
   * The setting and the OS permission are two facts, and they can disagree: a
   * backup restored onto a new phone brings the setting but not the
   * permission. The sync never schedules without permission, so this is the
   * only place that disagreement becomes visible — and fixable.
   */
  const isBlocked = permission?.granted === false && (isEnabled || wasRefused);

  const toggle = async (next: boolean) => {
    if (!next) {
      setWasRefused(false);
      await setEnabled.run(false);
      return;
    }

    /* Asked on the first switch-on rather than at launch, when the reason for
       it is on screen. Once refused, the OS stops showing the prompt and this
       resolves straight away with `granted: false`. */
    const result = permission?.granted === true ? permission : await request();
    if (!result.granted) {
      setWasRefused(true);
      return;
    }
    setWasRefused(false);
    await setEnabled.run(true);
  };

  const saveTime = (date: Date) => {
    void setTime.run({ hour: date.getHours(), minute: date.getMinutes() });
  };

  const failure = setEnabled.errorMessage ?? setTime.errorMessage;

  return (
    <SettingsScreenFrame title="Reminders">
      {settings.error !== null ? (
        <ErrorState error={settings.error} onRetry={settings.refetch} />
      ) : (
        <GroupCard>
          <ToggleRow
            label="Remind me to log"
            description="Once a day — skipped on days you’ve already added something."
            value={isEnabled}
            isDisabled={settings.data === undefined || setEnabled.isPending}
            onValueChange={(next) => void toggle(next)}
            accessibilityLabel="Daily reminder to log expenses"
          />

          {/* iOS draws the picker inline and reports every turn of the wheel,
              so it stays mounted as the compact control. Android opens a dialog
              on mount that reports once, so it is mounted on press and removed
              when it answers — the pattern the expense form's date uses. */}
          {isEnabled &&
            time !== undefined &&
            (Platform.OS === 'ios' ? (
              /* A plain row: a pressable one would swallow the picker for
                 VoiceOver. */
              <View className="min-h-[54px] flex-row items-center justify-between gap-3 py-2">
                <Typography type="body">Time</Typography>
                <DateTimePicker
                  value={dateAt(time)}
                  mode="time"
                  display="compact"
                  accentColor={accentColor}
                  onValueChange={(_event, date) => saveTime(date)}
                />
              </View>
            ) : (
              <SettingsRow
                label="Time"
                value={displayReminderTime(time)}
                accessibilityLabel={`Reminder time, ${displayReminderTime(time)}. Change`}
                onPress={() => setIsPickerOpen(true)}
              />
            ))}
        </GroupCard>
      )}

      {Platform.OS !== 'ios' && isPickerOpen && time !== undefined && (
        <DateTimePicker
          value={dateAt(time)}
          mode="time"
          is24Hour={false}
          accentColor={accentColor}
          onValueChange={(_event, date) => {
            setIsPickerOpen(false);
            saveTime(date);
          }}
          onDismiss={() => setIsPickerOpen(false)}
        />
      )}

      {isBlocked && (
        <View className="gap-3.5 rounded-3xl bg-amber px-5 pb-5 pt-[18px]">
          <Typography type="body" className="text-amber-foreground">
            Notifications are turned off for Finly, so no reminder can be shown. Allow them in your
            phone’s settings, then come back here.
          </Typography>
          <Button label="Open settings" tone="amber" onPress={() => void Linking.openSettings()} />
        </View>
      )}

      {failure !== null && (
        <Typography accessibilityRole="alert" className="type-caption px-1 text-danger">
          {failure}
        </Typography>
      )}

      <Typography className="type-caption px-5 text-muted">
        {`Scheduled on this phone, with nothing sent anywhere. Finly lines up the next ${REMINDER_DAYS} days each time you open it, so if it goes unopened for that long the reminders stop until you come back.`}
      </Typography>
    </SettingsScreenFrame>
  );
}
