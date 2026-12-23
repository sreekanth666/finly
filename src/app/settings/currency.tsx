import { Typography } from 'heroui-native';
import { TriangleAlert } from '@/components/icons';
import { Alert, View } from 'react-native';

import { CurrencyPicker } from '@/components/currency-picker';
import { ErrorState } from '@/components/error-state';
import { Icon } from '@/components/icon';
import { SettingsScreenFrame } from '@/components/settings-screen';
import { useDbQuery } from '@/db/live';
import { getCurrency, setCurrency } from '@/db/repositories/settings';
import { useAction } from '@/db/use-action';
import { setActiveCurrency, type Currency } from '@/domain/money';

export default function CurrencySettingsScreen() {
  const current = useDbQuery('settings:currency', ['settings'], (database) =>
    getCurrency(database),
  );

  const save = useAction((currency: Currency) => {
    setCurrency(currency);
    setActiveCurrency(currency);
  });

  const choose = (currency: Currency) => {
    if (currency.code === current.data?.code) return;

    Alert.alert(
      `Show amounts in ${currency.name}?`,
      /*
       * This has to be said plainly. Nothing is converted — the stored integer
       * is untouched, so ₹5,000 becomes $5,000, not its exchange value. Anyone
       * expecting conversion would otherwise read every figure wrongly.
       */
      'Amounts are not converted. A ₹5,000 budget becomes 5,000 in the new currency, not its exchange value. Only how figures are written changes.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Change',
          onPress: async () => {
            await save.run(currency);
            current.refetch();
          },
        },
      ],
    );
  };

  return (
    <SettingsScreenFrame title="Currency">
      {current.error !== null ? (
        <ErrorState error={current.error} onRetry={current.refetch} />
      ) : (
        current.data !== undefined && (
          <CurrencyPicker selected={current.data.code} onSelect={choose} />
        )
      )}

      {save.errorMessage !== null && (
        <Typography accessibilityRole="alert" className="type-caption px-1 text-danger">
          {save.errorMessage}
        </Typography>
      )}

      <View className="flex-row items-start gap-3 rounded-3xl bg-surface p-5">
        <Icon icon={TriangleAlert} color="warning" size={20} />
        <Typography className="type-caption flex-1 text-muted">
          Changing this converts nothing. Every amount you have recorded stays the number it
          already was — only the symbol and the way digits are grouped change.
        </Typography>
      </View>
    </SettingsScreenFrame>
  );
}
