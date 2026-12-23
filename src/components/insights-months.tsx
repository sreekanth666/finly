import { Typography } from 'heroui-native';
import { View } from 'react-native';

import { InsightsCard } from './insights-card';
import { monthName, usualSentence, whole } from './insights-copy';

import { speakMinor, type Minor } from '@/domain/money';
import { formatPeriodShort, type PeriodKey } from '@/domain/period';
import type { InsightsMore } from '@/features/insights/hooks';

const TALLEST = 88;

const BARS = {
  past: 'w-full rounded-t-lg bg-bar-past',
  shown: 'w-full rounded-t-lg bg-accent',
} as const;

export type InsightsMonthsProps = {
  /** The month on screen, whose bar is the dark one. */
  period: PeriodKey;
  months: InsightsMore['recentMonths'];
  usualMinor: Minor | null;
  budgetMinor: Minor;
};

/** Budget spending over the last few months, and what is usual. */
export function InsightsMonths({ period, months, usualMinor, budgetMinor }: InsightsMonthsProps) {
  const largest = Math.max(0, ...months.map((month) => month.spentMinor));
  /* One bar compares with nothing. */
  if (months.length < 2 || largest === 0) return null;

  const spoken = months
    .map((month) => `${monthName(month.period)}, ${speakMinor(month.spentMinor)}`)
    .join('. ');

  return (
    <InsightsCard title="Month by month">
      <View accessible accessibilityRole="image" accessibilityLabel={`Budget spending. ${spoken}`}>
        <View className="flex-row gap-3 border-b border-border">
          {months.map((month) => (
            <View key={month.period} className="min-h-[122px] flex-1 items-center justify-end">
              <Typography
                type="body-xs"
                weight="semibold"
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.3}>
                {whole(month.spentMinor)}
              </Typography>
              <View
                className={month.period === period ? BARS.shown : BARS.past}
                style={{
                  height:
                    month.spentMinor > 0
                      ? Math.max(2, Math.round((month.spentMinor / largest) * TALLEST))
                      : 0,
                }}
              />
            </View>
          ))}
        </View>
        <View className="flex-row gap-3 pt-1.5">
          {months.map((month) => (
            <Typography
              key={month.period}
              className="type-caption flex-1 text-center text-muted"
              maxFontSizeMultiplier={1.3}>
              {formatPeriodShort(month.period)}
            </Typography>
          ))}
        </View>
      </View>

      {usualMinor !== null && (
        <View className="mt-1.5 border-t border-border pt-3">
          <Typography className="type-body">{usualSentence(usualMinor, budgetMinor)}</Typography>
        </View>
      )}
    </InsightsCard>
  );
}
