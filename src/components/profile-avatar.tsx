import { Typography } from 'heroui-native';
import { User } from '@/components/icons';
import { View } from 'react-native';

import { Icon } from './icon';

import { initialsOf } from '@/domain/profile';

export type ProfileAvatarProps = {
  /** Null when the name has never been set — the step is skippable. */
  name: string | null;
  size?: 'sm' | 'lg';
};

/*
 * Spelled out per size rather than built from a template, so the CSS compiler
 * can see every utility this component can render — the same reason
 * FilterChipBar does it.
 */
const SIZES = {
  sm: { frame: 'size-12 rounded-full', text: 'body', icon: 22 },
  lg: { frame: 'size-24 rounded-full', text: 'h2', icon: 40 },
} as const;

/**
 * Initials on the soft fill, or a neutral glyph when there is no name.
 *
 * The nameless state is not a failure — every onboarding step is skippable —
 * so it gets a muted glyph, and reads as "not set" instead of as a broken
 * avatar.
 */
export function ProfileAvatar({ name, size = 'sm' }: ProfileAvatarProps) {
  const initials = name === null ? null : initialsOf(name);
  const { frame, text, icon } = SIZES[size];

  if (initials === null) {
    return (
      <View className={`${frame} items-center justify-center bg-surface-secondary`}>
        <Icon icon={User} color="muted" size={icon} />
      </View>
    );
  }

  return (
    <View className={`${frame} items-center justify-center bg-surface-secondary`}>
      <Typography
        type={text}
        weight="bold"
        className="text-soft-foreground"
        maxFontSizeMultiplier={1.3}>
        {initials}
      </Typography>
    </View>
  );
}
