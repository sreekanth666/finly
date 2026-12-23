import { InsightsCard, InsightsRow } from './insights-card';
import { changeDetail, monthName, whole } from './insights-copy';

import { absMinor, speakMinor } from '@/domain/money';
import type { InsightsTop } from '@/features/insights/hooks';

/** The categories that moved most against the month before. */
export function InsightsChanges({
  top,
  onOpen,
}: {
  top: InsightsTop;
  onOpen: (categoryId: string) => void;
}) {
  if (top.categoryChanges.length === 0) return null;
  const before = monthName(top.previousPeriod);

  return (
    <InsightsCard
      title="What changed"
      trailing={top.isCurrent ? `vs all of ${before}` : `vs ${before}`}>
      {top.categoryChanges.map(({ category, nowMinor, previousMinor, deltaMinor }, index) => {
        const detail = changeDetail(nowMinor, previousMinor, top);
        const direction = deltaMinor < 0 ? 'less' : 'more';
        return (
          <InsightsRow
            key={category.id}
            name={category.label}
            detail={detail}
            value={`${whole(absMinor(deltaMinor))} ${direction}`}
            ruled={index > 0}
            label={`${category.label}, ${speakMinor(absMinor(deltaMinor))} ${direction}. ${detail}`}
            /* Nothing this month means there is no list to show. */
            onPress={
              nowMinor === 0 || category.id === 'uncategorised'
                ? undefined
                : () => onOpen(category.id)
            }
          />
        );
      })}
    </InsightsCard>
  );
}
