import { router, useLocalSearchParams } from 'expo-router';
import { Typography } from 'heroui-native';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { withUniwind } from 'uniwind';

import { AccountSheet } from '@/components/account-sheet';
import { AddSettlementSheet, type SettlementDraft } from '@/components/add-settlement-sheet';
import { Amount } from '@/components/amount';
import { Button } from '@/components/button';
import { CategorySheet } from '@/components/category-sheet';
import { ConvertToCardPaymentSheet } from '@/components/convert-to-card-payment-sheet';
import { NoteRow, useNoteEditor } from '@/components/expense-detail-note';
import { SettlementsCard } from '@/components/expense-detail-settlements';
import { GroupCard } from '@/components/group-card';
import { NewCategorySheet } from '@/components/new-category-sheet';
import { NotFound } from '@/components/not-found';
import { SafeAreaView } from '@/components/safe-area-view';
import { ScreenHeader } from '@/components/screen-header';
import { SettingsRow } from '@/components/settings-row';
import { SourceMessage } from '@/components/source-message';
import { ToggleRow } from '@/components/toggle';
import { convertExpenseToCardPayment } from '@/db/repositories/card-payments';
import { softDeleteExpense } from '@/db/repositories/expenses';
import { addSettlement, softDeleteSettlement } from '@/db/repositories/settlements';
import { useAction, useSubmitOnce } from '@/db/use-action';
import { speakMinor } from '@/domain/money';
import { formatClock, formatDayLabel } from '@/domain/period';
import { summariseSettlements } from '@/domain/settlement';
import { accountDetail } from '@/features/accounts/presentation';
import { offerExpenseUndo } from '@/features/expenses/delete-undo';
import { useAccounts, useCategoriesByUse } from '@/features/catalog/hooks';
import { sentenceAmount } from '@/features/capture/presentation';
import { useExpenseDetail, useUpdateExpenseFields } from '@/features/expenses/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';

const Scroll = withUniwind(KeyboardAwareScrollView);

/** The row that leaves "paid from" unanswered; no account has an empty id. */
const NOT_SET = { id: '', name: 'Not set' };

export default function ExpenseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  /*
   * Every hook is above every return, without exception. The design pass had a
   * useState below an early return, which was safe only while the lookup was a
   * synchronous fixture read that could never change its answer. A query flips
   * from undefined to a row between renders, and a hook underneath it would
   * change the hook count — "Rendered more hooks than during the previous
   * render". The not-found case is a data state at the bottom now.
   */
  const detail = useExpenseDetail(id);
  const accounts = useAccounts();
  const categories = useCategoriesByUse();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isNewCategoryOpen, setIsNewCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  /* Deleted, and on the way out: not the moment to say it can't be found. */
  const [isLeaving, setIsLeaving] = useState(false);
  const convert = useAction(convertExpenseToCardPayment);
  const settle = useAction(addSettlement);
  const remove = useAction(softDeleteExpense);
  const removeSettlement = useAction(softDeleteSettlement);
  /* Shown values come from the row, so a refused write simply leaves them. */
  const fields = useUpdateExpenseFields();
  const noteEditor = useNoteEditor();
  /* One push per press: Edit stays tappable for the whole transition. */
  const navigate = useNavigateOnce();
  /*
   * Unlike every other guarded save, this one does not leave the screen — it
   * only closes the sheet. So the latch has to be re-armed when the sheet is
   * opened again, or a second, genuinely different settlement could never be
   * entered. Two taps on Add would otherwise both land: each partial amount is
   * individually under the outstanding total, so nothing downstream rejects the
   * duplicate.
   */
  const addOnce = useSubmitOnce(async (expenseId: string, draft: SettlementDraft) => {
    const outcome = await settle.run({
      expenseId,
      amountMinor: draft.amountMinor,
      settledAt: draft.settledAt,
      accountId: draft.accountId,
      note: draft.note,
    });
    if (!outcome.ok) return false;
    setIsSheetOpen(false);
    return true;
  });

  /* No dialog: a toast over the screen underneath takes it back. Once only, or a
     second tap would step back twice. */
  const deleteOnce = useSubmitOnce(async (expenseId: string, item: string) => {
    noteEditor.commit();
    setIsLeaving(true);
    const outcome = await remove.run(expenseId);
    if (!outcome.ok) {
      setIsLeaving(false);
      return false;
    }
    offerExpenseUndo({ id: expenseId, item });
    router.back();
    return true;
  });

  /* Both the button and the sheet's own dismissal go through here, so the
     re-arm above can never be skipped by opening it the other way. */
  const setSheetOpen = (next: boolean) => {
    if (next) {
      addOnce.reset();
      settle.reset();
    }
    setIsSheetOpen(next);
  };

  const failure = detail.error ?? accounts.error ?? categories.error;
  if (failure !== null && failure !== undefined) {
    return <NotFound title="Can't open this expense" description={failure.message} />;
  }

  const view = detail.data;
  if (view === null && !isLeaving) {
    return (
      <NotFound
        title="Expense not found"
        description="It may have been deleted from another screen."
      />
    );
  }

  const header = (actions?: React.ReactNode) => (
    <View className="px-5">
      <ScreenHeader
        variant="pushed"
        onBack={() => router.back()}
        backLabel="Go back"
        trailing={actions}
      />
    </View>
  );

  if (view === undefined || view === null) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
        {header()}
      </SafeAreaView>
    );
  }

  const { expense, settlements } = view;
  const { settledMinor, effectiveMinor, isSettled, isPartlySettled } = summariseSettlements(
    expense.amountMinor,
    expense.settledMinor,
  );
  const hasReturns = isSettled || isPartlySettled;

  const liveAccounts = (accounts.data ?? []).filter((account) => !account.isArchived);
  const cards = liveAccounts.filter((account) => account.type === 'credit_card');
  const when = `${formatDayLabel(expense.occurredAt)}, ${formatClock(expense.occurredAt)}`;

  const openEdit = () => {
    /* First, so the form is seeded with the note just typed. */
    noteEditor.commit();
    navigate(`/expense/${expense.id}/edit`);
  };

  /* The expense is gone once this lands, so its screen is replaced by the card's
     — where the payment now lives, and where the undo is offered. */
  const convertTo = async (cardId: string) => {
    const outcome = await convert.run(expense.id, cardId);
    if (!outcome.ok) return;
    setIsConvertOpen(false);
    router.replace({ pathname: '/card/[id]', params: { id: cardId, converted: outcome.value } });
  };

  const confirmRemoveSettlement = (settlementId: string) => {
    Alert.alert('Remove this settlement?', 'The expense goes back to its full amount.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void removeSettlement.run(settlementId);
        },
      },
    ]);
  };

  const errors = [
    remove.errorMessage,
    fields.errorMessage,
    noteEditor.errorMessage,
    removeSettlement.errorMessage,
  ].filter((message): message is string => message !== null);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      {header(
        <View className="flex-row items-center gap-4">
          <Button
            label="Edit"
            tone="text"
            size="sm"
            accessibilityLabel="Edit amount, description and date"
            onPress={openEdit}
          />
          <Button
            label="Delete"
            tone="danger"
            size="sm"
            accessibilityLabel="Delete expense"
            onPress={() => void deleteOnce.submit(expense.id, expense.item)}
          />
        </View>,
      )}

      <Scroll
        className="flex-1"
        contentContainerClassName="gap-4 px-5 pt-4 pb-6"
        mode="layout"
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {/* A label replaces the children for a screen reader, so it says them. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[
            hasReturns
              ? `Counts as ${speakMinor(effectiveMinor)}, originally ${speakMinor(expense.amountMinor)}`
              : speakMinor(effectiveMinor),
            expense.item,
            when,
            'Edit',
          ].join(', ')}
          onPress={openEdit}
          className="gap-1 px-1 pb-2 active:opacity-60">
          {hasReturns && <Typography className="type-caption text-muted">Counts as</Typography>}
          <Amount
            value={effectiveMinor}
            className="type-figure text-foreground"
            fractionClassName="type-title-sheet"
            showFraction="auto"
            fit
            maxFontSizeMultiplier={1.2}
          />

          {/* The original stays visible — a settlement offsets an expense, it
              never rewrites what was actually spent (D1). */}
          {hasReturns && (
            <View className="flex-row flex-wrap items-center gap-2">
              <Amount
                value={expense.amountMinor}
                showFraction="auto"
                className="type-amount text-muted line-through"
                fractionClassName="type-amount"
              />
              <Typography className="type-caption text-muted">originally</Typography>
            </View>
          )}

          <Typography accessibilityRole="header" className="type-headline text-foreground">
            {expense.item}
          </Typography>
          <Typography type="body" color="muted">
            {when}
          </Typography>
        </Pressable>

        <GroupCard>
          <SettingsRow
            label="Category"
            value={expense.category?.name ?? 'Uncategorised'}
            accessibilityLabel={`Category: ${expense.category?.name ?? 'Uncategorised'}`}
            onPress={() => {
              fields.reset();
              setIsCategoryOpen(true);
            }}
          />
          <SettingsRow
            label="Paid from"
            value={expense.account?.name ?? NOT_SET.name}
            accessibilityLabel={`Paid from: ${expense.account?.name ?? NOT_SET.name}`}
            onPress={() => {
              fields.reset();
              setIsAccountOpen(true);
            }}
          />
          <ToggleRow
            label="Counts to budget"
            value={expense.countsToBudget}
            onValueChange={(countsToBudget) => void fields.run(expense.id, { countsToBudget })}
          />
          <NoteRow
            note={expense.note}
            editor={noteEditor}
            onStart={() => noteEditor.start(expense.id, expense.note)}
          />
        </GroupCard>

        {errors.map((message, index) => (
          <Typography
            key={index}
            accessibilityRole="alert"
            className="type-caption px-1 text-danger">
            {message}
          </Typography>
        ))}

        {/* D17: the alert this expense was confirmed from, verbatim. Kept out of
            the note, so search and rules never match bank boilerplate. */}
        {expense.sourceText !== null && (
          <SourceMessage
            title="Bank message"
            text={expense.sourceText}
            /* Its first line says where and when the message came from. */
            from={
              expense.sourceText.includes('\n') ? expense.sourceText.split('\n', 1)[0] : null
            }
          />
        )}

        {settlements.length > 0 && (
          <View className="gap-2">
            <SettlementsCard
              settlements={settlements}
              settledMinor={settledMinor}
              onRemove={confirmRemoveSettlement}
            />
            <Typography className="type-caption px-1 text-muted">
              {`${sentenceAmount(settledMinor)} of ${sentenceAmount(expense.amountMinor)} returned — counts as ${sentenceAmount(effectiveMinor)}.`}
            </Typography>
          </View>
        )}

        {isSettled ? (
          <Typography type="body" color="muted" className="text-center">
            Everything has been returned on this expense.
          </Typography>
        ) : (
          <Button
            label="Someone paid me back"
            tone="secondary"
            accessibilityLabel="Someone paid me back, add settlement"
            onPress={() => setSheetOpen(true)}
          />
        )}

        {/* D20: before card payments existed, a bill payment could only be
            logged as an expense. Offered only where there is a card to move it
            to, and not once money has come back — a payment has none. */}
        {cards.length > 0 && (
          <View className="gap-1">
            <Button
              label="This was a card bill payment"
              tone="text"
              isDisabled={hasReturns}
              onPress={() => {
                noteEditor.commit();
                convert.reset();
                setIsConvertOpen(true);
              }}
            />
            {hasReturns && (
              <Typography className="type-caption text-center text-muted">
                Remove the settlements first — a card payment has no money back.
              </Typography>
            )}
          </View>
        )}
      </Scroll>

      <CategorySheet
        isOpen={isCategoryOpen}
        onOpenChange={setIsCategoryOpen}
        categories={categories.data ?? []}
        selectedId={expense.category?.id ?? null}
        onSelect={(categoryId) => {
          if (categoryId !== expense.category?.id) void fields.run(expense.id, { categoryId });
        }}
        onCreate={(name) => {
          setNewCategoryName(name);
          setIsNewCategoryOpen(true);
        }}
      />
      <NewCategorySheet
        isOpen={isNewCategoryOpen}
        onOpenChange={setIsNewCategoryOpen}
        initialName={newCategoryName}
        onCreated={(categoryId) => {
          if (categoryId !== expense.category?.id) void fields.run(expense.id, { categoryId });
        }}
      />

      <AccountSheet
        isOpen={isAccountOpen}
        onOpenChange={setIsAccountOpen}
        accounts={[
          /* Nothing to unset, and nothing to pick, leaves the sheet's own
             "No accounts yet." */
          ...(liveAccounts.length > 0 || expense.account !== null ? [NOT_SET] : []),
          ...liveAccounts.map((account) => ({
            id: account.id,
            name: account.name,
            detail: accountDetail(account),
          })),
        ]}
        selectedId={expense.account?.id ?? NOT_SET.id}
        onSelect={(id) => {
          const accountId = id === NOT_SET.id ? null : id;
          if (accountId !== (expense.account?.id ?? null)) void fields.run(expense.id, { accountId });
        }}
      />

      <ConvertToCardPaymentSheet
        isOpen={isConvertOpen}
        onOpenChange={setIsConvertOpen}
        expenseTitle={expense.item}
        cards={cards}
        suggestedCardId={
          cards.some((card) => card.id === expense.account?.id) ? (expense.account?.id ?? null) : null
        }
        isSubmitting={convert.isPending}
        errorMessage={convert.errorMessage}
        onConvert={(cardId) => void convertTo(cardId)}
      />

      <AddSettlementSheet
        isOpen={isSheetOpen}
        onOpenChange={setSheetOpen}
        expenseTitle={expense.item}
        spentAt={expense.occurredAt}
        outstanding={effectiveMinor}
        accounts={accounts.data ?? []}
        isSubmitting={settle.isPending}
        errorMessage={settle.errorMessage}
        onAdd={(draft) => void addOnce.submit(expense.id, draft)}
      />
    </SafeAreaView>
  );
}
