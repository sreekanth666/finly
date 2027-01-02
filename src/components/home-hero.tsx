import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';

import { Amount } from './amount';
import { CarryOverNote } from './carry-over-note';

import type { PeriodResult } from '@/domain/budget';
import type { BudgetDayBar, BudgetDays } from '@/domain/budget-days';
import { absMinor, formatMinor, speakMinor } from '@/domain/money';
import { daysInMonth, formatPeriodLong, formatPeriodMonth, parsePeriod } from '@/domain/period';
import type { BudgetSummary } from '@/features/budget/hooks';

/* Spelled out so the CSS compiler sees every class. */
const BAR_FILLS: Record<BudgetDayBar, string> = {
  spent: 'bg-hero-foreground',
  saved: 'bg-hero-amber',
  today: 'bg-hero-today',
  future: 'bg-hero-track',
};

const LINE_18 = { fontSize: 18, lineHeight: 24 } as const;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function statusSentence(days: BudgetDays, isCurrent: boolean, month: string): string {
  if (days.status === 'over_budget') {
    return isCurrent ? 'You are over this month’s budget' : `${month} ended over budget`;
  }
  /* A budget that carry-over has taken whole. */
  if (days.status === 'no_budget') {
    return isCurrent
      ? 'Earlier overspending used up this budget'
      : `${month} had nothing left to spend`;
  }
  if (days.status === 'finished') return `${month} ended within budget`;
  if (days.status === 'ahead') return `${plural(days.dayDelta, 'day')} ahead of your budget`;
  if (days.status === 'over_pace') return `${plural(-days.dayDelta, 'day')} over pace`;
  return 'On pace with your budget';
}

function barsSummary(days: BudgetDays): string {
  return days.today === null
    ? `${days.budgetDaysUsed} of ${days.daysInMonth} days of budget spent`
    : `${plural(days.budgetDaysUsed, 'day')} of budget spent, day ${days.today} of ${days.daysInMonth}`;
}

export type HomeHeroProps = {
  summary: BudgetSummary;
  /** Every month on record, oldest first. */
  history: readonly PeriodResult[];
  onPress: () => void;
};

/**
 * What is left of the month's budget, and how that compares with the calendar.
 * The card opens the budget; the carry-over line under it is its own button,
 * since a screen reader cannot reach one button inside another.
 */
export function HomeHero({ summary, history, onPress }: HomeHeroProps) {
  const { period, isCurrent, days, remainingMinor, isOverspent, allowanceMinor } = summary;
  const month = formatPeriodMonth(period);
  const hasBudget = summary.budgetMinor > 0;

  const label = !hasBudget
    ? isCurrent
      ? 'Spent this month'
      : `Spent in ${month}`
    : isOverspent
      ? 'Over budget'
      : isCurrent
        ? 'Left to spend'
        : 'Left over';
  const figure = hasBudget ? absMinor(remainingMinor) : summary.spentMinor;

  let allowance: string | null = null;
  if (hasBudget && isCurrent && remainingMinor > 0 && allowanceMinor > 0) {
    const { year, month: month1 } = parsePeriod(period);
    const amount = formatMinor(allowanceMinor, { showFraction: false });
    allowance =
      summary.daysLeft === 1
        ? `${amount} for today, the last of ${month}`
        : `${amount} a day until ${daysInMonth(year, month1)} ${month}`;
  }

  const sentence = hasBudget
    ? statusSentence(days, isCurrent, month)
    : 'Set a monthly budget to see what’s left';

  const spoken = [
    isCurrent ? null : formatPeriodLong(period),
    `${label}, ${speakMinor(figure)}`,
    allowance,
    hasBudget ? barsSummary(days) : null,
    sentence,
  ]
    .filter((part) => part !== null)
    .join('. ');

  return (
    <View className="rounded-[28px] bg-hero">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint="Opens the monthly budget"
        onPress={onPress}
        className="gap-[18px] px-[22px] pt-[22px] pb-5 active:opacity-80">
        <View>
          <Typography type="body" className="text-hero-muted">
            {label}
          </Typography>
          <Amount
            value={figure}
            className="type-figure text-hero-foreground"
            /* Paise only when they are all there is, so it never reads as zero. */
            showFraction={figure > 0 && figure < 100}
            fit
            maxFontSizeMultiplier={1.2}
          />
          {allowance !== null && (
            <Typography className="text-hero-foreground" style={LINE_18}>
              {allowance}
            </Typography>
          )}
        </View>

        <View className="gap-2.5">
          {hasBudget && (
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={barsSummary(days)}
              className="h-[30px] flex-row items-end gap-1">
              {days.bars.map((bar, index) => (
                <View
                  key={index}
                  /* Today stays tall when spending has reached it. */
                  className={`flex-1 rounded-[3px] ${index + 1 === days.today ? 'h-[30px]' : 'h-5'} ${BAR_FILLS[bar]}`}
                />
              ))}
            </View>
          )}
          <Typography type="body-sm" weight="semibold" className="text-hero-amber-text">
            {sentence}
          </Typography>
        </View>
      </Pressable>
      <CarryOverNote summary={summary} history={history} />
    </View>
  );
}
