import { Typography } from 'heroui-native';
import { ChevronDown, type LucideIcon } from '@/components/icons';
import { Pressable, View } from 'react-native';

import { Icon } from './icon';

/**
 * What an unselected chip sits on. `soft` is the form chip (Add, New account,
 * Contact); `surface` is the chip on a sheet (Filter); `more` is the chip that
 * opens the full list.
 */
export type ChipTone = 'soft' | 'surface' | 'more';
/** `sm` is for a suggestion, which must not compete with the choices around it. */
export type ChipSize = 'sm' | 'md' | 'lg';

const IDLE: Record<ChipTone, { fill: string; text: string }> = {
  soft: { fill: 'bg-surface-secondary', text: 'text-foreground' },
  surface: { fill: 'bg-surface', text: 'text-foreground' },
  more: { fill: 'bg-surface', text: 'text-link' },
};
const SELECTED = { fill: 'bg-accent', text: 'text-accent-foreground' };

const SIZES: Record<ChipSize, string> = {
  sm: 'min-h-9 rounded-[18px] px-3',
  md: 'min-h-12 rounded-3xl px-4',
  lg: 'min-h-[52px] rounded-[26px] px-4',
};

/* Half the gap between two rows of chips, so neighbours' targets never overlap. */
const SMALL_HIT_SLOP = 4;

export type ChipProps = {
  label: string;
  onPress: () => void;
  selected?: boolean;
  tone?: ChipTone;
  size?: ChipSize;
  icon?: LucideIcon;
  /** The 15px label of a wrapping group; a grid chip keeps 16. */
  compact?: boolean;
  accessibilityLabel?: string;
  /** Layout only. */
  className?: string;
};

export function Chip({
  label,
  onPress,
  selected = false,
  tone = 'soft',
  size = 'md',
  icon,
  compact = false,
  accessibilityLabel,
  className = '',
}: ChipProps) {
  const style = selected ? SELECTED : IDLE[tone];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={size === 'sm' ? SMALL_HIT_SLOP : undefined}
      className={`flex-row items-center justify-center gap-1.5 active:opacity-60 ${SIZES[size]} ${style.fill} ${className}`}>
      {icon && (
        <Icon icon={icon} color={selected ? 'accent-foreground' : 'link'} size={18} />
      )}
      <Typography
        type={compact ? 'body-sm' : 'body'}
        weight={size === 'sm' ? 'medium' : 'semibold'}
        className={`shrink ${size === 'sm' ? 'type-caption ' : ''}${style.text}`}
        numberOfLines={1}>
        {label}
      </Typography>
    </Pressable>
  );
}

export type ChipOption<Id extends string> = { id: Id; label: string; icon?: LucideIcon };

export type ChipWrapProps<Id extends string> = {
  options: readonly ChipOption<Id>[];
  /** null leaves every chip unselected. */
  selectedId: Id | null;
  /** Called with the tapped id, also when it is already selected. */
  onSelect: (id: Id) => void;
  tone?: 'soft' | 'surface';
  size?: ChipSize;
  /** Equal-width grid instead of wrapping to content. */
  columns?: 2 | 3;
  /**
   * A trailing chip that opens the rest of the list ("All 12"). Its words are
   * in the accent colour unless `tone` makes it one more of the chips.
   */
  more?: { label: string; onPress: () => void; tone?: ChipTone };
  accessibilityLabel?: string;
};

/** A single-selection group of chips, wrapped or in a grid. */
export function ChipWrap<Id extends string>({
  options,
  selectedId,
  onSelect,
  tone = 'soft',
  size = 'md',
  columns,
  more,
  accessibilityLabel,
}: ChipWrapProps<Id>) {
  const isGrid = columns !== undefined;
  const chips = options.map((option) => (
    <Chip
      key={option.id}
      label={option.label}
      icon={option.icon}
      selected={option.id === selectedId}
      tone={tone}
      size={size}
      compact={!isGrid}
      onPress={() => onSelect(option.id)}
    />
  ));

  if (more !== undefined) {
    chips.push(
      <Chip
        key="__more"
        label={more.label}
        tone={more.tone ?? 'more'}
        size={size}
        compact={!isGrid}
        onPress={more.onPress}
      />,
    );
  }

  if (!isGrid) {
    return (
      <View accessibilityLabel={accessibilityLabel} className="flex-row flex-wrap gap-2">
        {chips}
      </View>
    );
  }

  /* Rows of equal cells; the last row is padded so its chips keep their width. */
  const rows = Array.from({ length: Math.ceil(chips.length / columns) }, (_, row) =>
    Array.from({ length: columns }, (__, column) => chips[row * columns + column] ?? null),
  );

  return (
    <View accessibilityLabel={accessibilityLabel} className="gap-2">
      {rows.map((cells, row) => (
        <View key={row} className="flex-row gap-2">
          {cells.map((cell, column) => (
            /* A column so the chip stretches to the cell's width. */
            <View key={column} className="flex-1">
              {cell}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export type DropdownChipProps = {
  label: string;
  onPress: () => void;
  /** A filter is applied through this chip. */
  active?: boolean;
  accessibilityLabel?: string;
  className?: string;
};

/** A label and a chevron that opens a choice, as above the Activity list. */
export function DropdownChip({
  label,
  onPress,
  active = false,
  accessibilityLabel,
  className = '',
}: DropdownChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      className={`min-h-12 flex-auto flex-row items-center justify-center gap-1 rounded-3xl px-3 active:opacity-60 ${active ? 'bg-accent' : 'bg-surface-secondary'} ${className}`}>
      <Typography
        type="body-sm"
        weight="semibold"
        className={`shrink ${active ? 'text-accent-foreground' : 'text-soft-foreground'}`}
        numberOfLines={1}>
        {label}
      </Typography>
      <Icon
        icon={ChevronDown}
        color={active ? 'accent-foreground' : 'soft-foreground'}
        size={16}
        strokeWidth={2.4}
      />
    </Pressable>
  );
}
