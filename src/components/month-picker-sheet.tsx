import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';

import { Amount } from './amount';
import { Meter } from './meter';
import { Sheet } from './sheet';

import { ownOverspend, type PeriodResult } from '@/domain/budget';
import { formatMinor, ratio, speakMinor } from '@/domain/money';
import {
  currentPeriod,
  formatPeriodLong,
  formatPeriodMonth,
  parsePeriod,
  type PeriodKey,
} from '@/domain/period';

export type MonthPickerSheetProps = {
  isOpen: boolean;
  onOpenChange: (next: boolean) => void;
  /** Every month on record, oldest first, as the budget history returns them. */
  periods: readonly PeriodResult[];
  /** The month on screen. */
  selected: PeriodKey;
  onSelect: (period: PeriodKey) => void;
};

/**
 * What can honestly be said about the months listed, or nothing. Only finished
 * months are judged, and on their own spending rather than what they inherited;
 * the running one can still go either way.
 */
function subtitleFor(
  periods: readonly PeriodResult[],
  now: PeriodKey,
  nameOf: (period: PeriodKey) => string,
): string | undefined {
  const done = periods.filter((month) => month.period < now);
  const first = done[0];
  if (first === undefined || done.some((month) => month.budget <= 0)) return undefined;

  const within = done.filter((month) => ownOverspend(month) === 0).length;
  if (within < done.length) {
    return done.length === 1
      ? `${nameOf(first.period)} went over budget`
      : `${within} of ${done.length} past months were within budget`;
  }

  /* One limit for all of them, or there is no single figure to name. */
  const limit = done.every((month) => month.budget === first.budget)
    ? formatMinor(first.budget, { showFraction: false })
    : 'budget';
  if (done.length === 1) return `${nameOf(first.period)} was within ${limit}`;

  /* "Every month" would read as including this one, which may be over already. */
  const isOverNow = periods.some((month) => month.period === now && ownOverspend(month) > 0);
  return `Every ${isOverNow ? 'past ' : ''}month was within ${limit}`;
}

/**
 * Which month Home shows, from the month name in its header.
 *
 * Newest first, so the first row is always the month being lived in: it is
 * the way back from any older one. Each row carries what that month cost and
 * how much of its budget that was, which is most of what anyone opens a list of
 * months to find. Overspending carried in from before is left out, or one bad
 * month would be counted again in every month after it.
 */
export function MonthPickerSheet({
  isOpen,
  onOpenChange,
  periods,
  selected,
  onSelect,
}: MonthPickerSheetProps) {
  const rows = [...periods].reverse();

  const now = currentPeriod();
  const thisYear = parsePeriod(now).year;
  const nameOf = (period: PeriodKey) =>
    parsePeriod(period).year === thisYear ? formatPeriodMonth(period) : formatPeriodLong(period);

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Choose a month"
      roomy
      subtitle={subtitleFor(periods, now, nameOf)}>
      <View className="gap-2.5">
        {rows.map((row) => {
          const isSelected = row.period === selected;
          const name = nameOf(row.period);
          const { spent, budget } = row;
          const own = ownOverspend(row);
          const over = own > 0 ? own : null;
          const progress = budget > 0 ? ratio(spent, budget) : over !== null ? 1 : 0;
          /* The running month's bar can look roomy when little is left. */
          const afterCarry =
            row.period !== now || row.carryOver === 0 || over !== null
              ? null
              : row.remaining > 0
                ? `${formatMinor(row.remaining, { showFraction: row.remaining < 100 })} left after carry-over`
                : 'Nothing left after carry-over';

          const spoken = [
            row.period === now ? 'This month' : null,
            name,
            `${speakMinor(spent)} spent`,
            over !== null
              ? `${speakMinor(over)} over budget`
              : (afterCarry ??
                (row.period === now && budget > 0 ? `${speakMinor(row.remaining)} left` : null)),
          ]
            .filter((part) => part !== null)
            .join(', ');

          return (
            <Pressable
              key={row.period}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={spoken}
              onPress={() => {
                onSelect(row.period);
                onOpenChange(false);
              }}
              className={`min-h-[76px] justify-center gap-2 rounded-[22px] px-5 py-3 active:opacity-60 ${isSelected ? 'bg-surface-secondary' : 'bg-surface'}`}>
              <View className="flex-row flex-wrap items-center justify-between gap-x-3">
                <Typography className="type-heading-card shrink text-foreground" numberOfLines={1}>
                  {name}
                </Typography>
                <View className="flex-row items-baseline gap-1">
                  <Amount value={spent} showFraction={false} className="type-amount text-foreground" />
                  <Typography type="body" color="muted">
                    spent
                  </Typography>
                </View>
              </View>

              <Meter progress={progress} tone={over === null ? 'accent' : 'danger'} />

              {afterCarry !== null && (
                <Typography className="type-caption text-muted">{afterCarry}</Typography>
              )}

              {/* In words as well, so it does not rest on the red bar. */}
              {over !== null && (
                <Typography className="type-caption text-danger">
                  {`${formatMinor(over, { showFraction: over < 100 })} over budget`}
                </Typography>
              )}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}
