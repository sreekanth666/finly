import { Pressable, useWindowDimensions, View } from 'react-native';

import { AmountInput } from './amount-input';
import { Icon } from './icon';
import { Minus, Plus, type LucideIcon } from './icons';

import {
  asMinor,
  entryToMinor,
  formatMinor,
  getActiveCurrency,
  minorToEntry,
  type Minor,
} from '@/domain/money';

/* 500 major units suits rupees; in the other currencies it is too coarse. */
const stepMinor = (): Minor => asMinor(getActiveCurrency().code === 'INR' ? 50_000 : 10_000);

/* The largest amount the field itself accepts: seven whole digits. */
const MAX_MINOR = asMinor(999_999_900);

/* Screen and card padding, the two 56 buttons and the space beside them. */
const AROUND_FIGURE = 40 + 40 + 112 + 8;

function StepButton({
  icon,
  label,
  isDisabled,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  isDisabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      className={`size-14 items-center justify-center rounded-full bg-surface-secondary active:opacity-60 ${isDisabled ? 'opacity-40' : ''}`}>
      <Icon icon={icon} color="link" size={24} strokeWidth={2.4} />
    </Pressable>
  );
}

/** The budget figure, typed or stepped. Stepping down stops at one step. */
export function BudgetStepper({
  entry,
  onChangeEntry,
}: {
  entry: string;
  onChangeEntry: (entry: string) => void;
}) {
  const { width } = useWindowDimensions();
  const step = stepMinor();
  const amount = entryToMinor(entry);
  const words = formatMinor(step, { showFraction: false });

  const set = (next: number) => onChangeEntry(minorToEntry(asMinor(next)));

  return (
    <View className="w-full flex-row items-center justify-between gap-1">
      <StepButton
        icon={Minus}
        label={`Lower by ${words}`}
        isDisabled={amount <= step}
        onPress={() => set(Math.max(step, amount - step))}
      />
      <View className="shrink">
        <AmountInput
          size="md"
          maxWidth={width - AROUND_FIGURE}
          value={entry}
          onChangeValue={onChangeEntry}
          accessibilityLabel="Monthly budget"
        />
      </View>
      <StepButton
        icon={Plus}
        label={`Raise by ${words}`}
        isDisabled={amount >= MAX_MINOR}
        onPress={() => set(Math.min(MAX_MINOR, amount + step))}
      />
    </View>
  );
}
