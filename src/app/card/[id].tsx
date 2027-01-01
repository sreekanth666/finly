import { router, useLocalSearchParams } from 'expo-router';
import { Typography } from 'heroui-native';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Button } from '@/components/button';
import { CardCycleList } from '@/components/card-cycle-list';
import { CardHero } from '@/components/card-hero';
import { CardOwedSheet } from '@/components/card-owed-sheet';
import { CardPaymentList } from '@/components/card-payment-list';
import { NotFound } from '@/components/not-found';
import { RecordCardPaymentSheet, type CardPaymentDraft } from '@/components/record-card-payment-sheet';
import { SafeAreaView } from '@/components/safe-area-view';
import { ScreenHeader } from '@/components/screen-header';
import { CARD } from '@/components/shapes';
import { UndoToast } from '@/components/undo-toast';
import {
  addCardPayment,
  restoreCardPayment,
  setCardOpeningOwed,
  softDeleteCardPayment,
  undoConversion,
} from '@/db/repositories/card-payments';
import { useAction, useSubmitOnce } from '@/db/use-action';
import type { Minor } from '@/domain/money';
import { useCard } from '@/features/accounts/hooks';
import { useAccounts } from '@/features/catalog/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';

type Undoable =
  | { kind: 'deleted'; paymentId: string }
  | { kind: 'converted'; paymentId: string };

const firstParam = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * One credit card: what it owes, the payments against it, and the way in to
 * recording another (D20).
 */
export default function CardScreen() {
  const params = useLocalSearchParams<{ id: string; converted?: string | string[] }>();
  const id = params.id;

  /*
   * Every hook above every return. `useCard` flips from undefined to a row
   * between renders, and a hook under the not-found return would change the
   * hook count — the crash four detail routes once shared.
   */
  const card = useCard(id);
  const accounts = useAccounts();
  const navigate = useNavigateOnce();

  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isOwedOpen, setIsOwedOpen] = useState(false);
  /* Arriving from "This was a card bill payment" on an expense: the conversion
     is offered back for as long as a delete would be. The screen mounts fresh
     for each arrival, so the param only has to seed the state once. */
  const [undoable, setUndoable] = useState<Undoable | null>(() => {
    const converted = firstParam(params.converted);
    return converted === undefined ? null : { kind: 'converted', paymentId: converted };
  });
  /* Stable, or every re-render would restart the toast's timer. */
  const expireUndo = useCallback(() => setUndoable(null), []);

  const record = useAction(addCardPayment);
  const anchor = useAction(setCardOpeningOwed);
  const remove = useAction(softDeleteCardPayment);
  const restore = useAction(restoreCardPayment);
  const unconvert = useAction(undoConversion);

  /* The sheet stays on screen after a save, so the latch re-arms each time it
     opens — as the settlement sheet's does. */
  const recordOnce = useSubmitOnce(async (cardId: string, draft: CardPaymentDraft) => {
    const outcome = await record.run({
      accountId: cardId,
      amountMinor: draft.amountMinor,
      paidAt: draft.paidAt,
      fromAccountId: draft.fromAccountId,
      note: draft.note,
    });
    if (!outcome.ok) return false;
    setIsPaymentOpen(false);
    return true;
  });

  const setPaymentOpen = (next: boolean) => {
    if (next) recordOnce.reset();
    setIsPaymentOpen(next);
  };

  const saveOwed = async (cardId: string, owedMinor: Minor) => {
    const outcome = await anchor.run(cardId, owedMinor, Date.now());
    if (outcome.ok) setIsOwedOpen(false);
  };

  const failure = card.error ?? accounts.error;
  if (failure !== null && failure !== undefined) {
    return <NotFound title="Can't open this card" description={failure.message} />;
  }

  const view = card.data;
  if (view === null) {
    return (
      <NotFound
        title="Card not found"
        description="It may have been removed, or changed to another kind of account."
      />
    );
  }
  if (view === undefined) return null;

  const { account, standing, payments, cycleExpenses } = view;
  const isTracked = standing.owedMinor !== null;
  const paymentError = remove.errorMessage ?? unconvert.errorMessage ?? restore.errorMessage;

  const openTransactions = () =>
    navigate({
      pathname: '/transactions',
      params: { account: account.id, at: String(Date.now()) },
    });
  const editCard = () => navigate(`/settings/accounts/${account.id}`);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      {/* The toast is placed against this box, so it clears the system bar. */}
      <View className="flex-1">
        <ScrollView
          contentContainerClassName="gap-4 px-5 pb-10"
          showsVerticalScrollIndicator={false}>
          <ScreenHeader
            title={account.name}
            onBack={() => router.back()}
            trailing={
              <Button
                label="Edit"
                tone="text"
                size="sm"
                accessibilityLabel="Edit card"
                onPress={editCard}
              />
            }
          />

          {account.isArchived && (
            <Typography className="type-body-sm text-muted">This card is archived.</Typography>
          )}

          <CardHero standing={standing} onEdit={editCard} />

          <Button label="Record a bill payment" onPress={() => setPaymentOpen(true)} />

          <CardCycleList
            expenses={cycleExpenses}
            heading={standing.statementDay === null ? 'This month' : 'This cycle'}
            onOpen={(expenseId) => navigate(`/expense/${expenseId}`)}
            onSeeAll={openTransactions}
          />

          {/* D20: until the card is anchored, nothing it could show would be what
              it owes — the app has its purchases but not the payments before them. */}
          <View className={`gap-3 px-5 py-[18px] ${CARD}`}>
            <View>
              <Typography accessibilityRole="header" className="type-heading">
                {isTracked ? 'Balance' : 'Track what you owe'}
              </Typography>
              <Typography type="body" color="muted">
                {isTracked
                  ? 'If the card’s app shows a different figure, enter it again.'
                  : 'Enter today’s balance once. Finly keeps it up to date.'}
              </Typography>
            </View>
            <Button
              label={isTracked ? 'Adjust balance' : 'Enter balance'}
              tone="secondary"
              onPress={() => setIsOwedOpen(true)}
            />
          </View>

          <CardPaymentList
            payments={payments}
            onDelete={async (paymentId) => {
              const outcome = await remove.run(paymentId);
              /* Offered only once the delete landed, as on Transactions. */
              if (outcome.ok) setUndoable({ kind: 'deleted', paymentId });
            }}
          />

          {paymentError !== null && (
            <Typography accessibilityRole="alert" className="type-caption px-5 text-danger">
              {paymentError}
            </Typography>
          )}
        </ScrollView>

        {undoable !== null && (
          <View className="absolute inset-x-0 bottom-0">
            <UndoToast
              /* A second delete reads the same, and still gets its full time. */
              key={undoable.paymentId}
              message={
                undoable.kind === 'deleted' ? 'Payment removed' : 'Moved to this card’s payments'
              }
              onUndo={async () => {
                if (undoable.kind === 'deleted') {
                  await restore.run(undoable.paymentId);
                  setUndoable(null);
                } else {
                  const outcome = await unconvert.run(undoable.paymentId);
                  setUndoable(null);
                  /* The expense is back where it came from, and so is the user. */
                  if (outcome.ok) router.back();
                }
              }}
              onExpire={expireUndo}
            />
          </View>
        )}
      </View>

      <RecordCardPaymentSheet
        isOpen={isPaymentOpen}
        onOpenChange={setPaymentOpen}
        cardId={account.id}
        cardName={account.name}
        owedMinor={standing.owedMinor}
        accounts={accounts.data ?? []}
        isSubmitting={record.isPending}
        errorMessage={record.errorMessage}
        onRecord={(draft) => void recordOnce.submit(account.id, draft)}
      />

      <CardOwedSheet
        isOpen={isOwedOpen}
        onOpenChange={setIsOwedOpen}
        cardName={account.name}
        isAdjusting={isTracked}
        isSubmitting={anchor.isPending}
        errorMessage={anchor.errorMessage}
        onSave={(owedMinor) => void saveOwed(account.id, owedMinor)}
      />
    </SafeAreaView>
  );
}
