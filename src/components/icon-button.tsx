import type { LucideIcon } from '@/components/icons';
import { Pressable, type PressableProps } from 'react-native';

import { Icon } from './icon';

import type { AppColor } from '@/theme';

export type IconButtonProps = PressableProps & {
  icon: LucideIcon;
  /** Announced to screen readers — icon-only controls need it. */
  label: string;
  color?: AppColor;
  size?: number;
  className?: string;
};

/** A 48 target with no fill or border: back, close and header actions. */
export function IconButton({
  icon,
  label,
  color = 'foreground',
  size = 24,
  className = '',
  ...props
}: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`size-12 items-center justify-center rounded-full active:opacity-60 ${className}`}
      {...props}>
      <Icon icon={icon} color={color} size={size} strokeWidth={2.2} />
    </Pressable>
  );
}
