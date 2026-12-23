import { Typography } from 'heroui-native';
import { ChevronDown } from '@/components/icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from './icon';
import { MonthPickerSheet } from './month-picker-sheet';
import { ProfileAvatar } from './profile-avatar';

import type { PeriodResult } from '@/domain/budget';
import { formatPeriodLong, formatPeriodMonth, type PeriodKey } from '@/domain/period';
import { useNavigateOnce } from '@/features/navigation/hooks';
import { useProfileName } from '@/features/profile/hooks';

export type HomeHeaderProps = {
  /** The month on screen. */
  period: PeriodKey;
  /** Every month on record, oldest first. */
  periods: readonly PeriodResult[];
  /** Whether the month on screen is in the same calendar year as today. */
  isThisYear: boolean;
  onSelectPeriod: (period: PeriodKey) => void;
};

/**
 * Which month this is, as the control that changes it, and the avatar.
 *
 * The month name opens a list of every month with what each one cost, which
 * reaches any of them in two taps where stepping with arrows took one per
 * month. The avatar is the only way into Settings.
 */
export function HomeHeader({ period, periods, isThisYear, onSelectPeriod }: HomeHeaderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigateOnce();
  /* A failed read falls back to the nameless glyph, which still opens Settings. */
  const name = useProfileName().data ?? null;

  const month = isThisYear ? formatPeriodMonth(period) : formatPeriodLong(period);

  return (
    <View className="flex-row items-center justify-between gap-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${month}. Choose a month`}
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen(true)}
        className="min-h-12 shrink flex-row items-center gap-1.5 active:opacity-60">
        <Typography className="type-title shrink text-foreground" numberOfLines={1}>
          {month}
        </Typography>
        <Icon icon={ChevronDown} color="foreground" size={20} strokeWidth={2.2} />
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Profile and settings"
        onPress={() => navigate('/settings')}
        className="active:opacity-60">
        <ProfileAvatar name={name} />
      </Pressable>

      <MonthPickerSheet
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        periods={periods}
        selected={period}
        onSelect={onSelectPeriod}
      />
    </View>
  );
}
