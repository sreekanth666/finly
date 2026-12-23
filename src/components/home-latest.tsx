import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';

import { Amount } from './amount';
import { InlineError } from './inline-error';

import type { ExpenseListItem } from '@/db/repositories/expenses';
import { speakMinor } from '@/domain/money';
import { formatDayShort } from '@/domain/period';

export type HomeLatestProps = {
  expenses: readonly ExpenseListItem[];
  error: Error | null;
  onRetry: () => void;
  /** What to say when the month on screen has nothing in it. */
  emptyText: string;
  onSeeAll: () => void;
  onPressExpense: (id: string) => void;
};

/** The last few expenses of the month on screen, one line each. */
export function HomeLatest({
  expenses,
  error,
  onRetry,
  emptyText,
  onSeeAll,
  onPressExpense,
}: HomeLatestProps) {
  if (error !== null) {
    return <InlineError message="Recent expenses couldn't be loaded." onRetry={onRetry} />;
  }

  return (
    <View className="rounded-3xl bg-surface px-5 pt-1.5 pb-2">
      <View className="flex-row items-center justify-between gap-3">
        <Typography accessibilityRole="header" className="type-heading shrink text-foreground">
          Latest
        </Typography>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="See all expenses"
          onPress={onSeeAll}
          className="min-h-12 min-w-12 items-end justify-center active:opacity-60">
          <Typography className="type-button text-link">See all</Typography>
        </Pressable>
      </View>

      {expenses.length === 0 ? (
        <View className="border-t border-border py-3">
          <Typography className="type-body-sm text-muted">{emptyText}</Typography>
        </View>
      ) : (
        expenses.map((expense) => {
          const { item, amountMinor, effectiveMinor, settledMinor } = expense;
          const wasSettled = settledMinor > 0;
          const spoken = [
            item,
            formatDayShort(expense.occurredAt),
            expense.category?.name ?? 'Uncategorised',
            expense.countsToBudget ? null : 'outside budget',
            wasSettled
              ? `${speakMinor(effectiveMinor)}, reduced from ${speakMinor(amountMinor)}`
              : speakMinor(amountMinor),
          ]
            .filter((part) => part !== null)
            .join(', ');

          return (
            <Pressable
              key={expense.id}
              accessibilityRole="button"
              accessibilityLabel={spoken}
              onPress={() => onPressExpense(expense.id)}
              className="min-h-12 flex-row items-center justify-between gap-3 border-t border-border py-1 active:opacity-60">
              <Typography type="body" className="flex-1" numberOfLines={1}>
                {item}
              </Typography>
              <View className="flex-row items-baseline gap-1.5">
                {/* A settlement offsets an expense, it never rewrites it (D1, §7.3). */}
                {wasSettled && (
                  <Amount
                    value={amountMinor}
                    className="type-amount text-muted line-through"
                    showFraction="auto"
                  />
                )}
                <Amount
                  value={effectiveMinor}
                  className={`type-amount ${effectiveMinor === 0 ? 'text-muted' : 'text-foreground'}`}
                  showFraction="auto"
                />
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );
}
