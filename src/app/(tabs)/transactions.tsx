import { Typography } from 'heroui-native';
import { ChevronRight, Plus, Receipt, Search } from '@/components/icons';
import { useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { Amount } from '@/components/amount';
import { DropdownChip } from '@/components/chip';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { Icon } from '@/components/icon';
import { SafeAreaView } from '@/components/safe-area-view';
import { ScreenHeader } from '@/components/screen-header';
import { SearchField } from '@/components/search-field';
import { SwipeToDelete } from '@/components/swipe-to-delete';
import {
  monthLabel,
  TransactionFilters,
  type FilterPart,
  type FilterValues,
} from '@/components/transaction-filters';
import { TransactionRow, TRANSACTION_ROW_HEIGHT } from '@/components/transaction-row';
import { softDeleteExpense } from '@/db/repositories/expenses';
import type { ExpenseListItem } from '@/db/repositories/expenses';
import { useAction } from '@/db/use-action';
import { feedRowOffsets, flattenGroups, type FeedRow } from '@/domain/feed';
import { comparePeriods, isPeriodKey } from '@/domain/period';
import { isBudgetScope } from '@/domain/spend';
import { useReviewSummary } from '@/features/capture/hooks';
import { useAccounts, useCategories, useCategoriesByUse } from '@/features/catalog/hooks';
import { accountLabels } from '@/features/expenses/account-labels';
import { offerExpenseUndo } from '@/features/expenses/delete-undo';
import { useExpenseFeed } from '@/features/expenses/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';
import { useCurrentPeriod } from '@/features/clock/hooks';

/** One page of the feed. The list asks for more as it reaches the end. */
const PAGE_SIZE = 60;
/* The day heading: the 14 gap above it, its 20 line and the 6 to its card. The
   same number sizes the view and feeds getItemLayout. */
const HEADER_HEIGHT = 40;
/* Larger text than this would not fit the fixed heading. */
const MAX_SCALE = 1.3;

const NO_FILTERS: FilterValues = {
  period: null,
  categoryId: null,
  accountId: null,
  budgetScope: null,
};

const firstParam = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

export default function TransactionsScreen() {
  /* One push per press: the row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();

  const [search, setSearch] = useState('');
  const [values, setValues] = useState<FilterValues>(NO_FILTERS);
  const { period, categoryId, accountId, budgetScope } = values;
  /* The part stays put while the sheet closes, so its content doesn't jump. */
  const [sheet, setSheet] = useState<{ isOpen: boolean; part: FilterPart }>({
    isOpen: false,
    part: 'month',
  });
  const [limit, setLimit] = useState(PAGE_SIZE);

  /*
   * `?scope=&period=&at=` when opened from the spend summary on Home,
   * `?account=&at=` from a card's own screen, and `?category=` likewise.
   *
   * This tab stays mounted for the life of the app, so the params cannot seed
   * the state above — those initialisers ran long before the tap. They are
   * applied here instead, once per request: `at` changes with every tap, which
   * is what lets the same card re-apply after the filters were cleared by hand.
   * Everything else is reset, so the list is exactly the expenses behind the
   * figure that was tapped. Anything malformed is ignored rather than refused.
   */
  const thisPeriod = useCurrentPeriod();
  const params = useLocalSearchParams<{
    scope?: string | string[];
    period?: string | string[];
    account?: string | string[];
    category?: string | string[];
    at?: string | string[];
  }>();
  const requestedAt = firstParam(params.at);
  const [appliedAt, setAppliedAt] = useState<string | undefined>(undefined);

  if (requestedAt !== undefined && requestedAt !== appliedAt) {
    const scope = firstParam(params.scope);
    const requestedPeriod = firstParam(params.period);
    /* A month that has not happened yet is ignored, like a malformed one. */
    const month =
      requestedPeriod !== undefined &&
      isPeriodKey(requestedPeriod) &&
      comparePeriods(requestedPeriod, thisPeriod) <= 0
        ? requestedPeriod
        : null;

    setAppliedAt(requestedAt);
    setSearch('');
    setLimit(PAGE_SIZE);
    /* An id that names no account or category simply matches nothing, which the
       empty state already explains with a way out. */
    setValues({
      period: month,
      categoryId: firstParam(params.category) ?? null,
      accountId: firstParam(params.account) ?? null,
      budgetScope: isBudgetScope(scope) ? scope : null,
    });
  }

  /*
   * Deferring the search keeps typing responsive: the query runs against the
   * settled value while the field itself stays on the latest keystroke.
   */
  const deferredSearch = useDeferredValue(search);

  /* Archived ones too, so a filter arriving for one can still be named. */
  const categories = useCategories(true);
  const categoriesByUse = useCategoriesByUse();
  const accounts = useAccounts(true);
  /* The same read as Home's card, so the two never show different numbers. */
  const waiting = useReviewSummary().data?.count ?? 0;

  const feed = useExpenseFeed(
    {
      period: period ?? undefined,
      categoryIds: categoryId === null ? undefined : [categoryId],
      accountIds: accountId === null ? undefined : [accountId],
      search: deferredSearch,
      budgetScope: budgetScope ?? undefined,
    },
    limit,
  );

  const rows = useMemo<FeedRow<ExpenseListItem>[]>(
    () => (feed.data === undefined ? [] : flattenGroups(feed.data.groups)),
    [feed.data],
  );
  const offsets = useMemo(
    () => feedRowOffsets(rows, { header: HEADER_HEIGHT, row: TRANSACTION_ROW_HEIGHT }),
    [rows],
  );

  const remove = useAction(softDeleteExpense);

  const isFiltered =
    search.trim().length > 0 || Object.values(values).some((value) => value !== null);

  const clearFilters = () => {
    setSearch('');
    setValues(NO_FILTERS);
  };

  /* Most used first for the sheet; the archived rest follow, shown only if selected. */
  const ranked = categoriesByUse.data ?? [];
  const sheetCategories = [
    ...ranked,
    ...(categories.data ?? []).filter((category) => category.isArchived),
  ];
  const categoryName = categories.data?.find((category) => category.id === categoryId)?.name;
  /* As the filter sheet names it, so two of one name are told apart here too. */
  const accountName =
    accountId === null
      ? undefined
      : accountLabels(
          (accounts.data ?? []).filter((account) => !account.isArchived || account.id === accountId),
        ).get(accountId);
  /* Nothing to choose between until an account exists. */
  const hasAccounts =
    accountId !== null || (accounts.data ?? []).some((account) => !account.isArchived);

  const openSheet = (part: FilterPart) => setSheet({ isOpen: true, part });

  const total = feed.data?.total;
  /* The chips name the month, category and account; the budget side has none. */
  const summary =
    total === undefined
      ? ''
      : [
          total === 1 ? '1 expense' : `${total} expenses`,
          budgetScope === 'budget'
            ? 'in budget'
            : budgetScope === 'off-budget'
              ? 'outside budget'
              : null,
        ]
          .filter(Boolean)
          .join(', ');

  /* The chips fill the row until a choice lengthens one. After that they keep
     their own width, so one that wraps does not stretch across a whole line. */
  const chipFit =
    period !== null || categoryId !== null || accountId !== null ? 'grow-0' : undefined;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      {/* The header, search and filters sit outside the list so they stay
          reachable however far the feed is scrolled. */}
      <View className="gap-3.5 px-5">
        <ScreenHeader title="Activity" />

        <SearchField value={search} onChangeText={setSearch} accessibilityLabel="Search activity" />

        {/* Wraps rather than truncating the labels on a narrow or large-text phone. */}
        <View className="flex-row flex-wrap gap-2">
          <DropdownChip
            label={period === null ? 'Month' : monthLabel(period)}
            accessibilityLabel={
              period === null ? 'Filter by month' : `Month: ${monthLabel(period)}`
            }
            active={period !== null}
            className={chipFit}
            onPress={() => openSheet('month')}
          />
          <DropdownChip
            label={categoryName ?? 'Category'}
            accessibilityLabel={
              categoryId === null ? 'Filter by category' : `Category: ${categoryName ?? 'unknown'}`
            }
            active={categoryId !== null}
            className={chipFit}
            onPress={() => openSheet('category')}
          />
          {hasAccounts && (
            <DropdownChip
              label={accountName ?? 'Account'}
              accessibilityLabel={
                accountId === null ? 'Filter by account' : `Account: ${accountName ?? 'unknown'}`
              }
              active={accountId !== null}
              className={chipFit}
              onPress={() => openSheet('account')}
            />
          )}
        </View>

        {waiting > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Opens the review inbox"
            onPress={() => navigate('/inbox')}
            className="min-h-[52px] flex-row items-center justify-between gap-3 rounded-[20px] bg-amber py-2 pr-4 pl-5 active:opacity-60">
            <Typography type="body" weight="semibold" className="shrink text-amber-foreground">
              {waiting === 1 ? '1 expense detected' : `${waiting} expenses detected`}
            </Typography>
            <Icon icon={ChevronRight} color="amber-foreground" size={20} strokeWidth={2.2} />
          </Pressable>
        )}

        {isFiltered && total !== undefined && total > 0 && (
          <View className="flex-row items-center justify-between gap-3 px-5">
            <Typography className="type-body-sm shrink text-muted">{summary}</Typography>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear filters"
              onPress={clearFilters}
              className="min-h-12 justify-center pl-3 active:opacity-60">
              <Typography className="type-button text-link">Clear</Typography>
            </Pressable>
          </View>
        )}
      </View>

      {feed.error !== null ? (
        <View className="flex-1">
          <ErrorState error={feed.error} onRetry={feed.refetch} />
        </View>
      ) : (
        <View className="flex-1">
          <FlatList
            className="flex-1"
            /* Without these, tapping a result while the search keyboard is up is
               spent dismissing the keyboard and the row never opens — the two-tap
               select. `on-drag` keeps scrolling the list feeling like scrolling. */
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            data={rows}
            keyExtractor={(row) => row.key}
            renderItem={({ item }) =>
              item.type === 'header' ? (
                <View
                  style={{ height: HEADER_HEIGHT }}
                  className="flex-row items-end justify-between gap-3 px-5 pb-1.5">
                  <Typography
                    accessibilityRole="header"
                    type="body-sm"
                    weight="semibold"
                    className="shrink text-muted"
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_SCALE}>
                    {item.label}
                  </Typography>
                  <Amount
                    value={item.totalMinor}
                    className="type-body-sm text-muted"
                    fractionClassName="type-body-sm"
                    showFraction="auto"
                    maxFontSizeMultiplier={MAX_SCALE}
                  />
                </View>
              ) : (
                <SwipeToDelete
                  accessibilityLabel={item.item.item}
                  first={item.isFirst}
                  last={item.isLast}
                  onDelete={async () => {
                    const outcome = await remove.run(item.item.id);
                    /* Offer the undo only once the delete actually landed —
                       otherwise a failed write leaves an Undo for something that
                       was never deleted. */
                    if (outcome.ok) offerExpenseUndo({ id: item.item.id, item: item.item.item });
                  }}>
                  <TransactionRow
                    expense={item.item}
                    meta="none"
                    first={item.isFirst}
                    last={item.isLast}
                    onPress={() => navigate(`/expense/${item.item.id}`)}
                  />
                </SwipeToDelete>
              )
            }
            /* Uniform row heights are the whole reason the feed is flattened: a
               variable-height day group cannot supply this, and without it a fast
               scroll leaves blank space behind. */
            getItemLayout={(_, index) => {
              const offset = offsets[index] ?? 0;
              return { length: (offsets[index + 1] ?? offset) - offset, offset, index };
            }}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={7}
            removeClippedSubviews
            onEndReachedThreshold={0.6}
            onEndReached={() => {
              if (feed.data?.hasMore === true) setLimit((current) => current + PAGE_SIZE);
            }}
            contentContainerClassName="px-5 pb-6"
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              feed.data === undefined ? null : isFiltered ? (
                <EmptyState
                  icon={Search}
                  title="Nothing matches"
                  description="No expenses match this filter. Try widening it."
                  action={{ label: 'Clear filters', onPress: clearFilters }}
                />
              ) : (
                <EmptyState
                  icon={Receipt}
                  title="No expenses yet"
                  description="Add one by hand, or bring your history across from a spreadsheet in Settings."
                  action={{ label: 'Add expense', icon: Plus, onPress: () => navigate('/expense/new') }}
                />
              )
            }
          />
          {/* Stops scrolled cards 8 short of the chips. Laid over the list rather
              than spacing it: at rest it only covers the gap above the first day,
              and the list's row offsets stay as measured. */}
          <View pointerEvents="none" className="absolute inset-x-0 top-0 h-2 bg-background" />
        </View>
      )}

      <TransactionFilters
        isOpen={sheet.isOpen}
        onOpenChange={(isOpen) => setSheet((current) => ({ ...current, isOpen }))}
        part={sheet.part}
        values={values}
        onChange={(next) => {
          setValues((current) => ({ ...current, ...next }));
          setLimit(PAGE_SIZE);
        }}
        categories={sheetCategories}
        accounts={accounts.data ?? []}
        resultCount={total}
      />
    </SafeAreaView>
  );
}
