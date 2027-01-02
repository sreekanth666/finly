import { router } from 'expo-router';
import { Typography } from 'heroui-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Amount } from '@/components/amount';
import { BudgetRecentMonths } from '@/components/budget-recent-months';
import { BudgetStepper } from '@/components/budget-stepper';
import { Button } from '@/components/button';
import { FormScreen } from '@/components/form-screen';
import { GroupCard } from '@/components/group-card';
import { SectionHeader } from '@/components/section-header';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { ToggleRow } from '@/components/toggle';
import { setDefaultMonthlyBudget } from '@/db/repositories/budgets';
import { useAction, useSubmitOnce } from '@/db/use-action';
import {
  useBudgetHistory,
  useBudgetSummary,
  useCarryOverEnabled,
  useDefaultMonthlyBudget,
  useSetCarryOverEnabled,
  type BudgetSummary,
} from '@/features/budget/hooks';
import { dailyAllowance } from '@/domain/budget-days';
import {
  absMinor,
  entryToMinor,
  formatMinor,
  minorToEntry,
  subMinor,
  type Minor,
} from '@/domain/money';
import { currentPeriod, formatPeriodLong, formatPeriodMonth } from '@/domain/period';
import type { PeriodResult } from '@/domain/budget';

/** Paise only when there are some, as the rest of the app shows money. */
const money = (value: Minor): string => formatMinor(value, { showFraction: value % 100 !== 0 });

/** Spelled out per state so the compiler sees both. */
const PERIOD_STATUS = {
  over: { label: 'Overspent', text: 'text-danger' },
  /* The figure includes what was carried in, so it is not this month's alone. */
  overWithCarry: { label: 'Over with carry-over', text: 'text-danger' },
  under: { label: 'Left over', text: 'text-muted' },
} as const;

function PeriodRow({ period }: { period: PeriodResult }) {
  const status = !period.isOverspent
    ? PERIOD_STATUS.under
    : period.carryOver > 0
      ? PERIOD_STATUS.overWithCarry
      : PERIOD_STATUS.over;

  return (
    <View className="gap-1 py-3">
      <View className="flex-row flex-wrap items-center justify-between gap-x-3">
        <Typography type="body" weight="semibold" className="shrink" numberOfLines={1}>
          {formatPeriodLong(period.period)}
        </Typography>
        <View className="flex-row items-center gap-1.5">
          <Typography className={`type-caption ${status.text}`}>{status.label}</Typography>
          <Amount
            value={absMinor(period.remaining)}
            className={`type-amount ${status.text}`}
            fractionClassName="type-amount"
            showFraction="auto"
          />
        </View>
      </View>

      <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
        <Typography className="type-caption text-muted">
          {`Budget ${formatMinor(period.budget, { showFraction: false })}`}
        </Typography>
        {period.carryOver > 0 && (
          <Typography className="type-caption text-danger">
            {`− ${money(period.carryOver)} carried in`}
          </Typography>
        )}
        <Typography className="type-caption text-muted">
          {`Available ${money(period.available)}`}
        </Typography>
        <Typography className="type-caption text-muted">
          {`Spent ${money(period.spent)}`}
        </Typography>
      </View>
    </View>
  );
}

/** What the figure being typed would leave per day, against this month so far. */
function perDayLine(draft: Minor, month: BudgetSummary): string {
  const name = formatPeriodMonth(month.period);
  const remaining = subMinor(subMinor(draft, month.carryOverMinor), month.spentMinor);

  if (remaining <= 0) {
    return month.spentMinor > 0
      ? `${name}’s budget is already used up`
      : `The carry-over leaves nothing for ${name}`;
  }
  const perDay = dailyAllowance(remaining, month.period);
  /* Under one whole unit a day rounds down to nothing, which would mislead. */
  return perDay > 0
    ? `${formatMinor(perDay, { showFraction: false })} a day for the rest of ${name}`
    : `${money(remaining)} left for the rest of ${name}`;
}

export default function BudgetSettingsScreen() {
  const stored = useDefaultMonthlyBudget();
  const historyQuery = useBudgetHistory();
  const month = useBudgetSummary(currentPeriod());
  const carryOver = useCarryOverEnabled();
  const setCarryOver = useSetCarryOverEnabled();
  const save = useAction(setDefaultMonthlyBudget);
  /* Saving leaves the screen, so it happens once however often it is pressed. */
  const saveOnce = useSubmitOnce(async (amountMinor: Minor) => {
    const outcome = await save.run(amountMinor);
    if (!outcome.ok) return false;
    router.back();
    return true;
  });

  /* Seeded once from the stored figure. Re-seeding it on every change would
     fight the field mid-edit, since saving writes the value being typed. */
  const [entry, setEntry] = useState<string | null>(null);

  const currentEntry = entry ?? (stored.data === undefined ? '' : minorToEntry(stored.data));

  /* Newest first on screen; the walk itself needs oldest first. */
  const history = [...(historyQuery.data ?? [])].reverse();

  const amountMinor = entryToMinor(currentEntry);
  const isChanged = stored.data !== undefined && amountMinor !== stored.data;
  const canSave = amountMinor > 0 && isChanged && !save.isPending;

  const error = stored.error ?? historyQuery.error ?? month.error ?? carryOver.error;

  return (
    <FormScreen
      title="Monthly budget"
      onClose={() => router.back()}
      contentContainerClassName="gap-4 px-5 pb-8 pt-4"
      footer={
        isChanged || save.errorMessage !== null ? (
          <>
            {save.errorMessage !== null && (
              <Typography accessibilityRole="alert" className="type-caption text-danger">
                {save.errorMessage}
              </Typography>
            )}

            <Button
              label={save.isPending ? 'Saving…' : 'Save budget'}
              isDisabled={!canSave}
              onPress={() => void saveOnce.submit(amountMinor)}
            />
          </>
        ) : undefined
      }>
      <View className="items-center gap-3.5 rounded-[28px] bg-surface px-5 pb-6 pt-7">
        <BudgetStepper entry={currentEntry} onChangeEntry={setEntry} />
        {month.data !== undefined && amountMinor > 0 && (
          <Typography type="h5" weight="normal" className="text-center">
            {perDayLine(amountMinor, month.data)}
          </Typography>
        )}
      </View>

      <View className="gap-2">
        <ToggleRow
          card
          label="Carry overspending into next month"
          description={
            carryOver.data === false
              ? 'Off. Every month starts with the full budget.'
              : 'If you go over, the extra comes off next month, until you make it up. Money left over does not carry.'
          }
          value={carryOver.data ?? true}
          isDisabled={carryOver.data === undefined || setCarryOver.isPending}
          onValueChange={(next) => void setCarryOver.run(next)}
        />
        {setCarryOver.errorMessage !== null && (
          <Typography accessibilityRole="alert" className="type-caption px-5 text-danger">
            {setCarryOver.errorMessage}
          </Typography>
        )}
      </View>

      {error !== null ? (
        <ErrorState
          error={error}
          onRetry={() => {
            stored.refetch();
            historyQuery.refetch();
            month.refetch();
            carryOver.refetch();
          }}
        />
      ) : (
        <>
          {month.data !== undefined && month.data.recentMonths.length >= 2 && (
            <BudgetRecentMonths
              months={month.data.recentMonths}
              streak={month.data.streakMonths}
            />
          )}

          <SectionHeader
            label={carryOver.data === false ? 'Past months' : 'Carry-over history'}
            trailing={history.length > 0 ? 'Newest first' : undefined}
          />
          {historyQuery.data === undefined ? null : history.length === 0 ? (
            <EmptyState
              title="No history yet"
              description="Once you have a month of expenses, it shows up here."
            />
          ) : (
            <GroupCard>
              {history.map((period) => (
                <PeriodRow key={period.period} period={period} />
              ))}
            </GroupCard>
          )}
        </>
      )}
    </FormScreen>
  );
}
