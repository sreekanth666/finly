import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';

import { GroupCard } from './group-card';
import { Icon } from './icon';
import { SettingsRow } from './settings-row';

import { ChevronDown, ChevronUp } from '@/components/icons';

export type InboxLinksProps = {
  /** While marking, only the ignored row stays: the others would leave the screen. */
  isSelecting: boolean;
  onPaste: () => void;
  onSettings: () => void;
  ignoredCount: number;
  isIgnoredOpen: boolean;
  onToggleIgnored: () => void;
};

/** The card under the waiting payments: the other ways in, and what was ignored. */
export function InboxLinks({ isSelecting, onPaste, onSettings, ignoredCount, isIgnoredOpen, onToggleIgnored }: InboxLinksProps) {
  if (isSelecting && ignoredCount === 0) return null;

  return (
    <GroupCard className="px-5">
      {!isSelecting && <SettingsRow label="Paste a bank message" onPress={onPaste} />}
      {!isSelecting && <SettingsRow label="Detection settings" onPress={onSettings} />}
      {ignoredCount > 0 && (
        /* Its own row: `SettingsRow` cannot say it is expanded. */
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isIgnoredOpen }}
          accessibilityLabel={`Ignored messages, ${ignoredCount}`}
          onPress={onToggleIgnored}
          className="min-h-[54px] flex-row items-center justify-between gap-3 py-2 active:opacity-60">
          <Typography type="body" className="flex-1">
            Ignored messages
          </Typography>
          <View className="flex-row items-center gap-1.5">
            <Typography type="body" color="muted">
              {ignoredCount}
            </Typography>
            <Icon icon={isIgnoredOpen ? ChevronUp : ChevronDown} color="muted" size={18} />
          </View>
        </Pressable>
      )}
    </GroupCard>
  );
}
