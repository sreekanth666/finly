import { Typography } from 'heroui-native';
import { ChevronRight, type LucideIcon } from '@/components/icons';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from './icon';

import type { AppColor } from '@/theme';

export type SettingsRowProps = {
  label: string;
  /**
   * Omit inside a `GroupCard`, which pads and divides its rows. Given, the row
   * does both itself, for a card drawn by hand.
   */
  isFirst?: boolean;
  /** A bare 22px glyph; no tile behind it. */
  icon?: LucideIcon;
  iconTone?: AppColor;
  /** Right-hand detail: the current value, a count, a version. */
  value?: string;
  /** Replaces the value and chevron entirely — a switch, a pair of buttons. */
  trailing?: ReactNode;
  description?: string;
  /** The label in red, for a destructive action. */
  isDestructive?: boolean;
  onPress?: () => void;
  /** Used only by the hidden dev-seed action on the About row. */
  onLongPress?: () => void;
  accessibilityLabel?: string;
};

/** One line of a settings list: label (and description) · value · chevron. */
export function SettingsRow({
  label,
  isFirst,
  icon,
  iconTone = 'link',
  value,
  trailing,
  description,
  isDestructive = false,
  onPress,
  onLongPress,
  accessibilityLabel,
}: SettingsRowProps) {
  const own = isFirst === undefined ? '' : isFirst ? 'px-5' : 'border-t border-border px-5';
  const height = description === undefined ? 'min-h-[54px]' : 'min-h-16';

  return (
    <Pressable
      accessibilityRole={(onPress ?? onLongPress) ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      disabled={!onPress && !onLongPress}
      onPress={onPress}
      onLongPress={onLongPress}
      className={`flex-row items-center gap-3 py-2 active:opacity-60 ${height} ${own}`}>
      {icon && <Icon icon={icon} color={iconTone} size={22} />}

      <View className="flex-1">
        <Typography type="body" className={isDestructive ? 'text-danger' : undefined}>
          {label}
        </Typography>
        {description !== undefined && (
          <Typography className="type-caption text-muted">{description}</Typography>
        )}
      </View>

      {trailing ?? (
        <View className="max-w-[55%] flex-row items-center gap-1.5">
          {!!value && (
            <Typography type="body" color="muted" className="shrink" numberOfLines={1}>
              {value}
            </Typography>
          )}
          {onPress && <Icon icon={ChevronRight} color="muted" size={18} />}
        </View>
      )}
    </Pressable>
  );
}

export type PickerRowProps = {
  /** The small caption over the value: "Paid from". */
  label: string;
  value: string;
  onPress: () => void;
  accessibilityLabel?: string;
};

/** A form field that opens a picker: a 60 card with its value and a chevron. */
export function PickerRow({ label, value, onPress, accessibilityLabel }: PickerRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${label}: ${value}`}
      onPress={onPress}
      className="min-h-[60px] flex-row items-center justify-between gap-3 rounded-[20px] bg-surface py-2 pr-4 pl-[18px] active:opacity-60">
      <View className="flex-1">
        <Typography className="type-caption text-muted">{label}</Typography>
        <Typography type="body" weight="semibold" numberOfLines={1}>
          {value}
        </Typography>
      </View>
      <Icon icon={ChevronRight} color="foreground" size={20} />
    </Pressable>
  );
}
