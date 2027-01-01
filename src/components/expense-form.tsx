import { useNavigation } from 'expo-router';
import { Typography } from 'heroui-native';
import { Sparkles, X } from '@/components/icons';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Keyboard, TextInput, View } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';

import { AccountSheet } from './account-sheet';
import { AmountInput } from './amount-input';
import { Button } from './button';
import { CategorySheet } from './category-sheet';
import { Chip, ChipWrap } from './chip';
import { DateSheet } from './date-sheet';
import { FormScreen } from './form-screen';
import { Icon } from './icon';
import { NewCategorySheet } from './new-category-sheet';
import { Segmented } from './segmented';
import { PickerRow } from './settings-row';
import { FIELD } from './shapes';
import { TextField } from './text-field';
import { ToggleRow } from './toggle';

import type { AccountRow, CategoryRow } from '@/db/schema';
import { EMPTY_ENTRY } from '@/domain/amount-entry';
import { entryToMinor, formatMinor, minorToEntry, type Minor } from '@/domain/money';
import { formatDayShort, startOfLocalDay } from '@/domain/period';
import { matchRule, type Rule } from '@/domain/rules';
import { accountDetail } from '@/features/accounts/presentation';
import { sentenceAmount } from '@/features/capture/presentation';

/**
 * What the form hands back. `occurredAt` is a real instant now — the design pass
 * carried a three-value `'today' | 'yesterday' | 'earlier'` enum, which lost the
 * actual date on the way in and could not reconstruct it on the way out.
 */
export type ExpenseDraft = {
  amountMinor: Minor;
  item: string;
  note: string;
  categoryId: string | null;
  accountId: string | null;
  countsToBudget: boolean;
  occurredAt: number;
};

export type ExpenseFormSeed = {
  entry: string;
  item: string;
  note: string;
  categoryId: string | null;
  accountId: string | null;
  countsToBudget: boolean;
  occurredAt: number;
};

export type ExpenseFormProps = {
  title: string;
  initial?: Partial<ExpenseFormSeed>;
  categories: readonly CategoryRow[];
  accounts: readonly AccountRow[];
  /** Descriptions used recently, offered under the item field (§7.2). */
  recentItems?: readonly string[];
  /** Enabled rules, evaluated as the item is typed (§4.6). */
  rules?: readonly Rule[];
  /** Told which rule actually filled a saved expense, so its use count moves. */
  onRuleApplied?: (ruleId: string) => void;
  /**
   * Treat every field as already answered, so a matching rule can't rewrite
   * values the expense was saved with. Editing sets this; adding does not.
   */
  isPrefilled?: boolean;
  submitLabel: string;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  /** @param appliedRuleId the rule that decided a field, or null. */
  onSubmit: (draft: ExpenseDraft, appliedRuleId: string | null) => void;
  /**
   * Add-only. Providing it shows the second action. Must resolve true when the
   * expense was actually saved — the form only clears itself on a true result,
   * because clearing after a failed write throws away what the user typed.
   */
  onSubmitAndContinue?: (draft: ExpenseDraft) => Promise<boolean>;
  onClose: () => void;
  /**
   * Figures to offer under the amount, one tap each — a detected alert that
   * carried more than one (D17). Omitted, the form is exactly as it was.
   */
  amountOptions?: readonly Minor[];
  /** Above the amount: why the form was prefilled, and from what. */
  notice?: ReactNode;
  /**
   * Below the fields, for a caller's own controls. A function is handed the
   * category the form would save right now, for a control that names it.
   */
  extra?: ReactNode | ((values: { categoryId: string | null }) => ReactNode);
  /** A back chevron instead of the X, for a screen opened from a list. */
  isBack?: boolean;
};

type DayChoice = 'today' | 'yesterday' | 'other';

/** The one native-stack event this form listens for, typed where it is used. */
type TransitionEvents = {
  addListener: (
    type: 'transitionEnd',
    listener: (event: { data: { closing: boolean } }) => void,
  ) => () => void;
};

/** How many categories sit on the form itself; the rest are behind "All N". */
const TOP_CATEGORIES = 5;

const MS_PER_DAY = 86_400_000;

/** The row that leaves "paid from" unanswered; no account has an empty id. */
const NOT_SET = { id: '', name: 'Not set' };

/** Which chip a stored instant corresponds to, so editing opens on the right one. */
function dayChoiceOf(occurredAt: number, now: number): DayChoice {
  const day = startOfLocalDay(occurredAt);
  if (day === startOfLocalDay(now)) return 'today';
  if (day === startOfLocalDay(now - MS_PER_DAY)) return 'yesterday';
  return 'other';
}

/** Marks a field whose value a rule decided, so nothing is filled in silently. */
function RuleBadge() {
  return (
    <View className="flex-row items-center gap-1 self-end rounded-full bg-surface-secondary px-2.5 py-0.5">
      <Icon icon={Sparkles} color="link" size={12} />
      <Typography className="type-caption text-soft-foreground">
        From rule
      </Typography>
    </View>
  );
}

/**
 * The expense form, shared by adding and editing — §7.2 describes one flow, so
 * there is one implementation of it. The two routes differ only in what they
 * seed it with and what the buttons say.
 */
export function ExpenseForm({
  title,
  initial,
  categories,
  accounts,
  recentItems = [],
  rules = [],
  onRuleApplied,
  isPrefilled = false,
  submitLabel,
  isSubmitting = false,
  errorMessage = null,
  onSubmit,
  onSubmitAndContinue,
  onClose,
  amountOptions = [],
  notice,
  extra,
  isBack = false,
}: ExpenseFormProps) {
  /* Frozen when the form opens rather than read each render: the date chips
     compare against it, and a form left open across midnight would otherwise
     silently re-label what the user had already chosen. */
  const [now] = useState(() => Date.now());
  const seed: ExpenseFormSeed = {
    entry: EMPTY_ENTRY,
    item: '',
    note: '',
    categoryId: null,
    accountId: null,
    countsToBudget: true,
    occurredAt: now,
    ...initial,
  };

  const [entry, setEntry] = useState(seed.entry);
  const [item, setItem] = useState(seed.item);
  const [note, setNote] = useState(seed.note);
  const [occurredAt, setOccurredAt] = useState(seed.occurredAt);
  const [openSheet, setOpenSheet] = useState<'category' | 'account' | 'date' | null>(null);

  /* Chosen values, and whether the user has taken a field off the rule. */
  const [categoryId, setCategoryId] = useState<string | null>(seed.categoryId);
  const [accountId, setAccountId] = useState<string | null>(seed.accountId);
  const [countsToBudget, setCountsToBudget] = useState(seed.countsToBudget);
  const [overridden, setOverridden] = useState({
    category: isPrefilled,
    account: isPrefilled,
    counts: isPrefilled,
  });
  /* What "Save, add another" last saved, named until the next one is begun. */
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [isNewCategoryOpen, setIsNewCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  /* A category made from the sheet is a choice the user made, exactly as a
     tapped chip is — so it takes the field off any rule the same way. */
  const pickCategory = (id: string) => {
    setCategoryId(id);
    setOverridden((current) => ({ ...current, category: true }));
  };

  /* Amount first, as §7.2 has it — but an expense that already has an amount
     opens on the fields. `autoFocus` alone is not enough on Android: it fires
     while the modal is still animating in and the keyboard request can be
     dropped, so the field is focused again once the transition settles. A
     second focus is harmless when the first one worked. */
  const amountRef = useRef<TextInput>(null);
  const opensOnAmount = seed.entry.length === 0;
  const navigation = useNavigation<TransitionEvents>();

  useEffect(() => {
    if (!opensOnAmount) return;
    return navigation.addListener('transitionEnd', (event) => {
      if (!event.data.closing) amountRef.current?.focus();
    });
  }, [navigation, opensOnAmount]);

  /* Both are needed: the pad can be put away with the field still focused
     (Android's back), and the keyboard can be up for another field. */
  const [isAmountFocused, setIsAmountFocused] = useState(false);
  const isKeyboardUp = useKeyboardState((state) => state.isVisible);
  const isPadBar = isAmountFocused && isKeyboardUp;

  /* Rules run as the item is typed — §4.6, highest priority first. */
  const fill = useMemo(() => matchRule(rules, { item, note }), [rules, item, note]);

  const ruleAccount = useMemo(
    () => accounts.find((account) => account.id === fill?.accountId),
    [fill?.accountId, accounts],
  );

  /* A rule only speaks for a field the user hasn't answered themselves. */
  const ruleCategoryId = overridden.category ? null : (fill?.categoryId ?? null);
  const appliedAccount = overridden.account ? undefined : ruleAccount;
  const ruleCounts = overridden.counts ? undefined : fill?.countsToBudget;

  const activeCategoryId = ruleCategoryId ?? categoryId;
  const activeAccountId = appliedAccount?.id ?? accountId;
  const activeCounts = ruleCounts ?? countsToBudget;

  const amountMinor = entryToMinor(entry);
  const canSave = amountMinor > 0 && item.trim().length > 0 && !isSubmitting;

  /**
   * Why Save is dimmed.
   *
   * The item is required — the spec makes it so, and it is also what rules
   * match against — but the form is amount-first, so the natural thing to do is
   * type a figure and reach for Save. Both buttons are then dead with nothing
   * on screen accounting for it, and a disabled button that gives no reason
   * reads as a broken one.
   *
   * Held back until the user has actually entered something, so a form that has
   * only just opened does not greet them with a complaint.
   */
  const blocker =
    canSave || isSubmitting
      ? null
      : amountMinor > 0
        ? 'Add what you bought to save.'
        : item.trim().length > 0
          ? 'Enter an amount to save.'
          : null;

  /**
   * Which rule, if any, actually decided something on the expense being saved.
   * A rule that matched while typing but had every field overridden did not
   * apply, and counting it would make the "used N times" stat meaningless.
   */
  const appliedRuleId = (): string | null => {
    if (fill === null) return null;
    const decided =
      ruleCategoryId !== null || appliedAccount !== undefined || ruleCounts !== undefined;
    return decided ? fill.rule.id : null;
  };

  const draft = (): ExpenseDraft => ({
    amountMinor,
    item,
    note,
    categoryId: activeCategoryId,
    accountId: activeAccountId,
    countsToBudget: activeCounts,
    occurredAt,
  });

  /** Keeps the time of day when only the date changes, so ordering stays sane. */
  const moveToDay = (target: number) => {
    const clock = occurredAt - startOfLocalDay(occurredAt);
    setOccurredAt(startOfLocalDay(target) + clock);
  };

  /** Save & add another keeps the date and the account, per §7.2. */
  const handleSubmitAndContinue = async () => {
    const ruleId = appliedRuleId();

    /*
     * Everything below wipes the form, so it waits for the write. The earlier
     * version cleared synchronously while the insert was still in flight, which
     * meant a failed save silently discarded the expense the user had just
     * typed — and counted the rule that filled it in.
     */
    const saved = await onSubmitAndContinue?.(draft());
    if (saved !== true) return;

    if (ruleId !== null) onRuleApplied?.(ruleId);

    /* A "Not set" the user chose is kept too, or a rule would fill it again. */
    setOverridden({
      category: false,
      account: overridden.account || activeAccountId !== null,
      counts: false,
    });
    if (activeAccountId) setAccountId(activeAccountId);

    setLastSaved(`Saved “${item.trim()}”, ${sentenceAmount(amountMinor)}`);
    setEntry(EMPTY_ENTRY);
    setItem('');
    setNote('');
    setCategoryId(null);
    setCountsToBudget(true);
    amountRef.current?.focus();
  };

  const suggestions = useMemo(() => {
    const typed = item.trim().toLowerCase();
    if (typed.length === 0) return recentItems.slice(0, 4);
    return recentItems
      .filter((recent) => recent.toLowerCase().includes(typed) && recent.toLowerCase() !== typed)
      .slice(0, 4);
  }, [item, recentItems]);

  /* Derived, so a date sheet closed without a choice leaves nothing to undo. */
  const dayChoice = dayChoiceOf(occurredAt, now);
  const dayOptions = [
    { id: 'today' as const, label: 'Today' },
    { id: 'yesterday' as const, label: 'Yesterday' },
    {
      id: 'other' as const,
      label: dayChoice === 'other' ? formatDayShort(occurredAt, now) : 'Pick a date',
    },
  ];

  /* The most used few, with the chosen one always among them: a rule, the sheet
     or a new category can pick one from further down, and a choice that isn't
     on screen reads as nothing having happened. */
  const top = categories.slice(0, TOP_CATEGORIES);
  const activeCategory = categories.find((category) => category.id === activeCategoryId);
  const shownCategories =
    activeCategory === undefined || top.includes(activeCategory)
      ? top
      : [...top.slice(0, TOP_CATEGORIES - 1), activeCategory];

  const activeAccount = accounts.find((account) => account.id === activeAccountId);
  const accountItems = accounts.map((account) => ({
    id: account.id,
    name: account.name,
    detail: accountDetail(account),
  }));

  const submit = () => {
    /* onSubmit reports its own success; the rule counter is moved by the route
       once the write lands, for the same reason. */
    onSubmit(draft(), appliedRuleId());
  };

  const saveLabel = isSubmitting ? 'Saving…' : submitLabel;

  return (
    <>
      <FormScreen
        title={title}
        closeIcon={isBack ? undefined : X}
        closeLabel={isBack ? 'Back' : 'Close'}
        onClose={onClose}
        contentContainerClassName="gap-3.5 px-5 pt-2 pb-4"
        footer={
          <>
            {errorMessage !== null && (
              <Typography accessibilityRole="alert" className="type-caption text-danger">
                {errorMessage}
              </Typography>
            )}

            {errorMessage === null &&
              lastSaved !== null &&
              entry === EMPTY_ENTRY &&
              item.length === 0 && (
                <Typography accessibilityRole="alert" className="type-caption text-success">
                  {lastSaved}
                </Typography>
              )}

            {errorMessage === null && blocker !== null && (
              <Typography className="type-caption text-muted">{blocker}</Typography>
            )}

            {/* One bar, not two: while the number pad is up it offers the way
                out of the pad in place of Save & add another. */}
            <View className="flex-row gap-2.5">
              {isPadBar ? (
                <Button
                  tone="secondary"
                  label="More details"
                  size="lg"
                  className="flex-1"
                  onPress={() => Keyboard.dismiss()}
                />
              ) : (
                onSubmitAndContinue && (
                  <Button
                    tone="secondary"
                    label="Save, add another"
                    size="lg"
                    className="flex-1"
                    isDisabled={!canSave}
                    onPress={() => void handleSubmitAndContinue()}
                  />
                )
              )}
              <Button label={saveLabel} className="flex-1" isDisabled={!canSave} onPress={submit} />
            </View>
          </>
        }>
        {notice}

        <View className="gap-2">
          <AmountInput
            ref={amountRef}
            value={entry}
            onChangeValue={setEntry}
            accessibilityLabel="Amount"
            autoFocus={opensOnAmount}
            onFocus={() => setIsAmountFocused(true)}
            onBlur={() => setIsAmountFocused(false)}
          />
          {amountOptions.length > 1 && (
            <View className="flex-row flex-wrap justify-center gap-2">
              {amountOptions.map((option) => (
                <Chip
                  key={option}
                  label={formatMinor(option)}
                  compact
                  selected={amountMinor === option}
                  accessibilityLabel={`Use ${formatMinor(option)}`}
                  onPress={() => setEntry(minorToEntry(option))}
                />
              ))}
            </View>
          )}
        </View>

        <View className="gap-2">
          <TextField
            placeholder="What did you buy?"
            value={item}
            onChangeText={setItem}
            autoCapitalize="sentences"
          />
          {suggestions.length > 0 && (
            <View className="flex-row flex-wrap gap-2">
              {suggestions.map((suggestion) => (
                <Chip
                  key={suggestion}
                  label={suggestion}
                  tone="surface"
                  size="sm"
                  accessibilityLabel={`Use ${suggestion}`}
                  onPress={() => setItem(suggestion)}
                />
              ))}
            </View>
          )}
          {fill && (
            <View className="flex-row items-center gap-2 rounded-[18px] bg-surface px-3.5 py-2.5">
              <Icon icon={Sparkles} color="link" size={16} />
              <Typography className="type-caption flex-1 text-muted">
                {isPrefilled
                  ? `“${fill.rule.name}” matches this item. Nothing was changed for you.`
                  : `Filled in by “${fill.rule.name}” — change anything below to override it.`}
              </Typography>
            </View>
          )}
        </View>

        <View className="gap-1.5">
          {ruleCategoryId !== null && <RuleBadge />}
          <ChipWrap
            columns={3}
            accessibilityLabel="Category"
            options={shownCategories.map((category) => ({ id: category.id, label: category.name }))}
            selectedId={activeCategoryId}
            onSelect={pickCategory}
            more={{
              label: categories.length === 0 ? 'New' : `All ${categories.length}`,
              onPress: () => setOpenSheet('category'),
            }}
          />
        </View>

        {accounts.length > 0 ? (
          <PickerRow
            label={appliedAccount ? 'Paid from · From rule' : 'Paid from'}
            /* An id with no match is an archived account the expense still names. */
            value={activeAccount?.name ?? (activeAccountId ? 'Archived account' : 'Not set')}
            onPress={() => setOpenSheet('account')}
          />
        ) : (
          <Typography className="type-caption px-1 text-muted">
            No accounts yet — add one in Settings to track which card paid.
          </Typography>
        )}

        <Segmented
          accessibilityLabel="Date"
          options={dayOptions}
          selectedId={dayChoice}
          onSelect={(choice) => {
            if (choice === 'other') setOpenSheet('date');
            else moveToDay(choice === 'today' ? now : now - MS_PER_DAY);
          }}
        />

        <ToggleRow
          card
          label="Counts to budget"
          description={
            ruleCounts !== undefined
              ? 'Set by a rule'
              : activeCounts
                ? undefined
                : 'Tracked, but outside the budget'
          }
          value={activeCounts}
          onValueChange={(next) => {
            setCountsToBudget(next);
            setOverridden((current) => ({ ...current, counts: true }));
          }}
        />

        {/* Not a TextField: that is either one line or 120 high, and a note is
            one line until it is more. */}
        <TextInput
          className={`min-h-[52px] px-[18px] py-3 ${FIELD}`}
          multiline
          placeholder="Add a note"
          placeholderTextColorClassName="accent-muted"
          selectionColorClassName="accent-accent"
          cursorColorClassName="accent-accent"
          accessibilityLabel="Note"
          value={note}
          onChangeText={setNote}
        />

        {typeof extra === 'function' ? extra({ categoryId: activeCategoryId }) : extra}
      </FormScreen>

      <CategorySheet
        isOpen={openSheet === 'category'}
        onOpenChange={(open) => setOpenSheet(open ? 'category' : null)}
        categories={categories}
        selectedId={activeCategoryId}
        onSelect={pickCategory}
        onCreate={(name) => {
          setNewCategoryName(name);
          setIsNewCategoryOpen(true);
        }}
      />
      <NewCategorySheet
        isOpen={isNewCategoryOpen}
        onOpenChange={setIsNewCategoryOpen}
        initialName={newCategoryName}
        onCreated={pickCategory}
      />
      <AccountSheet
        isOpen={openSheet === 'account'}
        onOpenChange={(open) => setOpenSheet(open ? 'account' : null)}
        accounts={[NOT_SET, ...accountItems]}
        selectedId={activeAccountId ?? NOT_SET.id}
        onSelect={(id) => {
          setAccountId(id === NOT_SET.id ? null : id);
          setOverridden((current) => ({ ...current, account: true }));
        }}
      />
      <DateSheet
        isOpen={openSheet === 'date'}
        onOpenChange={(open) => setOpenSheet(open ? 'date' : null)}
        value={occurredAt}
        maxDate={now}
        onSelect={moveToDay}
      />
    </>
  );
}
