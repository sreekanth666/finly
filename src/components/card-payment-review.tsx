import { router } from 'expo-router';
import { Typography } from 'heroui-native';
import { useState } from 'react';
import { View } from 'react-native';

import { AccountSheet } from './account-sheet';
import { Amount } from './amount';
import { AmountInput } from './amount-input';
import { Button } from './button';
import { FormScreen } from './form-screen';
import { InboxSource } from './inbox-source';
import { MisreadActions } from './misread-actions';
import { PickerRow } from './settings-row';

import type { CandidateDetail } from '@/db/repositories/captures';
import type { AccountRow } from '@/db/schema';
import { EMPTY_ENTRY } from '@/domain/amount-entry';
import { entryToMinor, formatMinorPlain, getActiveCurrency } from '@/domain/money';
import { formatDayLabel } from '@/domain/period';
import { accountDetail } from '@/features/accounts/presentation';
import { useRecordCardPayment, useResolveCandidate } from '@/features/capture/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';

export type CardPaymentReviewProps = {
  candidate: CandidateDetail;
  accounts: readonly AccountRow[];
  /** Today's path: the ordinary review form, for a bill that really was spending. */
  onAddAsExpense: () => void;
};

/** The card an alert is most likely about: the one it was matched to, then by digits. */
function likelyCard(candidate: CandidateDetail, cards: readonly AccountRow[]): string | null {
  const matched = cards.find((card) => card.id === candidate.account?.id);
  if (matched !== undefined) return matched.id;

  const tail = candidate.instrumentTail?.replace(/\D/g, '').slice(-4) ?? '';
  const byDigits = tail.length >= 3 ? cards.find((card) => card.last4 !== null && card.last4.endsWith(tail)) : undefined;
  if (byDigits !== undefined) return byDigits.id;

  return cards.length === 1 ? (cards[0]?.id ?? null) : null;
}

/**
 * A card-bill alert (D20). The classifier already knew what this was — it kept
 * these out of spending because the card's purchases arrive as their own alerts
 * — but until now there was nowhere to put one except the bin. Recorded here, it
 * lowers what the card owes.
 */
export function CardPaymentReview({ candidate, accounts, onAddAsExpense }: CardPaymentReviewProps) {
  const record = useRecordCardPayment();
  const resolve = useResolveCandidate();
  const navigate = useNavigateOnce();

  const cards = accounts.filter((account) => account.type === 'credit_card' && !account.isArchived);
  const [cardId, setCardId] = useState<string | null>(() => likelyCard(candidate, cards));
  /* Money left a bank account for a debit alert; a card issuer's "payment
     received" names only the card. */
  const [fromAccountId, setFromAccountId] = useState<string | null>(() =>
    candidate.direction === 'debit' && candidate.account !== null && !cards.some((card) => card.id === candidate.account?.id)
      ? candidate.account.id
      : null,
  );
  const [entry, setEntry] = useState(EMPTY_ENTRY);
  const [picking, setPicking] = useState<'card' | 'from' | null>(null);

  const appCurrency = getActiveCurrency().code;
  const isForeign = candidate.currency !== null && candidate.currency !== appCurrency;
  /* A figure in another currency is no more use than none: it has to be typed. */
  const readMinor = isForeign ? null : candidate.amountMinor;
  const amountMinor = readMinor ?? entryToMinor(entry);
  const fromOptions = accounts
    .filter((account) => !account.isArchived && account.id !== cardId)
    .map((account) => ({ id: account.id, name: account.name, detail: accountDetail(account) }));

  const recordIt = async () => {
    if (cardId === null || amountMinor <= 0) return;
    const outcome = await record.run(candidate.id, {
      cardId,
      fromAccountId,
      amountMinor: readMinor === null ? amountMinor : undefined,
    });
    if (outcome.ok) router.back();
  };

  const dismiss = async () => {
    const outcome = await resolve.run(candidate.id, 'dismissed');
    if (outcome.ok) router.back();
  };

  const errorMessage = record.errorMessage ?? resolve.errorMessage;

  const cardName = cards.find((card) => card.id === cardId)?.name;
  const fromName = fromOptions.find((option) => option.id === fromAccountId)?.name;

  return (
    <FormScreen
      title="Card payment"
      onClose={() => router.back()}
      contentContainerClassName="gap-3.5 px-5 pt-3 pb-6"
      footer={
        <>
          {errorMessage !== null && (
            <Typography accessibilityRole="alert" className="type-caption text-danger">
              {errorMessage}
            </Typography>
          )}
          <Button
            label={record.isPending ? 'Saving…' : 'Record payment'}
            isDisabled={cardId === null || amountMinor <= 0 || record.isPending}
            onPress={() => void recordIt()}
          />
        </>
      }>
      <InboxSource candidate={candidate} />

      <View className="items-center">
        {readMinor === null ? (
          <AmountInput value={entry} onChangeValue={setEntry} accessibilityLabel="Amount paid" />
        ) : (
          <Amount
            value={readMinor}
            showFraction="auto"
            fit
            className="type-figure text-foreground"
            fractionClassName="type-title"
          />
        )}
        <Typography className="type-body-sm text-center text-muted" numberOfLines={2}>
          {`Paid toward a card · ${candidate.item} · ${formatDayLabel(candidate.occurredAt)}`}
        </Typography>
        {isForeign && candidate.amountMinor !== null && (
          <Typography className="type-caption text-center text-muted">
            {`The message says ${candidate.currency} ${formatMinorPlain(candidate.amountMinor)}. Enter what was paid in ${appCurrency}.`}
          </Typography>
        )}
      </View>

      <Typography className="type-caption px-1 text-muted">
        This looks like paying a credit card bill. Recording it lowers what the card owes. It is not
        counted as spending — the card’s purchases already were. If a matching payment is already
        recorded, this alert is linked to it instead of counted twice.
      </Typography>

      {cards.length === 0 ? (
        <View className="gap-3 rounded-3xl bg-surface p-4">
          <Typography className="type-body-sm text-muted">
            There is no credit card in Finly to record this against yet.
          </Typography>
          <Button
            label="Add a card"
            tone="secondary"
            size="sm"
            onPress={() => navigate('/settings/accounts/new')}
          />
        </View>
      ) : (
        <PickerRow label="Card paid" value={cardName ?? 'Choose a card'} onPress={() => setPicking('card')} />
      )}

      {fromOptions.length > 0 && (
        <PickerRow label="Paid from" value={fromName ?? 'Not set'} onPress={() => setPicking('from')} />
      )}

      <MisreadActions candidate={candidate} />

      <View className="pt-1.5">
        <View className="flex-row gap-2.5">
          {/* Only money going out could have been spending. A card issuer's
              "payment received" is money in, and has no expense form to fall back to. */}
          {candidate.direction !== 'credit' && (
            <Button
              label="Add as expense"
              description="It was spending"
              accessibilityLabel="Add as an expense instead"
              tone="secondary"
              className="flex-1"
              onPress={onAddAsExpense}
            />
          )}
          <Button
            label="Dismiss"
            description="Clear only this one"
            tone="secondary"
            className="flex-1"
            isDisabled={resolve.isPending}
            onPress={() => void dismiss()}
          />
        </View>
      </View>

      <AccountSheet
        isOpen={picking === 'card'}
        onOpenChange={(isOpen) => !isOpen && setPicking(null)}
        title="Card paid"
        accounts={cards.map((card) => ({ id: card.id, name: card.name, detail: accountDetail(card) }))}
        selectedId={cardId}
        onSelect={setCardId}
      />
      <AccountSheet
        isOpen={picking === 'from'}
        onOpenChange={(isOpen) => !isOpen && setPicking(null)}
        accounts={fromOptions}
        selectedId={fromAccountId}
        /* Choosing the chosen one again clears it: the account is optional. */
        onSelect={(id) => setFromAccountId(fromAccountId === id ? null : id)}
      />
    </FormScreen>
  );
}
