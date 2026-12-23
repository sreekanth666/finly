import { Typography } from 'heroui-native';
import type { LucideIcon } from '@/components/icons';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Icon } from './icon';

import { useAppColor, type AppColor } from '@/theme';

export type ButtonTone = 'primary' | 'secondary' | 'text' | 'danger' | 'amber' | 'highlight';
/** `lg` matches a secondary button to the main one it stands beside. */
export type ButtonSize = 'sm' | 'md' | 'lg';

type Tone = {
  /** Empty for the tones that are only words. */
  fill: string;
  label: string;
  color: AppColor;
  /** The `md` height and radius. */
  shape: string;
  type: 'type-cta' | 'type-button';
};

/**
 * Class strings are spelled out per tone rather than built from a template,
 * so the CSS compiler can see every utility this component can render.
 *
 * Width is left to the caller: in a column the button stretches, in a row it
 * sizes to its content. `className` takes the layout (`flex-1`) when not.
 */
const TONES: Record<ButtonTone, Tone> = {
  primary: {
    fill: 'bg-accent',
    label: 'text-accent-foreground',
    color: 'accent-foreground',
    shape: 'min-h-14 rounded-[28px] px-5 py-2',
    type: 'type-cta',
  },
  secondary: {
    fill: 'bg-surface-secondary',
    label: 'text-soft-foreground',
    color: 'soft-foreground',
    shape: 'min-h-[52px] rounded-[26px] px-5 py-2',
    type: 'type-button',
  },
  text: {
    fill: '',
    label: 'text-link',
    color: 'link',
    shape: 'min-h-12 rounded-3xl px-3',
    type: 'type-button',
  },
  danger: {
    fill: '',
    label: 'text-danger',
    color: 'danger',
    shape: 'min-h-12 rounded-3xl px-3',
    type: 'type-button',
  },
  /* For an amber card, where the card's own text colour is the fill. */
  amber: {
    fill: 'bg-amber-foreground',
    label: 'text-amber-button-foreground',
    color: 'amber-button-foreground',
    shape: 'min-h-[52px] rounded-[28px] px-5 py-2',
    type: 'type-cta',
  },
  /* The amber call to action on a hero card. */
  highlight: {
    fill: 'bg-hero-amber',
    label: 'text-on-amber',
    color: 'on-amber',
    shape: 'min-h-14 rounded-[28px] px-5 py-2',
    type: 'type-cta',
  },
};

/* The compact pill; a text button drops its padding so it lines up with an edge. */
const COMPACT = { filled: 'min-h-12 rounded-3xl px-[22px]', bare: 'min-h-12 rounded-3xl px-1' };

export type ButtonProps = {
  label: string;
  onPress: () => void;
  tone?: ButtonTone;
  /** `sm` is the compact 48 pill. */
  size?: ButtonSize;
  icon?: LucideIcon;
  iconPosition?: 'start' | 'end';
  /** A second line under the label, for a pair of choices that need explaining. */
  description?: string;
  isDisabled?: boolean;
  /** Shows a spinner and ignores presses while something is being written. */
  isBusy?: boolean;
  /** Announced to screen readers when the visible label is abbreviated. */
  accessibilityLabel?: string;
  /** Layout only: `flex-1`, `self-stretch`, a margin. */
  className?: string;
};

export function Button({
  label,
  onPress,
  tone = 'primary',
  size = 'md',
  icon,
  iconPosition = 'start',
  description,
  isDisabled = false,
  isBusy = false,
  accessibilityLabel,
  className = '',
}: ButtonProps) {
  const style = TONES[tone];
  const isBare = style.fill === '';
  const off = isDisabled && !isBusy;

  const fill = off && !isBare ? 'bg-surface-tertiary' : style.fill;
  const text = off ? 'text-muted' : style.label;
  const color: AppColor = off ? 'muted' : style.color;
  const spinner = useAppColor(color);

  const shape =
    description !== undefined
      ? 'min-h-[68px] rounded-[22px] px-3 py-2'
      : size === 'sm'
        ? isBare
          ? COMPACT.bare
          : COMPACT.filled
        : size === 'lg'
          ? 'min-h-14 rounded-[28px] px-5 py-2'
          : style.shape;
  const type = size === 'sm' ? 'type-button' : style.type;

  const glyph = icon && !isBusy && <Icon icon={icon} color={color} size={20} strokeWidth={2.4} />;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? (description === undefined ? label : `${label}. ${description}`)
      }
      accessibilityState={{ disabled: isDisabled || isBusy, busy: isBusy }}
      disabled={isDisabled || isBusy}
      onPress={onPress}
      className={`flex-row items-center justify-center gap-2 active:opacity-60 ${shape} ${fill} ${className}`}>
      {isBusy && <ActivityIndicator size="small" color={spinner} />}
      {iconPosition === 'start' && glyph}
      <View className="shrink items-center">
        <Typography className={`${type} text-center ${text}`} numberOfLines={2}>
          {label}
        </Typography>
        {description !== undefined && (
          <Typography className="type-caption text-center text-muted">{description}</Typography>
        )}
      </View>
      {iconPosition === 'end' && glyph}
    </Pressable>
  );
}
