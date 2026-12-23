import { useState } from 'react';
import { View } from 'react-native';

import { InsightsBar, InsightsCard } from './insights-card';
import { money } from './insights-copy';
import { Segmented } from './segmented';

import { ratio, speakMinor, sumMinor, type Minor } from '@/domain/money';
import type { BudgetScope } from '@/domain/spend';
import type { InsightsTop } from '@/features/insights/hooks';

const BUDGET_ROWS = 5;
const OUTSIDE_ROWS = 4;
/** A row with the gap above it, and the switch above the rows. */
const ROW_HEIGHT = 52;
const SWITCH_HEIGHT = 52;

type Line = { key: string; name: string; amountMinor: Minor; category?: string };

/** The largest rows, with whatever is left over gathered into one. */
function fold(lines: Line[], limit: number, rest: string): Line[] {
  if (lines.length <= limit) return lines;
  const others = lines.slice(limit - 1);
  return [
    ...lines.slice(0, limit - 1),
    { key: 'rest', name: rest, amountMinor: sumMinor(others.map((line) => line.amountMinor)) },
  ].sort((a, b) => b.amountMinor - a.amountMinor);
}

export type InsightsCategoriesProps = {
  top: InsightsTop;
  /** Opens Activity on this month, one side of the budget, maybe one category. */
  onOpen: (scope: BudgetScope, categoryId?: string) => void;
};

/** Where the money went: by category in the budget, by item outside it. */
export function InsightsCategories({ top, onOpen }: InsightsCategoriesProps) {
  const [picked, setPicked] = useState<BudgetScope>('budget');

  const inside = fold(
    top.categories.budget
      .filter((row) => row.amountMinor > 0)
      .map((row) => ({
        key: row.id,
        name: row.label,
        amountMinor: row.amountMinor,
        /* No category id to filter by: the whole side is opened instead. */
        category: row.id === 'uncategorised' ? undefined : row.id,
      })),
    BUDGET_ROWS,
    'Other',
  );
  const outside = fold(
    top.offBudgetItems.map((row) => ({
      key: `item:${row.item}`,
      name: row.item,
      amountMinor: row.amountMinor,
    })),
    OUTSIDE_ROWS,
    'Everything else',
  );

  const hasBoth = inside.length > 0 && outside.length > 0;
  const scope: BudgetScope = hasBoth ? picked : outside.length > 0 ? 'off-budget' : 'budget';
  const lines = scope === 'budget' ? inside : outside;
  if (lines.length === 0) return null;
  const total = sumMinor(lines.map((line) => line.amountMinor));

  return (
    <InsightsCard
      variant="bars"
      title={hasBoth ? undefined : scope === 'budget' ? 'In budget' : 'Outside budget'}>
      {/* As tall as the longer list, so switching moves nothing below it. */}
      <View
        className="gap-1"
        style={
          hasBoth
            ? {
                minHeight: SWITCH_HEIGHT + Math.max(inside.length, outside.length) * ROW_HEIGHT,
              }
            : undefined
        }>
        {hasBoth && (
          <Segmented
            on="card"
            className="-mx-3 -mt-2 mb-1"
            options={[
              { id: 'budget', label: 'In budget' },
              { id: 'off-budget', label: 'Outside budget' },
            ]}
            selectedId={scope}
            onSelect={setPicked}
          />
        )}
        {lines.map((line) => {
          const share = ratio(line.amountMinor, total);
          const of = scope === 'budget' ? 'of budget spending' : 'of spending outside the budget';
          return (
            <InsightsBar
              key={line.key}
              name={line.name}
              value={money(line.amountMinor)}
              share={share}
              tone={scope === 'budget' ? 'accent' : 'amber'}
              label={`${line.name}, ${speakMinor(line.amountMinor)}, ${Math.round(share * 100)} percent ${of}. Show expenses`}
              onPress={() => onOpen(scope, line.category)}
            />
          );
        })}
      </View>
    </InsightsCard>
  );
}
