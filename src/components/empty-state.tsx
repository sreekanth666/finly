import { Typography } from 'heroui-native';
import type { LucideIcon } from '@/components/icons';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from './button';
import { Icon } from './icon';

/** How loud the circle above a message is. */
const CIRCLES = {
  accent: { fill: 'bg-accent', color: 'accent-foreground' },
  danger: { fill: 'bg-surface-secondary', color: 'danger' },
} as const;

/** The 88 circle, shared by the empty, error, not-found and done states. */
export function StateCircle({
  icon,
  tone = 'accent',
}: {
  icon: LucideIcon;
  tone?: keyof typeof CIRCLES;
}) {
  return (
    <View className={`mb-2.5 size-[88px] items-center justify-center rounded-full ${CIRCLES[tone].fill}`}>
      <Icon icon={icon} color={CIRCLES[tone].color} size={44} strokeWidth={2.4} />
    </View>
  );
}

/** Circle, title, sentence, then whatever can be done about it. */
export function StateMessage({
  icon,
  tone,
  title,
  description,
  children,
}: {
  icon?: LucideIcon;
  tone?: keyof typeof CIRCLES;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <View className="items-center gap-2.5">
      {icon && <StateCircle icon={icon} tone={tone} />}
      <Typography accessibilityRole="header" className="type-total text-center">
        {title}
      </Typography>
      <Typography type="h5" weight="normal" className="text-center text-muted">
        {description}
      </Typography>
      {children}
    </View>
  );
}

export type EmptyStateProps = {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: { label: string; icon?: LucideIcon; onPress: () => void };
};

/**
 * Shared empty state.
 *
 * "Nothing here yet" and "nothing matches this filter" are different situations
 * and want different copy — the first invites you to add something, the second
 * to widen the filter. Callers pass both, which is why this takes a description
 * rather than deriving one.
 */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <View className="px-8 py-16">
      <StateMessage icon={icon} title={title} description={description}>
        {action && (
          <View className="pt-3">
            <Button
              label={action.label}
              icon={action.icon}
              tone="secondary"
              size="sm"
              onPress={action.onPress}
            />
          </View>
        )}
      </StateMessage>
    </View>
  );
}
