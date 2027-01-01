import { Typography } from 'heroui-native';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AccountSheet } from './account-sheet';
import { Button } from './button';
import { CategorySheet } from './category-sheet';
import { FormScreen } from './form-screen';
import { Icon } from './icon';
import { IconButton } from './icon-button';
import { FALLBACK_ICON_NAME } from './icon-registry';
import { ChevronDown, ChevronUp, Minus, Sparkles } from './icons';
import { InlineError } from './inline-error';
import { NewCategorySheet } from './new-category-sheet';
import { RuleChoiceSheet } from './rule-choice-sheet';
import { RulePill } from './rule-pill';
import { Segmented } from './segmented';
import { TextField } from './text-field';
import { Toggle } from './toggle';

import { useDbQuery, type TableName } from '@/db/live';
import { listAccounts } from '@/db/repositories/accounts';
import { listCategories } from '@/db/repositories/categories';
import { listMatchTargets } from '@/db/repositories/expenses';
import { suggestIcon } from '@/domain/category-icons';
import {
  countMatches,
  ruleMatches,
  suggestRuleName,
  type RuleAction,
  type RuleCondition,
} from '@/domain/rules';
import { accountDetail } from '@/features/accounts/presentation';
import { useCreateCategory } from '@/features/catalog/hooks';
import { FIELD_OPTIONS, OPERATOR_LABELS, OPERATOR_OPTIONS } from '@/features/rules/presentation';
import { useAppColor } from '@/theme';

export type RuleDraft = {
  name: string;
  isEnabled: boolean;
  priority: string;
  matchMode: 'all' | 'any';
  conditions: RuleCondition[];
  categoryId: string | null;
  accountId: string | null;
  /** null leaves the budget flag alone; a rule need not touch every field. */
  countsToBudget: boolean | null;
};

const EMPTY_CONDITION: RuleCondition = { field: 'item', operator: 'contains', value: '' };

const EMPTY_DRAFT: RuleDraft = {
  name: '',
  isEnabled: true,
  priority: '50',
  matchMode: 'all',
  conditions: [EMPTY_CONDITION],
  categoryId: null,
  accountId: null,
  countsToBudget: null,
};

const MATCH_MODES = [
  { id: 'all' as const, label: 'Match all' },
  { id: 'any' as const, label: 'Match any' },
];

/* Phrased to finish the sentence "and …". */
const BUDGET_OPTIONS = [
  { id: 'leave', label: 'leave the budget alone' },
  { id: 'counts', label: 'count it toward the budget' },
  { id: 'excluded', label: 'keep it off budget' },
];

/* A row in each picker that takes the choice back. */
const NO_CHOICE = '__none';

/**
 * The rule preview reads real expenses now. It used to be a module-scope
 * snapshot of the fixture, which meant the "matches N of M" figure was fixed at
 * import time and could never answer the question it was asking.
 *
 * Capped rather than unbounded: the preview is a sanity check on a rule being
 * written, and scanning the last few hundred expenses answers that as well as
 * scanning ten thousand would.
 */
const MATCH_TARGET_LIMIT = 500;
const TARGET_TABLES: readonly TableName[] = ['expenses'];

const PREVIEW_LIMIT = 3;

export type RuleNames = { categoryName: string | null; accountName: string | null };

export type RuleEditorProps = {
  /** The header until the rule has a name or something to suggest one from. */
  title: string;
  initial?: Partial<RuleDraft>;
  submitLabel: string;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  /** Edit-only. Providing it shows the destructive action. */
  onDelete?: () => void;
  /** Shown above the form — what a template is showing, and anything it couldn't fill. */
  intro?: ReactNode;
  /** `names` is what the chosen category and account are called, to name an unnamed rule. */
  onSubmit: (draft: RuleDraft, names: RuleNames) => void;
  onClose: () => void;
};

type Picker = 'field' | 'operator' | 'category' | 'account' | 'budget';

function Words({ children }: { children: string }) {
  return (
    <Typography type="h4" weight="normal">
      {children}
    </Typography>
  );
}

/**
 * One editor, two routes — the same split as ExpenseForm and AccountEditor.
 * The rule reads as a sentence, and each word that can change is a pill.
 *
 * The match preview is the point of the screen: §7.5 asks that a rule can be
 * judged before it is saved, so the count and its examples recompute on every
 * keystroke rather than waiting for a save.
 */
export function RuleEditor({
  title,
  initial,
  submitLabel,
  isSubmitting = false,
  errorMessage = null,
  onDelete,
  intro,
  onSubmit,
  onClose,
}: RuleEditorProps) {
  const [draft, setDraft] = useState<RuleDraft>({ ...EMPTY_DRAFT, ...initial });
  const [picker, setPicker] = useState<Picker | null>(null);
  /* Kept after a picker closes: its rows stay on screen until it has slid away. */
  const [conditionIndex, setConditionIndex] = useState(0);
  const [isNewCategoryOpen, setIsNewCategoryOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const targetsQuery = useDbQuery(`match-targets:${MATCH_TARGET_LIMIT}`, TARGET_TABLES, (database) =>
    listMatchTargets(MATCH_TARGET_LIMIT, database),
  );
  /* Memoised so the two previews below actually memoise: a bare `?? []`
     builds a new array every render, which defeats their dependency lists. */
  const targets = useMemo(() => targetsQuery.data ?? [], [targetsQuery.data]);

  /* Archived rows too, so an old rule can still name what it points at. */
  const accountsQuery = useDbQuery('rule-editor:accounts', ['accounts'], (database) =>
    listAccounts({ includeArchived: true }, database),
  );
  const categoriesQuery = useDbQuery('rule-editor:categories', ['categories'], (database) =>
    listCategories({ includeArchived: true }, database),
  );
  const createCategory = useCreateCategory();
  /* Inside a white card the fields take the page colour, as on the board. */
  const fieldColor = useAppColor('background');

  const allAccounts = accountsQuery.data ?? [];
  const allCategories = categoriesQuery.data ?? [];

  /* Actions reference accounts by id now. Keying on the display name meant a
     renamed card silently detached every rule that filled it in. */
  const account = allAccounts.find((row) => row.id === draft.accountId);
  const category = allCategories.find((row) => row.id === draft.categoryId);
  const names: RuleNames = {
    categoryName: category?.name ?? null,
    accountName: account?.name ?? null,
  };

  const categoryLabel =
    draft.categoryId === null
      ? 'choose a category'
      : (category?.name ?? (categoriesQuery.data === undefined ? '…' : 'Missing category'));
  const accountLabel =
    draft.accountId === null
      ? 'any account'
      : (account?.name ?? (accountsQuery.data === undefined ? '…' : 'Missing account'));

  const set = <K extends keyof RuleDraft>(key: K, value: RuleDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const setCondition = (index: number, patch: Partial<RuleCondition>) =>
    setDraft((current) => ({
      ...current,
      conditions: current.conditions.map((condition, i) =>
        i === index ? { ...condition, ...patch } : condition
      ),
    }));

  const addCondition = () =>
    setDraft((current) => ({ ...current, conditions: [...current.conditions, EMPTY_CONDITION] }));

  const removeCondition = (index: number) =>
    setDraft((current) => ({
      ...current,
      conditions: current.conditions.filter((_, i) => i !== index),
    }));

  const matches = useMemo(
    () => targets.filter((target) => ruleMatches(draft, target)),
    [draft, targets]
  );
  const matchCount = useMemo(() => countMatches(draft, targets), [draft, targets]);

  const hasAction =
    draft.categoryId !== null || draft.accountId !== null || draft.countsToBudget !== null;
  const hasValue = draft.conditions.some((condition) => condition.value.trim().length > 0);
  /* No name needed: an unnamed rule is saved under the suggested one. */
  const canSave = hasValue && hasAction;

  const actions: RuleAction[] = [];
  if (draft.categoryId !== null) actions.push({ type: 'set_category', categoryId: draft.categoryId });
  if (draft.accountId !== null) actions.push({ type: 'set_account', accountId: draft.accountId });
  if (draft.countsToBudget !== null) {
    actions.push({ type: 'set_counts_to_budget', countsToBudget: draft.countsToBudget });
  }
  const suggestedName = suggestRuleName(draft.conditions, actions, names);
  const heading = draft.name.trim() || (hasValue ? suggestedName : title);

  const budgetChoice =
    draft.countsToBudget === null ? 'leave' : draft.countsToBudget ? 'counts' : 'excluded';
  const budgetLabel = BUDGET_OPTIONS.find((option) => option.id === budgetChoice)!.label;

  const openCondition = (kind: 'field' | 'operator', index: number) => {
    setConditionIndex(index);
    setPicker(kind);
  };
  const closePicker = (open: boolean) => {
    if (!open) setPicker(null);
  };
  const edited = draft.conditions[conditionIndex];

  const matchModes = (
    <Segmented
      on="card"
      options={MATCH_MODES}
      selectedId={draft.matchMode}
      onSelect={(mode) => set('matchMode', mode)}
    />
  );

  return (
    <FormScreen
      title={heading}
      headerTrailing={
        <Toggle
          value={draft.isEnabled}
          onValueChange={(value) => set('isEnabled', value)}
          accessibilityLabel="Rule enabled"
        />
      }
      onClose={onClose}
      contentContainerClassName="gap-4 px-5 pb-6 pt-4"
      footer={
        <View className="gap-1.5">
          {errorMessage !== null && (
            <Typography accessibilityRole="alert" className="type-caption text-danger">
              {errorMessage}
            </Typography>
          )}
          <Button
            label={submitLabel}
            isBusy={isSubmitting}
            isDisabled={!canSave}
            onPress={() => onSubmit(draft, names)}
          />
          {onDelete && <Button label="Delete rule" tone="danger" onPress={onDelete} />}
        </View>
      }>
      {intro}

      {/* --- Conditions ------------------------------------------------ */}
      <View className="gap-3.5 rounded-3xl bg-surface px-5 py-[22px]">
        {draft.conditions.length > 1 && matchModes}

        {draft.conditions.map((condition, index) => (
          <View key={index} className="gap-3.5">
            <View className="flex-row items-center gap-2">
              <View className="flex-1 flex-row flex-wrap items-center gap-2">
                <Words>{index === 0 ? 'When' : draft.matchMode === 'all' ? 'and' : 'or'}</Words>
                <RulePill
                  name="Field"
                  label={condition.field}
                  onPress={() => openCondition('field', index)}
                />
                <RulePill
                  name="Comparison"
                  label={OPERATOR_LABELS[condition.operator]}
                  onPress={() => openCondition('operator', index)}
                />
              </View>
              {draft.conditions.length > 1 && (
                <IconButton
                  icon={Minus}
                  color="muted"
                  size={20}
                  label={`Remove condition ${index + 1}`}
                  onPress={() => removeCondition(index)}
                  className="-mr-3"
                />
              )}
            </View>

            <TextField
              placeholder="swiggy"
              value={condition.value}
              onChangeText={(value) => setCondition(index, { value })}
              autoCapitalize="none"
              accessibilityLabel="Text to match"
              style={{ minHeight: 56, fontSize: 20, lineHeight: 26, backgroundColor: fieldColor }}
            />
          </View>
        ))}

        <Button
          tone="text"
          size="sm"
          label="Add another condition"
          onPress={addCondition}
          className="self-start"
        />
      </View>

      {/* --- Actions --------------------------------------------------- */}
      <View className="gap-3.5 rounded-3xl bg-surface px-5 py-[22px]">
        <View className="flex-row flex-wrap items-center gap-2">
          <Words>File it under</Words>
          <RulePill name="Category" label={categoryLabel} onPress={() => setPicker('category')} />
        </View>
        <View className="flex-row flex-wrap items-center gap-2">
          <Words>paid from</Words>
          <RulePill name="Account" label={accountLabel} onPress={() => setPicker('account')} />
        </View>
        <View className="flex-row flex-wrap items-center gap-2">
          <Words>and</Words>
          <RulePill name="Budget" label={budgetLabel} onPress={() => setPicker('budget')} />
        </View>

        {!hasAction && (
          <Typography className="type-caption text-muted">
            A rule has to fill in at least one field to be worth running.
          </Typography>
        )}
        {createCategory.errorMessage !== null && (
          <Typography accessibilityRole="alert" className="type-caption text-danger">
            {createCategory.errorMessage}
          </Typography>
        )}
        {(categoriesQuery.error !== null || accountsQuery.error !== null) && (
          <InlineError
            message="Categories and accounts couldn’t be loaded."
            onRetry={() => {
              categoriesQuery.refetch();
              accountsQuery.refetch();
            }}
          />
        )}
      </View>

      {/* --- Live preview ---------------------------------------------- */}
      {targetsQuery.error !== null ? (
        <InlineError message="The match preview couldn’t be loaded." onRetry={targetsQuery.refetch} />
      ) : (
        targetsQuery.data !== undefined && (
          <View className="gap-2 rounded-3xl bg-surface px-5 py-4">
            <Typography accessibilityRole="header" className="type-heading">
              Match preview
            </Typography>
            <View className="flex-row items-center gap-2">
              <Icon icon={Sparkles} color={matchCount > 0 ? 'link' : 'muted'} size={18} />
              <Typography type="body" weight="semibold" className="flex-1">
                {targets.length === 0
                  ? 'No expenses to check against yet'
                  : matchCount === 0
                    ? 'Nothing matches yet'
                    : `Matches ${matchCount} of ${targets.length}`}
              </Typography>
            </View>

            {matches.slice(0, PREVIEW_LIMIT).map((match) => (
              <Typography key={match.id} className="type-caption text-muted" numberOfLines={1}>
                {`· ${match.item}`}
              </Typography>
            ))}

            {matchCount > PREVIEW_LIMIT && (
              <Typography className="type-caption text-muted">
                {`and ${matchCount - PREVIEW_LIMIT} more`}
              </Typography>
            )}

            <Typography className="type-caption text-muted">
              Counted against the expenses already recorded. Saving a rule changes what happens
              next, never what is already filed.
            </Typography>
          </View>
        )
      )}

      {/* --- Name, priority and, with one condition, the match mode ----- */}
      <View className="rounded-3xl bg-surface px-5 py-0.5">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isMoreOpen }}
          onPress={() => setIsMoreOpen((open) => !open)}
          className="min-h-16 flex-row items-center gap-3 py-2 active:opacity-60">
          <View className="flex-1">
            <Typography type="body">More options</Typography>
            <Typography className="type-caption text-muted">
              {`Name, priority ${draft.priority.trim() || EMPTY_DRAFT.priority}`}
            </Typography>
          </View>
          <Icon icon={isMoreOpen ? ChevronUp : ChevronDown} color="muted" size={18} />
        </Pressable>

        {isMoreOpen && (
          <View className="gap-4 border-t border-border py-4">
            <TextField
              label="Name"
              style={{ backgroundColor: fieldColor }}
              placeholder={suggestedName}
              value={draft.name}
              onChangeText={(value) => set('name', value)}
            />
            <TextField
              label="Priority"
              style={{ backgroundColor: fieldColor }}
              placeholder={EMPTY_DRAFT.priority}
              value={draft.priority}
              onChangeText={(value) => set('priority', value.replace(/\D/g, '').slice(0, 3))}
              keyboardType="number-pad"
              maxLength={3}
              helper="Higher runs first. When two rules both match, the higher number wins and the other never sees the expense."
            />
            {draft.conditions.length < 2 && matchModes}
          </View>
        )}
      </View>

      <RuleChoiceSheet
        isOpen={picker === 'field'}
        onOpenChange={closePicker}
        title="Where to look"
        options={FIELD_OPTIONS}
        selectedId={edited?.field ?? null}
        onSelect={(id) => setCondition(conditionIndex, { field: id as RuleCondition['field'] })}
      />
      <RuleChoiceSheet
        isOpen={picker === 'operator'}
        onOpenChange={closePicker}
        title="How to compare"
        options={OPERATOR_OPTIONS}
        selectedId={edited?.operator ?? null}
        onSelect={(id) =>
          setCondition(conditionIndex, { operator: id as RuleCondition['operator'] })
        }
      />
      <CategorySheet
        isOpen={picker === 'category'}
        onOpenChange={closePicker}
        categories={[
          { id: NO_CHOICE, name: 'Don’t set one', icon: null },
          ...allCategories.filter((row) => !row.isArchived),
        ]}
        selectedId={draft.categoryId ?? NO_CHOICE}
        onSelect={(id) => set('categoryId', id === NO_CHOICE ? null : id)}
        onCreate={async (name) => {
          if (name === '') {
            setIsNewCategoryOpen(true);
            return;
          }
          /* The typed name is already the choice; only the icon is left to suggest. */
          const outcome = await createCategory.run(name, suggestIcon(name) ?? FALLBACK_ICON_NAME);
          if (outcome.ok) set('categoryId', outcome.value.id);
        }}
      />
      {/* Out of flow, so its root takes no share of the form's gap. */}
      <View className="absolute">
        <NewCategorySheet
          isOpen={isNewCategoryOpen}
          onOpenChange={setIsNewCategoryOpen}
          onCreated={(id) => set('categoryId', id)}
        />
      </View>
      <AccountSheet
        isOpen={picker === 'account'}
        onOpenChange={closePicker}
        accounts={[
          { id: NO_CHOICE, name: 'Any account', detail: 'The rule leaves the account alone' },
          ...allAccounts
            .filter((row) => !row.isArchived)
            .map((row) => ({ id: row.id, name: row.name, detail: accountDetail(row) })),
        ]}
        selectedId={draft.accountId ?? NO_CHOICE}
        onSelect={(id) => set('accountId', id === NO_CHOICE ? null : id)}
      />
      <RuleChoiceSheet
        isOpen={picker === 'budget'}
        onOpenChange={closePicker}
        title="Budget"
        options={BUDGET_OPTIONS}
        selectedId={budgetChoice}
        onSelect={(choice) =>
          set('countsToBudget', choice === 'leave' ? null : choice === 'counts')
        }
      />
    </FormScreen>
  );
}
