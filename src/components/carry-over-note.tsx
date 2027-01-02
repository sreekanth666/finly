import { Typography } from 'heroui-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from './button';
import { GroupCard } from './group-card';
import { Sheet } from './sheet';

import { carryBreakdown, type PeriodResult } from '@/domain/budget';
import { absMinor, formatMinor, speakMinor, type Minor } from '@/domain/money';
import {
  formatPeriodLong,
  formatPeriodMonth,
  parsePeriod,
  previousPeriod,
  type PeriodKey,
} from '@/domain/period';
import type { BudgetSummary } from '@/features/budget/hooks';
import { useCurrentPeriod } from '@/features/clock/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';

/** Paise only when there are some, so the lines add up as written. */
const money = (value: Minor): string => formatMinor(value, { showFraction: value % 100 !== 0 });

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="min-h-12 flex-row flex-wrap items-center justify-between gap-x-3 py-2">
      <Typography type="body" weight={strong ? 'semibold' : 'normal'} className="shrink">
        {label}
      </Typography>
      <Typography className="type-amount text-foreground">{value}</Typography>
    </View>
  );
}

/**
 * Why a month has less to spend than its budget: one line on the Home card, and
 * a sheet that adds it up. Renders nothing for a month nothing was carried into.
 */
export function CarryOverNote({
  summary,
  history,
}: {
  summary: BudgetSummary;
  /** Every month on record, oldest first. */
  history: readonly PeriodResult[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigateOnce();
  const thisYear = parsePeriod(useCurrentPeriod()).year;

  const { period, carryOverMinor, budgetMinor, spentMinor, remainingMinor, isCurrent } = summary;
  if (carryOverMinor <= 0 || budgetMinor <= 0) return null;

  const nameOf = (key: PeriodKey) =>
    parsePeriod(key).year === thisYear ? formatPeriodMonth(key) : formatPeriodLong(key);
  const name = nameOf(period);
  const from = formatPeriodMonth(previousPeriod(period));

  const leave = (go: () => void) => {
    setIsOpen(false);
    go();
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${speakMinor(carryOverMinor)} carried over from ${from}`}
        accessibilityHint="Explains why there is less to spend"
        onPress={() => setIsOpen(true)}
        className="mx-[22px] min-h-12 flex-row items-center justify-between gap-3 border-t border-hero-track py-2 active:opacity-60">
        <Typography type="body-sm" className="shrink text-hero-foreground">
          {`${formatMinor(carryOverMinor, { showFraction: carryOverMinor < 100 })} carried over from ${from}`}
        </Typography>
        <Typography type="body-sm" weight="semibold" className="text-hero-amber-text">
          Why?
        </Typography>
      </Pressable>

      <Sheet
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={`Why ${name} ${isCurrent ? 'has' : 'had'} less to spend`}
        size="85%"
        footer={
          <Button
            tone="secondary"
            label="Change how this works"
            onPress={() => leave(() => navigate('/settings/budget'))}
          />
        }>
        <Typography type="body" color="muted">
          When you go over budget, the extra comes off the next month. It keeps moving forward until
          you have made it up.
        </Typography>

        {/* The answer first: below the months it could start off screen. */}
        <GroupCard heading={name}>
          <Line label="Monthly budget" value={money(budgetMinor)} />
          <Line label="Carried over" value={`− ${money(carryOverMinor)}`} />
          <Line
            label={`Spent in ${name}`}
            value={spentMinor > 0 ? `− ${money(spentMinor)}` : money(spentMinor)}
          />
          <Line
            label={remainingMinor < 0 ? 'Over by' : isCurrent ? 'Left to spend' : 'Left over'}
            value={money(absMinor(remainingMinor))}
            strong
          />
        </GroupCard>

        <GroupCard heading="Where the carry-over came from">
          {carryBreakdown(history, period).map((row) => {
            const month = nameOf(row.period);
            const isOver = row.changeMinor > 0;
            const label = isOver ? `Over in ${month}` : `Made up in ${month}`;
            const amount = absMinor(row.changeMinor);
            return (
              <Pressable
                key={row.period}
                accessibilityRole="button"
                accessibilityLabel={`${label}, ${speakMinor(amount)}`}
                accessibilityHint={`Shows what you spent in ${month}`}
                onPress={() =>
                  leave(() =>
                    navigate({
                      pathname: '/transactions',
                      params: { period: row.period, scope: 'budget', at: String(Date.now()) },
                    }),
                  )
                }
                className="min-h-12 flex-row flex-wrap items-center justify-between gap-x-3 py-2 active:opacity-60">
                <Typography type="body" className="shrink text-link">
                  {label}
                </Typography>
                <Typography className="type-amount text-foreground">
                  {isOver ? money(amount) : `− ${money(amount)}`}
                </Typography>
              </Pressable>
            );
          })}
          <Line label={`Carried into ${name}`} value={money(carryOverMinor)} strong />
        </GroupCard>
      </Sheet>
    </>
  );
}
