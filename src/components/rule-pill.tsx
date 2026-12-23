import { Typography } from 'heroui-native';
import { Pressable } from 'react-native';

import { Icon } from './icon';
import { ChevronDown } from './icons';

export type RulePillProps = {
  label: string;
  /** What the pill chooses, for screen readers: "Category". */
  name: string;
  onPress: () => void;
};

/** A word of the rule's sentence that can be changed. */
export function RulePill({ label, name, onPress }: RulePillProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}: ${label}. Change`}
      onPress={onPress}
      className="min-h-12 max-w-full flex-row items-center gap-1 rounded-3xl bg-surface-secondary pr-3.5 pl-[18px] active:opacity-60">
      <Typography type="h4" weight="semibold" className="shrink text-link" numberOfLines={2}>
        {label}
      </Typography>
      <Icon icon={ChevronDown} color="link" size={18} strokeWidth={2.4} />
    </Pressable>
  );
}
