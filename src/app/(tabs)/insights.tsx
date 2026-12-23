import { useLocalSearchParams } from 'expo-router';
import { Typography } from 'heroui-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView } from 'react-native';

import { CardUtilisationList } from '@/components/card-utilisation-list';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { Icon } from '@/components/icon';
import { ChartNoAxesColumn, ChevronDown, Plus } from '@/components/icons';
import { InlineError } from '@/components/inline-error';
import { InsightsCategories } from '@/components/insights-categories';
import { InsightsChanges } from '@/components/insights-changes';
import { monthName } from '@/components/insights-copy';
import { InsightsHeadline } from '@/components/insights-headline';
import { InsightsHighlights } from '@/components/insights-highlights';
import { InsightsMonths } from '@/components/insights-months';
import { InsightsPace } from '@/components/insights-pace';
import { InsightsPaidFrom } from '@/components/insights-paid-from';
import { InsightsRepeats } from '@/components/insights-repeats';
import { MonthPickerSheet } from '@/components/month-picker-sheet';
import { SafeAreaView } from '@/components/safe-area-view';
import { ScreenHeader } from '@/components/screen-header';
import { isPeriodKey, type PeriodKey } from '@/domain/period';
import type { BudgetScope } from '@/domain/spend';
import { useCardStandings } from '@/features/accounts/hooks';
import { useBudgetHistory } from '@/features/budget/hooks';
import { useInsightsMore, useInsightsTop } from '@/features/insights/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';
import { useCurrentPeriod } from '@/features/clock/hooks';

const firstParam = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** False until the first frame is on screen, for work nothing above the fold needs. */
function useAfterFirstPaint(): boolean {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setIsReady(true), 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);

  return isReady;
}

export default function InsightsScreen() {
  /* One push per press: a row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();
  const scroll = useRef<ScrollView>(null);

  /* Null is "the month being lived in", so it rolls over while the app is open. */
  const [picked, setPicked] = useState<PeriodKey | null>(null);
  const [isPicking, setIsPicking] = useState(false);

  /*
   * `?period=&at=` from Home. This tab stays mounted, so the params cannot seed
   * the state above; they are applied here, once per request. `at` changes with
   * every tap, which lets the same month re-apply after another was picked. A
   * malformed period is ignored.
   */
  const thisPeriod = useCurrentPeriod();
  const params = useLocalSearchParams<{
    period?: string | string[];
    at?: string | string[];
  }>();
  const requestedAt = firstParam(params.at);
  const [appliedAt, setAppliedAt] = useState<string | undefined>(undefined);

  if (requestedAt !== undefined && requestedAt !== appliedAt) {
    const requested = firstParam(params.period);
    setAppliedAt(requestedAt);
    if (requested !== undefined && isPeriodKey(requested)) {
      setPicked(requested === thisPeriod ? null : requested);
    }
  }

  /* A new request is for the top of the screen, wherever it was left. */
  useEffect(() => {
    if (appliedAt !== undefined) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [appliedAt]);

  const period = picked ?? thisPeriod;

  const history = useBudgetHistory();
  const top = useInsightsTop(period);
  const more = useInsightsMore(period, useAfterFirstPaint());
  const cards = useCardStandings();

  const view = top.data;
  const rest = more.data ?? null;
  const hasBudget = (history.data?.find((row) => row.period === period)?.budget ?? 0) > 0;
  const hasSpend = view !== undefined && view.totalMinor > 0;
  const month = monthName(period);

  /* Activity is already mounted, so `at` is what marks this as a new request. */
  const openActivity = (scope: BudgetScope, category?: string) =>
    navigate({
      pathname: '/transactions',
      params: {
        scope,
        period,
        at: String(Date.now()),
        ...(category === undefined ? {} : { category }),
      },
    });

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView
        ref={scroll}
        contentContainerClassName="gap-3.5 px-5 pb-6"
        showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title="Insights"
          trailing={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Choose a month, showing ${month}`}
              onPress={() => setIsPicking(true)}
              className="min-h-12 flex-row items-center gap-1 active:opacity-60">
              <Typography className="type-button text-link">{month}</Typography>
              <Icon icon={ChevronDown} color="link" size={18} strokeWidth={2.2} />
            </Pressable>
          }
        />

        {history.error !== null && (
          <InlineError message="Your months couldn't be loaded." onRetry={history.refetch} />
        )}

        {top.error !== null ? (
          <ErrorState error={top.error} onRetry={top.refetch} />
        ) : view === undefined ? null : hasSpend ? (
          <>
            <InsightsHeadline top={view} hasBudget={hasBudget} />
            {(view.spentMinor > 0 || view.previousSpentMinor > 0) && <InsightsPace top={view} />}
            <InsightsCategories top={view} onOpen={openActivity} />
            <InsightsChanges top={view} onOpen={(category) => openActivity('budget', category)} />
          </>
        ) : view.earliestPeriod === null ? (
          <EmptyState
            icon={ChartNoAxesColumn}
            title="No expenses yet"
            description="Add your first one and this screen will show where your money goes."
            action={{ label: 'Add expense', icon: Plus, onPress: () => navigate('/expense/new') }}
          />
        ) : (
          <EmptyState
            icon={ChartNoAxesColumn}
            title={view.isCurrent ? `Nothing spent yet in ${month}` : `Nothing spent in ${month}`}
            description={
              view.isCurrent
                ? 'Expenses you add this month are broken down here.'
                : 'Pick another month to see where that money went.'
            }
          />
        )}

        {/* Everything from here is below the fold and arrives together, so
            nothing already on screen is pushed down. */}
        {more.error !== null && (
          <InlineError message="The rest of Insights couldn't be loaded." onRetry={more.refetch} />
        )}
        {rest !== null && (
          <>
            {hasSpend && (
              <InsightsHighlights
                period={period}
                biggest={rest.biggest}
                mostOften={rest.mostOften}
                onOpenExpense={(id) => navigate(`/expense/${id}`)}
              />
            )}
            {hasSpend && <InsightsPaidFrom accounts={rest.paidFrom} />}
            <InsightsRepeats repeats={rest.repeats} />
            <InsightsMonths
              period={period}
              months={rest.recentMonths}
              usualMinor={rest.usualSpendMinor}
              budgetMinor={rest.budgetMinor}
            />
          </>
        )}

        {/* Utilisation is a billing-cycle figure, not a monthly one, so it does
            not follow the month picked above and shows even for an empty one. */}
        {(rest !== null || more.error !== null) &&
          (cards.error !== null ? (
            <InlineError message="Card utilisation couldn't be loaded." onRetry={cards.refetch} />
          ) : (
            (cards.data ?? []).length > 0 && (
              <CardUtilisationList
                title="Card utilisation"
                trailing="This cycle"
                cards={cards.data ?? []}
                onPressCard={(id) => navigate(`/card/${id}`)}
              />
            )
          ))}
      </ScrollView>

      <MonthPickerSheet
        isOpen={isPicking}
        onOpenChange={setIsPicking}
        periods={history.data ?? []}
        selected={period}
        onSelect={(key) => setPicked(key === thisPeriod ? null : key)}
      />
    </SafeAreaView>
  );
}
