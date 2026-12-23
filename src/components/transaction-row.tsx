import { Typography } from 'heroui-native';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { Amount } from './amount';
import { DIVIDER, rowCorners } from './shapes';

import type { ExpenseListItem } from '@/db/repositories/expenses';
import { speakMinor } from '@/domain/money';
import { formatDayShort } from '@/domain/period';

export type TransactionRowProps = {
  expense: ExpenseListItem;
  onPress?: () => void;
  /**
   * `'date'` adds the day to the second line, for lists that mix days; `'none'`
   * is for the feed, whose day headers already say it.
   */
  meta?: 'date' | 'none';
  /**
   * Giving either makes the row part of a card: it paints the surface, rounds
   * its end and rules itself off from the row above. Leave both out for a row
   * inside a card that already does.
   */
  first?: boolean;
  last?: boolean;
};

/** The fixed height the flattened feed reports to getItemLayout. */
export const TRANSACTION_ROW_HEIGHT = 60;

/* Two lines have to fit the fixed height. */
const MAX_SCALE = 1.3;

/** One entry in the feed: name over its category, amount on the right. */
function TransactionRowBase({
  expense,
  onPress,
  meta = 'date',
  first,
  last,
}: TransactionRowProps) {
  const { item, amountMinor, effectiveMinor, occurredAt, category, settledMinor } = expense;
  const wasSettled = settledMinor > 0;
  const inCard = first !== undefined || last !== undefined;

  /*
   * A category can be missing: it is nullable in the schema, and a restored
   * backup can reference one this build has never seen. "Uncategorised" is a
   * better answer than a crash.
   */
  const categoryName = category?.name ?? null;
  const detail = expense.countsToBudget
    ? (categoryName ?? 'Uncategorised')
    : categoryName === null
      ? 'Outside budget'
      : `${categoryName}, outside budget`;
  const subline = meta === 'date' ? `${formatDayShort(occurredAt)}, ${detail}` : detail;

  const spoken = [
    item,
    subline,
    wasSettled
      ? `${speakMinor(effectiveMinor)}, reduced from ${speakMinor(amountMinor)}`
      : speakMinor(amountMinor),
  ].join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      /* The separate Text nodes would otherwise be read out as unrelated
         fragments, which is unusable. */
      accessibilityLabel={spoken}
      onPress={onPress}
      className={`h-[60px] flex-row items-center gap-3 px-5 active:opacity-60 ${inCard ? `bg-surface ${rowCorners(first, last)}` : ''}`}>
      {/* Laid over the row, so a rule does not add to its fixed height. */}
      {inCard && !first && <View className={`absolute top-0 right-5 left-5 ${DIVIDER}`} />}

      <View className="flex-1">
        <Typography type="body" numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>
          {item}
        </Typography>
        <Typography
          className="type-caption text-muted"
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_SCALE}>
          {subline}
        </Typography>
      </View>

      <View className="flex-row items-baseline gap-1.5">
        {/* The original stays visible: a settlement offsets an expense, it
            never rewrites what was actually spent (D1, §7.3). */}
        {wasSettled && (
          <Amount
            value={amountMinor}
            className="type-amount-sm text-muted line-through"
            fractionClassName="type-amount-sm"
            showFraction="auto"
            maxFontSizeMultiplier={MAX_SCALE}
          />
        )}
        <Amount
          value={effectiveMinor}
          className={`type-amount ${effectiveMinor === 0 ? 'text-muted' : 'text-foreground'}`}
          showFraction="auto"
          maxFontSizeMultiplier={MAX_SCALE}
        />
      </View>
    </Pressable>
  );
}

/**
 * Memoised because the feed re-renders wholesale whenever a filter, the search
 * term or a single row's data changes, and every row is otherwise rebuilt. The
 * props are a row object and a callback, both stable per row between renders.
 */
export const TransactionRow = memo(TransactionRowBase);
