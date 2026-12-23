import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, withTiming } from 'react-native-reanimated';

/** Track 56 less the 4 padding at each end and the 24 thumb. */
const TRAVEL = 24;
const TIMING = { duration: 160, reduceMotion: ReduceMotion.System };

/** The drawing only; whatever presses it carries the switch role. */
function Track({ value }: { value: boolean }) {
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: withTiming(value ? TRAVEL : 0, TIMING) }],
  }));

  return (
    <View className={`h-8 w-14 rounded-2xl p-1 ${value ? 'bg-accent' : 'bg-control-off'}`}>
      <Animated.View className="size-6 rounded-full bg-accent-foreground" style={thumb} />
    </View>
  );
}

export type ToggleProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  isDisabled?: boolean;
};

/** A bare switch in a 60x48 target. Prefer `ToggleRow` where there is a label. */
export function Toggle({ value, onValueChange, accessibilityLabel, isDisabled = false }: ToggleProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={() => onValueChange(!value)}
      className={`h-12 w-[60px] items-center justify-center ${isDisabled ? 'opacity-40' : ''}`}>
      <Track value={value} />
    </Pressable>
  );
}

export type ToggleRowProps = {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  isDisabled?: boolean;
  /**
   * A card of its own (radius 20), as on the expense forms. Leave off inside a
   * `GroupCard`, which supplies the fill and padding.
   */
  card?: boolean;
  /** The 66 row of Contact, whose descriptions run longer. */
  tall?: boolean;
  accessibilityLabel?: string;
};

/** Label, optional explanation and a switch; the whole row toggles. */
export function ToggleRow({
  label,
  description,
  value,
  onValueChange,
  isDisabled = false,
  card = false,
  tall = false,
  accessibilityLabel,
}: ToggleRowProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={
        accessibilityLabel ?? (description === undefined ? label : `${label}. ${description}`)
      }
      accessibilityState={{ checked: value, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={() => onValueChange(!value)}
      className={`${tall ? 'min-h-[66px]' : 'min-h-[60px]'} flex-row items-center justify-between gap-3 py-2 ${card ? 'rounded-[20px] bg-surface pr-4 pl-[18px]' : ''} ${isDisabled ? 'opacity-40' : ''}`}>
      <View className="flex-1">
        <Typography type="body" weight="medium">
          {label}
        </Typography>
        {description !== undefined && (
          <Typography className="type-caption text-muted">{description}</Typography>
        )}
      </View>
      <Track value={value} />
    </Pressable>
  );
}
