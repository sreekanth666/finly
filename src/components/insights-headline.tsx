import { Typography } from 'heroui-native';
import { View } from 'react-native';

import { headline, splitLabel } from './insights-copy';

import type { InsightsTop } from '@/features/insights/hooks';

/** What the month cost, in a sentence, and how much of it the budget counts. */
export function InsightsHeadline({ top, hasBudget }: { top: InsightsTop; hasBudget: boolean }) {
  /* One side alone is a solid bar, which says nothing. */
  const isSplit = hasBudget && top.spentMinor > 0 && top.offBudgetMinor > 0;

  return (
    <View className="gap-3 pb-1">
      <Typography className="type-headline">{headline(top, hasBudget)}</Typography>
      {isSplit && (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={splitLabel(top.budgetShare)}
          className="h-5 flex-row gap-[3px]">
          <View
            className="min-w-2 basis-0 rounded-[4px] bg-accent"
            style={{ flexGrow: top.budgetShare }}
          />
          <View
            className="min-w-2 basis-0 rounded-[4px] bg-hero-amber"
            style={{ flexGrow: 1 - top.budgetShare }}
          />
        </View>
      )}
    </View>
  );
}
