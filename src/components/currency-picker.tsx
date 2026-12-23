import { Typography } from 'heroui-native';
import { Check } from '@/components/icons';
import { Pressable, View } from 'react-native';

import { GroupCard } from './group-card';
import { Icon } from './icon';

import { CURRENCIES, formatMinor, type Currency, type CurrencyCode } from '@/domain/money';
import { asMinor } from '@/domain/money';

const SAMPLE = asMinor(12405050);

export type CurrencyPickerProps = {
  selected: CurrencyCode;
  onSelect: (currency: Currency) => void;
};

/**
 * Picks the app's display currency, showing each option formatted as itself.
 *
 * The sample matters: grouping differs between them, and ₹1,24,050.50 beside
 * $124,050.50 makes that visible in a way a symbol on its own would not.
 */
export function CurrencyPicker({ selected, onSelect }: CurrencyPickerProps) {
  return (
    <GroupCard>
      {Object.values(CURRENCIES).map((currency) => {
        const isSelected = currency.code === selected;

        return (
          <Pressable
            key={currency.code}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={`${currency.name}, shown as ${formatMinor(SAMPLE, { currency })}`}
            onPress={() => onSelect(currency)}
            className="min-h-16 flex-row items-center gap-3 py-2 active:opacity-60">
            <View className="min-w-11">
              <Typography type="body" weight="semibold">
                {currency.code}
              </Typography>
            </View>

            <View className="flex-1">
              <Typography type="body" numberOfLines={1}>
                {currency.name}
              </Typography>
              <Typography className="type-caption text-muted">
                {formatMinor(SAMPLE, { currency })}
              </Typography>
            </View>

            {isSelected && <Icon icon={Check} color="link" size={24} strokeWidth={2.4} />}
          </Pressable>
        );
      })}
    </GroupCard>
  );
}
