import { router } from 'expo-router';
import { Typography } from 'heroui-native';
import { Check } from '@/components/icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Amount } from './amount';
import { AmountInput } from './amount-input';
import { Button } from './button';
import { FormScreen } from './form-screen';
import { GroupCard } from './group-card';
import { Icon } from './icon';
import { InboxSource } from './inbox-source';
import { MisreadActions } from './misread-actions';

import type { CandidateDetail } from '@/db/repositories/captures';
import type { ExpenseListItem } from '@/db/repositories/expenses';
import { EMPTY_ENTRY } from '@/domain/amount-entry';
import { entryToMinor, formatMinor, formatMinorPlain, getActiveCurrency } from '@/domain/money';
import { formatDayLabel } from '@/domain/period';
import { useResolveCandidate, useSettleCandidate } from '@/features/capture/hooks';

export type MoneyInReviewProps = {
  candidate: CandidateDetail;
  /** Recent expenses, newest first — what money back could be against. */
  expenses: readonly ExpenseListItem[];
};

/**
 * A credit from a payment alert (D17). Finly keeps no income ledger (D4), so
 * money in has exactly two honest destinations: money back against something
 * already spent, recorded as a settlement (D1), or nowhere.
 *
 * A reversal whose original payment was detected and confirmed is offered
 * against that expense first — that is almost always what it is.
 */
export function MoneyInReview({ candidate, expenses }: MoneyInReviewProps) {
  const settle = useSettleCandidate();
  const resolve = useResolveCandidate();

  const suggestedId = candidate.reversalOf?.expenseId ?? null;
  const [chosenId, setChosenId] = useState<string | null>(suggestedId);

  const options = expenses.filter((expense) => expense.effectiveMinor > 0);
  const suggested = suggestedId === null ? undefined : options.find((expense) => expense.id === suggestedId);
  const ordered = suggested === undefined ? options : [suggested, ...options.filter((expense) => expense.id !== suggestedId)];
  const shown = ordered.slice(0, 12);
  /* Only a row on screen can be chosen: a suggestion may be older than the list. */
  const choice = shown.some((expense) => expense.id === chosenId) ? chosenId : null;

  const appCurrency = getActiveCurrency().code;
  const isForeign = candidate.currency !== null && candidate.currency !== appCurrency;
  /* A figure in another currency is never recorded: what came back is typed. */
  const [entry, setEntry] = useState(EMPTY_ENTRY);
  const amountMinor = isForeign ? entryToMinor(entry) : candidate.amountMinor;

  const settleOn = async () => {
    if (choice === null) return;
    const outcome = await settle.run(candidate.id, choice, isForeign ? entryToMinor(entry) : undefined);
    if (outcome.ok) router.back();
  };

  const leaveAs = async (status: 'dismissed' | 'not_transaction') => {
    const outcome = await resolve.run(candidate.id, status);
    if (outcome.ok) router.back();
  };

  const errorMessage = settle.errorMessage ?? resolve.errorMessage;

  return (
    <FormScreen
      title="Money in"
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
            label={settle.isPending ? 'Saving…' : 'Record as money back'}
            isDisabled={choice === null || amountMinor === null || amountMinor <= 0 || settle.isPending}
            onPress={() => void settleOn()}
          />
        </>
      }>
      <InboxSource candidate={candidate} />

      <View className="items-center">
        {isForeign ? (
          <AmountInput value={entry} onChangeValue={setEntry} accessibilityLabel="Amount received" />
        ) : candidate.amountMinor === null ? (
          <Typography type="body" color="muted">
            No amount could be read
          </Typography>
        ) : (
          <Amount
            value={candidate.amountMinor}
            sign="always"
            showFraction="auto"
            fit
            className="type-figure text-income"
            fractionClassName="type-title"
          />
        )}
        <Typography className="type-body-sm text-center text-muted" numberOfLines={2}>
          {`${candidate.kind === 'refund' ? 'Refund' : 'Received'} · ${candidate.item} · ${formatDayLabel(candidate.occurredAt)}`}
        </Typography>
        {isForeign && candidate.amountMinor !== null && (
          <Typography className="type-caption text-center text-muted">
            {`The message says ${candidate.currency} ${formatMinorPlain(candidate.amountMinor)}. Enter what came back in ${appCurrency}.`}
          </Typography>
        )}
      </View>

      <Typography className="type-caption px-1 text-muted">
        Finly tracks spending, not income. If this money paid you back for something, pick the expense and it will
        count for less. Otherwise, dismiss it.
      </Typography>

      {suggested !== undefined && (
        <Typography className="type-caption px-1 text-muted">
          {`This reverses “${suggested.item}”, which was read from an earlier alert.`}
        </Typography>
      )}

      {ordered.length === 0 ? (
        <View className="gap-1 rounded-3xl bg-surface px-5 py-4">
          <Typography className="type-heading">Money back against</Typography>
          <Typography className="type-body-sm text-muted">No recent expenses with anything left to settle.</Typography>
        </View>
      ) : (
        <GroupCard heading="Money back against">
          {shown.map((expense) => {
            const isChosen = expense.id === choice;
            return (
              <Pressable
                key={expense.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: isChosen }}
                accessibilityLabel={`${expense.item}, ${formatMinor(expense.effectiveMinor)} outstanding`}
                onPress={() => setChosenId(expense.id)}
                className="min-h-16 flex-row items-center gap-3 py-2 active:opacity-60">
                <View className="flex-1">
                  <Typography type="body" weight={isChosen ? 'semibold' : 'normal'} numberOfLines={1}>
                    {expense.item}
                  </Typography>
                  <Typography className="type-caption text-muted">{formatDayLabel(expense.occurredAt)}</Typography>
                </View>
                <Amount value={expense.effectiveMinor} showFraction="auto" />
                {/* Reserved on every row so the amounts keep one edge. */}
                <View className="w-6">{isChosen && <Icon icon={Check} color="link" size={24} />}</View>
              </Pressable>
            );
          })}
        </GroupCard>
      )}

      <MisreadActions candidate={candidate} />

      <View className="pt-1.5">
        <View className="flex-row gap-2.5">
          <Button
            label="Not money received"
            description="Finly misread it"
            tone="secondary"
            className="flex-1"
            isDisabled={resolve.isPending}
            onPress={() => void leaveAs('not_transaction')}
          />
          <Button
            label="Dismiss"
            description="Clear only this one"
            tone="secondary"
            className="flex-1"
            isDisabled={resolve.isPending}
            onPress={() => void leaveAs('dismissed')}
          />
        </View>
      </View>
    </FormScreen>
  );
}
