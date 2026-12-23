import { Typography } from 'heroui-native';
import { ChevronLeft, type LucideIcon } from '@/components/icons';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { IconButton } from './icon-button';

export type ScreenHeaderProps = {
  /**
   * A tab title is set in a subset font: fixed strings only. A pushed title may
   * be user text (a card's name) and is truncated.
   */
  title?: string;
  /** The screen's own action at the end of the row. */
  trailing?: ReactNode;
  /** Gives the pushed form: a back button and the smaller title. */
  onBack?: () => void;
  /** Chevron by default; `X` for a task being abandoned. */
  backIcon?: LucideIcon;
  backLabel?: string;
  /** Forces the pushed title size where there is no back button. */
  variant?: 'tab' | 'pushed';
};

/**
 * The 48 row a screen opens with. It has no side padding of its own: the screen
 * pads by 20, and the back button pulls itself 12 further left.
 */
export function ScreenHeader({
  title,
  trailing,
  onBack,
  backIcon = ChevronLeft,
  backLabel = 'Back',
  variant = onBack === undefined ? 'tab' : 'pushed',
}: ScreenHeaderProps) {
  return (
    <View className="min-h-12 flex-row items-center justify-between gap-1">
      {onBack !== undefined && (
        <IconButton icon={backIcon} label={backLabel} onPress={onBack} className="-ml-3" />
      )}
      <Typography
        accessibilityRole="header"
        className={`flex-1 ${variant === 'tab' ? 'type-title-tab' : 'type-title'}`}
        numberOfLines={1}>
        {title}
      </Typography>
      {trailing}
    </View>
  );
}
