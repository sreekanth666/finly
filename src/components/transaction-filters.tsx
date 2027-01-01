import { Typography } from 'heroui-native';
import { Fragment, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from './button';
import { ChipWrap, type ChipOption } from './chip';
import { Sheet } from './sheet';

import {
  addPeriods,
  currentPeriod,
  formatPeriodLong,
  formatPeriodMonth,
  parsePeriod,
  periodsBetween,
  type PeriodKey,
} from '@/domain/period';
import { isBudgetScope, type BudgetScope } from '@/domain/spend';
import { accountLabels, type LabelledAccount } from '@/features/expenses/account-labels';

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
  /** Held by name, so a month rollover doesn't move it. Null is every month. */
  period: PeriodKey | null;
  categoryId: string | null;
  accountId: string | null;
  budgetScope: BudgetScope | null;
};

export type TransactionFiltersProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Its list opens in full, at the top of the sheet. */
  part: FilterPart;
  values: FilterValues;
  onChange: (next: Partial<FilterValues>) => void;
  /** Every category and account, archived ones included, in the order to offer. */
  categories: readonly Named[];
  accounts: readonly (Named & LabelledAccount)[];
  /** Undefined while the feed has no answer, which only affects the button. */
  resultCount: number | undefined;
};

/** A month's name, with its year only where that isn't obvious. */
export function monthLabel(period: PeriodKey): string {
  const now = currentPeriod();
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
          body.onChange({ period: null, categoryId: null, accountId: null, budgetScope: null }),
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
  const { period, categoryId, accountId, budgetScope } = values;

  /* A month reached from Home can be further back than a year. */
  const now = currentPeriod();
  const reach = period === null ? 0 : periodsBetween(period, now).length;
  const months = Array.from({ length: Math.max(MONTHS, reach) }, (_, back) => {
    const month = addPeriods(now, -back);
    return { id: month, label: monthLabel(month) };
  });
  const offered = (rows: readonly Named[], selected: string | null) =>
    rows
      .filter((row) => !row.isArchived || row.id === selected)
      .map((row) => ({ id: row.id, label: row.name }));
  /* Told apart among those on offer, so an archived namesake out of sight
     doesn't add a suffix. */
  const labels = accountLabels(
    accounts.filter((account) => !account.isArchived || account.id === accountId),
  );
  const accountOptions = offered(accounts, accountId).map(({ id, label }) => ({
    id,
    label: labels.get(id) ?? label,
  }));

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

  const sections = {
    month: section(
      'month',
      'Month',
      months,
      period,
      FIRST_MONTHS,
      (next) => onChange({ period: next }),
    ),
    category: section(
      'category',
      'Category',
      offered(categories, categoryId),
      categoryId,
      FIRST_CATEGORIES,
      (next) => onChange({ categoryId: next }),
    ),
    /* No accounts yet means nothing to choose between. */
    account:
      accountOptions.length > 0 &&
      section('account', 'Account', accountOptions, accountId, FIRST_ACCOUNTS, (next) =>
        onChange({ accountId: next }),
      ),
  };
  /* The section asked for leads, so the sheet opens on it. */
  const order = [part, ...(['month', 'category', 'account'] as const).filter((id) => id !== part)];

  return (
    <View className="gap-[18px]">
      {order.map((id) => (
        <Fragment key={id}>{sections[id]}</Fragment>
      ))}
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
