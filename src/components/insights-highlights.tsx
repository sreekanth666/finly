import { useState } from 'react';

import { InsightsCard, InsightsRow } from './insights-card';
import { frequencyDetail, money } from './insights-copy';
import { Segmented } from './segmented';

import { speakMinor } from '@/domain/money';
import { formatDayShort, type PeriodKey } from '@/domain/period';
import type { InsightsMore } from '@/features/insights/hooks';

type Tab = 'biggest' | 'often';

export type InsightsHighlightsProps = {
  period: PeriodKey;
  biggest: InsightsMore['biggest'];
  mostOften: InsightsMore['mostOften'];
  onOpenExpense: (id: string) => void;
};

/** The largest single payments, or the things paid for again and again. */
export function InsightsHighlights({
  period,
  biggest,
  mostOften,
  onOpenExpense,
}: InsightsHighlightsProps) {
  const [picked, setPicked] = useState<Tab>('biggest');

  const hasBiggest = biggest.items.length > 0;
  const hasOften = mostOften.length > 0;
  if (!hasBiggest && !hasOften) return null;

  const hasBoth = hasBiggest && hasOften;
  const tab: Tab = hasBoth ? picked : hasBiggest ? 'biggest' : 'often';
  const biggestLabel = biggest.scope === 'week' ? 'Biggest this week' : 'Biggest';

  return (
    <InsightsCard
      variant="list"
      title={hasBoth ? undefined : tab === 'biggest' ? biggestLabel : 'Most often'}>
      {hasBoth && (
        <Segmented
          on="card"
          className="-mx-3 -mt-2 mb-1"
          options={[
            { id: 'biggest', label: biggestLabel },
            { id: 'often', label: 'Most often' },
          ]}
          selectedId={tab}
          onSelect={setPicked}
        />
      )}
      {tab === 'biggest'
        ? biggest.items.map((row) => {
            const detail = `${formatDayShort(row.occurredAt)}, ${row.categoryName ?? 'Uncategorised'}`;
            return (
              <InsightsRow
                key={row.id}
                name={row.item}
                detail={detail}
                value={money(row.effectiveMinor)}
                ruled
                label={`${row.item}, ${speakMinor(row.effectiveMinor)}, ${detail}`}
                onPress={() => onOpenExpense(row.id)}
              />
            );
          })
        : mostOften.map((row) => {
            const detail = frequencyDetail(row.count, row.since, period);
            return (
              <InsightsRow
                key={row.item}
                name={row.item}
                detail={detail}
                value={money(row.totalMinor)}
                ruled
                label={`${row.item}, ${detail}, ${speakMinor(row.totalMinor)} in all`}
              />
            );
          })}
    </InsightsCard>
  );
}
