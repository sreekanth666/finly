import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';

import { Toggle } from './toggle';

import type { AccountRow, CategoryRow } from '@/db/schema';
import type { Rule, RuleAction } from '@/domain/rules';
import { describeConditions, summariseConditions } from '@/features/rules/presentation';

export type RuleCardProps = {
  rule: Rule;
  /**
   * Actions reference ids, so the row is handed the catalogue to resolve them
   * against rather than querying for itself — a list of twenty rules would
   * otherwise run forty lookups.
   */
  categories: readonly CategoryRow[];
  accounts: readonly AccountRow[];
  /**
   * Position in the evaluation order, or null for a paused rule — a rule that
   * never runs has no place in the order, and saying so beats showing a number
   * that means nothing.
   */
  rank: number | null;
  onToggle: (isEnabled: boolean) => void;
  onPress?: () => void;
};

const describeUsage = (timesApplied: number) => {
  if (timesApplied === 0) return 'Not used yet';

  return `Used ${timesApplied} ${timesApplied === 1 ? 'time' : 'times'}`;
};

const describeAction = (
  action: RuleAction,
  categories: readonly CategoryRow[],
  accounts: readonly AccountRow[],
) => {
  switch (action.type) {
    case 'set_category': {
      /* The referenced row can be missing — absent from a restored backup.
         Saying so beats leaving a gap in the sentence. */
      const category = categories.find((row) => row.id === action.categoryId);
      return category === undefined ? 'missing category' : `file under ${category.name}`;
    }
    case 'set_account': {
      const account = accounts.find((row) => row.id === action.accountId);
      return account === undefined ? 'missing account' : `paid from ${account.name}`;
    }
    case 'set_counts_to_budget':
      return action.countsToBudget ? 'counts to budget' : 'off budget';
  }
};

/** Past this many conditions the full sentence stops being readable in a row. */
const FULL_SENTENCE_LIMIT = 2;

/**
 * One rule as a row of a card: its place in the evaluation order, what it
 * matches and fills in as a sentence, and how often it has earned its keep.
 */
export function RuleCard({ rule, categories, accounts, rank, onToggle, onPress }: RuleCardProps) {
  const { name, isEnabled, matchMode, conditions, actions, timesApplied } = rule;

  const when =
    conditions.length > FULL_SENTENCE_LIMIT
      ? summariseConditions(conditions, matchMode)
      : `When ${describeConditions(conditions, matchMode)}`;
  const then = actions.map((action) => describeAction(action, categories, accounts)).join(' · ');
  const usage = describeUsage(timesApplied);

  return (
    <View className="flex-row items-center gap-2 py-1">
      {/* The switch is a sibling, not a child, so it stays reachable on its own. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${rank === null ? 'Paused' : `Rule ${rank}`}: ${name}. ${when}. ${then}. ${usage}`}
        onPress={onPress}
        className="min-h-16 flex-1 flex-row items-center gap-3 py-2 active:opacity-60">
        {rank !== null && (
          <Typography className="type-body-sm min-w-5 text-muted">{rank}</Typography>
        )}
        <View className="flex-1 gap-0.5">
          <Typography type="body" weight="semibold" numberOfLines={1}>
            {name}
          </Typography>
          <Typography className="type-caption text-muted" numberOfLines={3}>
            {when}
          </Typography>
          <Typography className="type-caption" numberOfLines={2}>
            {then}
          </Typography>
          <Typography className="type-caption text-muted">{usage}</Typography>
        </View>
      </Pressable>

      <Toggle value={isEnabled} onValueChange={onToggle} accessibilityLabel={`Enable ${name}`} />
    </View>
  );
}
