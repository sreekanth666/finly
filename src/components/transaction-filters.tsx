import { Typography } from 'heroui-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from './button';
import { ChipWrap, type ChipOption } from './chip';
import { Sheet } from './sheet';

import { addPeriods, currentPeriod, formatPeriodLong, formatPeriodMonth, parsePeriod } from '@/domain/period';
import { isBudgetScope, type BudgetScope } from '@/domain/spend';

/** The part of the sheet a chip on the screen asks for. */
export type FilterPart = 'month' | 'category' | 'account';

/** As far back as the month list offers unasked. A year covers every carry-over. */
const MONTHS = 12;

/* How many of each show before "More". */
const FIRST_MONTHS = 4;
const FIRST_CATEGORIES = 5;
const FIRST_ACCOUNTS = 3;

const SCOPE_OPTIONS: ChipOption<string>[] = [
  { id: 'budget', label: 'In budget' },
  { id: 'off-budget', label: 'Outside budget' },
];

type Named = { id: string; name: string; isArchived: boolean };

export type FilterValues = {
  monthsBack: number | null;
  categoryId: string | null;
  accountId: string | null;
  budgetScope: BudgetScope | null;
};

export type TransactionFiltersProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Its list opens in full. */
  part: FilterPart;
  values: FilterValues;
  onChange: (next: Partial<FilterValues>) => void;
  /** Every category and account, archived ones included, in the order to offer. */
  categories: readonly Named[];
  accounts: readonly Named[];
  /** Undefined while the feed has no answer, which only affects the button. */
  resultCount: number | undefined;
};

/** The month `back` months ago, with its year only where that isn't obvious. */
export function monthLabel(back: number): string {
  const now = currentPeriod();
  const period = addPeriods(now, -back);
  return parsePeriod(period).year === parsePeriod(now).year
    ? formatPeriodMonth(period)
    : formatPeriodLong(period);
}

export function TransactionFilters({
  isOpen,
  onOpenChange,
  resultCount,
  ...body
}: TransactionFiltersProps) {
  const label =
    resultCount === undefined
      ? 'Done'
      : resultCount === 1
        ? 'Show 1 expense'
        : `Show ${resultCount} expenses`;

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Filter"
      roomy
      size="85%"
      showClose={false}
      action={{
        label: 'Clear',
        onPress: () =>
          body.onChange({ monthsBack: null, categoryId: null, accountId: null, budgetScope: null }),
      }}
      /* The filters apply as they are tapped, so this only dismisses. */
      footer={<Button label={label} onPress={() => onOpenChange(false)} />}>
      <FilterBody {...body} />
    </Sheet>
  );
}

/* Mounted by the sheet on each opening, so what "More" expanded starts over and
   the months are named from today even if this tab has been up for weeks. */
function FilterBody({
  part,
  values,
  onChange,
  categories,
  accounts,
}: Omit<TransactionFiltersProps, 'isOpen' | 'onOpenChange' | 'resultCount'>) {
  /* `part` is read on every render: reopening before the close animation ends
     reuses this body. */
  const [expanded, setExpanded] = useState<readonly FilterPart[]>([]);
  const { monthsBack, categoryId, accountId, budgetScope } = values;

  /* A month reached from Home can be further back than a year. */
  const months = Array.from(
    { length: Math.max(MONTHS, (monthsBack ?? 0) + 1) },
    (_, back) => ({ id: String(back), label: monthLabel(back) }),
  );
  const offered = (rows: readonly Named[], selected: string | null) =>
    rows
      .filter((row) => !row.isArchived || row.id === selected)
      .map((row) => ({ id: row.id, label: row.name }));
  const accountOptions = offered(accounts, accountId);

  const section = (
    id: FilterPart,
    heading: string,
    options: ChipOption<string>[],
    selected: string | null,
    first: number,
    onSelect: (next: string | null) => void,
  ) => {
    const isAll = id === part || expanded.includes(id) || options.length <= first;
    /* A selection past the fold stays in view. */
    const shown = isAll
      ? options
      : options.filter((option, index) => index < first || option.id === selected);

    return (
      <Section heading={heading}>
        <ChipWrap
          tone="surface"
          options={shown}
          selectedId={selected}
          onSelect={(next) => onSelect(next === selected ? null : next)}
          more={
            isAll || shown.length === options.length
              ? undefined
              : { label: 'More', tone: 'surface', onPress: () => setExpanded((open) => [...open, id]) }
          }
          accessibilityLabel={heading}
        />
      </Section>
    );
  };

  return (
    <View className="gap-[18px]">
      {section(
        'month',
        'Month',
        months,
        monthsBack === null ? null : String(monthsBack),
        FIRST_MONTHS,
        (next) => onChange({ monthsBack: next === null ? null : Number(next) }),
      )}
      {section('category', 'Category', offered(categories, categoryId), categoryId, FIRST_CATEGORIES, (next) =>
        onChange({ categoryId: next }),
      )}
      {/* No accounts yet means nothing to choose between. */}
      {accountOptions.length > 0 &&
        section('account', 'Account', accountOptions, accountId, FIRST_ACCOUNTS, (next) =>
          onChange({ accountId: next }),
        )}
      <Section heading="Budget">
        <ChipWrap
          tone="surface"
          options={SCOPE_OPTIONS}
          selectedId={budgetScope}
          /* Tapping the chosen one clears it, as in the sections above. */
          onSelect={(next) =>
            onChange({ budgetScope: next !== budgetScope && isBudgetScope(next) ? next : null })
          }
          accessibilityLabel="Budget"
        />
      </Section>
    </View>
  );
}

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <View className="gap-2.5">
      <Typography accessibilityRole="header" className="type-heading">
        {heading}
      </Typography>
      {children}
    </View>
  );
}
