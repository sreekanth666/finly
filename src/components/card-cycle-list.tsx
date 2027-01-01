import { Typography } from 'heroui-native';
import { View } from 'react-native';

import { Amount } from './amount';
import { Button } from './button';
import { GroupCard } from './group-card';
import { SectionHeader } from './section-header';
import { SettingsRow } from './settings-row';

import type { ExpenseListItem } from '@/db/repositories/expenses';
import { speakMinor } from '@/domain/money';
import { formatDayShort } from '@/domain/period';

/** The newest few; the rest are a tap away in Activity. */
const SHOWN = 5;

/** What the cycle figure above adds up. */
export function CardCycleList({
  expenses,
  heading,
  onOpen,
  onSeeAll,
}: {
  expenses: readonly ExpenseListItem[];
  heading: string;
  onOpen: (id: string) => void;
  onSeeAll: () => void;
}) {
  const seeAll = (
    <Button
      label="See all"
      tone="text"
      size="sm"
      accessibilityLabel="See this card's transactions"
      onPress={onSeeAll}
    />
  );

  return (
    <View className="gap-4">
      <View className="pt-2">
        {/* Takes back what the 48 button adds over the 22 heading, so the row
            is as tall as the words and the button keeps its target. */}
        <View className="-my-[13px]">
          <SectionHeader label={heading} trailing={seeAll} />
        </View>
      </View>
      <GroupCard>
        {expenses.length === 0 ? (
          /* Only this cycle is listed: the card may well have history. */
          <Typography className="type-body-sm py-4 text-muted">
            {`Nothing spent ${heading.toLowerCase()}.`}
          </Typography>
        ) : (
          expenses.slice(0, SHOWN).map((expense) => {
            const day = formatDayShort(expense.occurredAt);
            return (
              <SettingsRow
                key={expense.id}
                label={expense.item}
                description={day}
                accessibilityLabel={`${expense.item}, ${day}, ${speakMinor(expense.effectiveMinor)}`}
                onPress={() => onOpen(expense.id)}
                trailing={
                  <View>
                    {/* The settled figure, which is what the cycle total counts. */}
                    <Amount value={expense.effectiveMinor} showFraction="auto" />
                  </View>
                }
              />
            );
          })
        )}
      </GroupCard>
    </View>
  );
}
