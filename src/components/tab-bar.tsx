import { Typography } from 'heroui-native';
import type { LucideIcon } from '@/components/icons';
import { forwardRef, type ReactNode } from 'react';
import { Pressable, View, type ViewProps } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './icon';

import type { TabTriggerSlotProps } from 'expo-router/ui';

/* The board's bar: 88 high, of which 20 is the air below the items. */
const ITEMS_HEIGHT = 68;
const MIN_BELOW = 20;
/* Kept clear of the gesture pill when the inset is taller than that air. */
const ABOVE_INSET = 4;

const belowItems = (bottomInset: number): number => Math.max(MIN_BELOW, bottomInset + ABOVE_INSET);

/** How much of the screen the bar takes, for what floats just above it. */
export const tabBarHeight = (bottomInset: number): number =>
  ITEMS_HEIGHT + belowItems(bottomInset);

/**
 * The docked bar. Rendered through `<TabList asChild>`, so the triggers stay
 * direct children of the list — expo-router discovers them by walking the
 * element tree, and a wrapper component would hide them. Anything that is not a
 * `TabTrigger` (the add button) is ignored by that walk, which is what lets it
 * sit between the tabs.
 *
 * It takes layout space under the tab slot, so no screen has to reserve room
 * for it. Hidden while the keyboard is up, where it would otherwise ride up and
 * eat what little room is left. It is hidden with `display: 'none'` rather than
 * unmounted, so the tab state and the triggers survive the keyboard coming and
 * going.
 */
export const TabBar = forwardRef<View, ViewProps & { children: ReactNode }>(
  ({ style, ...props }, ref) => {
    const insets = useSafeAreaInsets();
    const isKeyboardVisible = useKeyboardState((state) => state.isVisible);
    const below = belowItems(insets.bottom);

    return (
      <View
        ref={ref}
        className="flex-row items-center border-t border-border bg-surface px-2 pt-2"
        style={[
          style,
          {
            minHeight: ITEMS_HEIGHT + below,
            paddingBottom: below,
            display: isKeyboardVisible ? 'none' : 'flex',
          },
        ]}
        {...props}
      />
    );
  },
);

TabBar.displayName = 'TabBar';

/* Five equal columns have no room for much larger text. */
const LABEL_MAX_SCALE = 1.2;

/** Spelled out per state so the compiler sees both. */
const TAB = {
  idle: { pill: '', icon: 'muted', label: 'type-nav text-muted' },
  focused: { pill: 'bg-surface-secondary', icon: 'link', label: 'type-nav-active text-link' },
} as const;

export type TabItemProps = TabTriggerSlotProps & {
  icon: LucideIcon;
  label: string;
};

/** A tab: its icon in a pill when focused, its name underneath. */
export const TabItem = forwardRef<View, TabItemProps>(
  ({ icon, label, isFocused, style, ...props }, ref) => {
    const state = isFocused ? TAB.focused : TAB.idle;

    return (
      <Pressable
        ref={ref}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: isFocused }}
        className="min-h-[52px] flex-1 items-center gap-0.5"
        /**
         * TabTrigger injects `flexDirection: 'row'` and `justifyContent:
         * 'space-between'`, which lands after the className styles and lays the
         * icon beside its label. Override it last so they stay stacked.
         */
        style={(pressed) => [
          typeof style === 'function' ? style(pressed) : style,
          { flexDirection: 'column', justifyContent: 'center' },
        ]}
        {...props}>
        {/* Kept as a real view while idle. With a radius and no fill, Android
            flattens it away, and then creates it on focus from only the props
            that changed: a fill with square corners. */}
        <View
          collapsable={false}
          className={`h-8 w-14 items-center justify-center rounded-2xl ${state.pill}`}>
          <Icon icon={icon} color={state.icon} size={22} />
        </View>
        <Typography
          className={state.label}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={LABEL_MAX_SCALE}>
          {label}
        </Typography>
      </Pressable>
    );
  },
);

TabItem.displayName = 'TabItem';

export type AddButtonProps = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
};

/** The centre column: the one filled-accent control in the bar. */
export function AddButton({ icon, label, onPress }: AddButtonProps) {
  return (
    <View className="flex-1 items-center">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        className="h-14 w-[60px] items-center justify-center rounded-[22px] bg-accent active:opacity-80">
        <Icon icon={icon} color="accent-foreground" size={26} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}
