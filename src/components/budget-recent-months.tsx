import { Typography } from 'heroui-native';
import { View } from 'react-native';

import type { MonthSpend } from '@/features/budget/hooks';
import { formatMinor, speakMinor } from '@/domain/money';
import { currentPeriod, formatPeriodLong, formatPeriodShort } from '@/domain/period';

/* The tallest bar, as on the board; the rest are drawn against it. */
const BAR_MAX = 88;

export function BudgetRecentMonths({
  months,
  streak,
}: {
  months: readonly MonthSpend[];
  /** Complete months in a row within budget. */
  streak: number;
}) {
  const current = currentPeriod();
  const max = Math.max(1, ...months.map((month) => month.spentMinor));

  return (
    <View className="gap-2 rounded-3xl bg-surface px-5 pb-3.5 pt-[18px]">
      <Typography accessibilityRole="header" className="type-heading">
        {streak >= 2 ? `Within budget ${streak} months running` : 'Spent in recent months'}
      </Typography>

      <View className="flex-row gap-3 border-b border-border">
        {months.map((month) => (
          <View
            key={month.period}
            accessible
            accessibilityLabel={`${formatPeriodLong(month.period)}, ${speakMinor(month.spentMinor)} spent`}
            className="min-h-[130px] flex-1 items-center justify-end">
            <Typography
              type="body-xs"
              weight="semibold"
              numberOfLines={1}
              adjustsFontSizeToFit>
              {formatMinor(month.spentMinor, { showFraction: false })}
            </Typography>
            <View
              className={`w-full rounded-t-lg ${month.period === current ? 'bg-accent' : 'bg-bar-past'}`}
              style={{ height: Math.round((Math.max(0, month.spentMinor) / max) * BAR_MAX) }}
            />
          </View>
        ))}
      </View>

      <View className="flex-row gap-3">
        {months.map((month) => (
          <Typography
            key={month.period}
            type="body-xs"
            color="muted"
            className="flex-1 text-center"
            importantForAccessibility="no">
            {formatPeriodShort(month.period)}
          </Typography>
        ))}
      </View>
    </View>
  );
}
