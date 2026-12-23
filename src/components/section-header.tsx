import { Typography } from 'heroui-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

export type SectionHeaderProps = {
  label: string;
  /** Right-hand slot — a string is set in the muted 15; or a pressable action. */
  trailing?: ReactNode;
  /** `muted` is the smaller day heading of the feed. */
  tone?: 'default' | 'muted';
};

/**
 * The label-left / action-right row above a card, indented to line up with the
 * card's content. Shared so the feed screens keep the same rhythm.
 */
export function SectionHeader({ label, trailing, tone = 'default' }: SectionHeaderProps) {
  return (
    <View className="flex-row items-center justify-between gap-3 px-5">
      <Typography
        accessibilityRole="header"
        className={`shrink ${tone === 'muted' ? 'type-body-sm text-muted' : 'type-heading'}`}>
        {label}
      </Typography>
      {typeof trailing === 'string' ? (
        <Typography className="type-body-sm text-muted">{trailing}</Typography>
      ) : (
        trailing
      )}
    </View>
  );
}
