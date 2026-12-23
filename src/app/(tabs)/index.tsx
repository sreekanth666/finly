import { Typography } from 'heroui-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Amount } from '@/components/amount';
import { ErrorState } from '@/components/error-state';
import { HomeHeader } from '@/components/home-header';
import { HomeHero } from '@/components/home-hero';
import { HomeLatest } from '@/components/home-latest';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { Undo2, X } from '@/components/icons';
import { InlineError } from '@/components/inline-error';
import { ReviewBanner } from '@/components/review-banner';
import { SafeAreaView } from '@/components/safe-area-view';
import { speakMinor } from '@/domain/money';
import {
  formatPeriodLong,
  formatPeriodMonth,
  parsePeriod,
  type PeriodKey,
} from '@/domain/period';
import {
  dismissCarryOverNotice,
  useBudgetHistory,
  useBudgetSummary,
  useCarryOverNotice,
} from '@/features/budget/hooks';
import { useCurrentPeriod } from '@/features/clock/hooks';
import { useExpenseFeed } from '@/features/expenses/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';

const RECENT_COUNT = 3;

export default function HomeScreen() {
  /* One push per press: the row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();

  const history = useBudgetHistory();
  const notice = useCarryOverNotice();

  /* Which month is on screen, as an offset from the newest rather than an index,
     so it survives the history growing underneath it. */
  const [monthsBack, setMonthsBack] = useState(0);

  const thisPeriod = useCurrentPeriod();

  const periods = history.data ?? [];
  const index = Math.max(0, periods.length - 1 - monthsBack);
  const periodKey = periods[index]?.period ?? thisPeriod;

  const summary = useBudgetSummary(periodKey);
  const recent = useExpenseFeed({ period: periodKey }, RECENT_COUNT);
  const recentRows = (recent.data?.groups ?? [])
    .flatMap((group) => group.items)
    .slice(0, RECENT_COUNT);

  if (history.error !== null) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={['top']}>
        <ErrorState error={history.error} onRetry={history.refetch} />
      </SafeAreaView>
    );
  }

  if (history.data === undefined) return null;

  const isCurrent = periodKey === thisPeriod;
  const isThisYear = parsePeriod(periodKey).year === parsePeriod(thisPeriod).year;
  const month = isThisYear ? formatPeriodMonth(periodKey) : formatPeriodLong(periodKey);
  const changedPeriods = notice.data?.periods ?? [];

  const selectPeriod = (key: PeriodKey) => {
    const position = periods.findIndex((candidate) => candidate.period === key);
    if (position >= 0) setMonthsBack(periods.length - 1 - position);
  };

  /* Those tabs are already mounted, so `at` is what tells them this is a new
     request rather than params they have already applied. */
  const openForMonth = (pathname: '/insights' | '/transactions') =>
    navigate({ pathname, params: { period: periodKey, at: String(Date.now()) } });

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView
        contentContainerClassName="gap-3 px-5 pb-6"
        showsVerticalScrollIndicator={false}>
        <HomeHeader
          period={periodKey}
          periods={periods}
          isThisYear={isThisYear}
          onSelectPeriod={selectPeriod}
        />

        {/* §4.3 and §10: a past total may change after the fact, and the user is
            told when it does rather than finding out by noticing. */}
        {changedPeriods.length > 0 && (
          <View className="flex-row items-center gap-3 rounded-3xl bg-surface py-1 pr-1 pl-5">
            <Icon icon={Undo2} color="link" size={20} />
            <Typography className="type-caption flex-1 py-2 text-muted">
              {`${changedPeriods.map(formatPeriodLong).join(', ')} changed — a settlement moved what an earlier month cost.`}
            </Typography>
            <IconButton
              icon={X}
              label="Dismiss"
              color="muted"
              size={20}
              onPress={() => {
                dismissCarryOverNotice();
                notice.refetch();
              }}
            />
          </View>
        )}

        {summary.error !== null ? (
          <InlineError message="Your budget couldn't be loaded." onRetry={summary.refetch} />
        ) : (
          summary.data !== undefined && (
            <HomeHero summary={summary.data} onPress={() => navigate('/settings/budget')} />
          )
        )}

        <ReviewBanner />

        {/* Budget and off-budget together (D3). Left out, not shown short, when
            the read fails: the card above already says so. */}
        {summary.error === null && summary.data !== undefined && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Everything in ${month}, ${speakMinor(summary.data.totalSpentMinor)}`}
            accessibilityHint="Opens Insights"
            onPress={() => openForMonth('/insights')}
            className="min-h-14 flex-row items-center justify-between gap-3 rounded-3xl bg-surface px-5 py-2 active:opacity-60">
            <Typography type="body" className="shrink">
              {`Everything in ${month}`}
            </Typography>
            <Amount
              value={summary.data.totalSpentMinor}
              className="type-amount text-foreground"
              showFraction={false}
            />
          </Pressable>
        )}

        <HomeLatest
          expenses={recentRows}
          error={recent.error}
          onRetry={recent.refetch}
          emptyText={
            isCurrent
              ? 'Nothing this month. Add an expense, or bring your history across from a spreadsheet in Settings.'
              : `Nothing in ${month}.`
          }
          onSeeAll={() =>
            isCurrent
              ? /* Every month, clearing whatever Activity was last filtered to. */
                navigate({ pathname: '/transactions', params: { at: String(Date.now()) } })
              : openForMonth('/transactions')
          }
          onPressExpense={(id) => navigate(`/expense/${id}`)}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
