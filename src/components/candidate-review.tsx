import { router } from 'expo-router';
import { Typography } from 'heroui-native';
import { Info, Link2 } from '@/components/icons';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from './button';
import { ExpenseForm, type ExpenseDraft } from './expense-form';
import { Icon } from './icon';
import { MisreadActions } from './misread-actions';
import { SourceMessage } from './source-message';
import { ToggleRow } from './toggle';

import type { CandidateDetail } from '@/db/repositories/captures';
import type { AccountRow, CategoryRow } from '@/db/schema';
import { useSubmitOnce } from '@/db/use-action';
import { formatMinor, getActiveCurrency, minorToEntry } from '@/domain/money';
import { formatClock, formatDayLabel } from '@/domain/period';
import type { Rule } from '@/domain/rules';
import { doubtSentence, labelOf, messageSpans, sourceAppName } from '@/domain/txn-detect';
import {
  useConfirmCandidate,
  useLinkCandidate,
  useResolveCandidate,
  useSeparateDuplicate,
} from '@/features/capture/hooks';
import { candidateNotes } from '@/features/capture/presentation';

export type CandidateReviewProps = {
  /** `modelDoubt`: the model, not a rule, put it in Maybe (D21). */
  candidate: CandidateDetail & { modelDoubt?: boolean };
  categories: readonly CategoryRow[];
  accounts: readonly AccountRow[];
  rules: readonly Rule[];
  /** The candidate is dealt with; the route shows what happened and any undo. */
  onDone: (outcome: ReviewOutcome) => void;
};

export type ReviewOutcome = {
  /** `linked` has no undo: the expense it points at was there before. */
  kind: 'added' | 'linked' | 'dismissed' | 'not_transaction';
  title: string;
  text: string;
};

/** "Finly read this SMS", in the words for where the message came from. */
function readTitle(source: string, packageName: string | null): string {
  const app = sourceAppName(source, packageName);
  if (source === 'paste' || source === 'share') return `Finly read this ${app.toLowerCase()} message`;
  return app === 'SMS' ? 'Finly read this SMS' : `Finly read this ${app} notification`;
}

/**
 * Confirming a detected payment (D17): the ordinary expense form, prefilled
 * from the alert, with what the alert could not say pointed out above it and
 * the alert itself below.
 *
 * `isPrefilled` stays off on purpose. The user's rules then decide category,
 * account and budget exactly as they would while typing — a rule saved after
 * the alert arrived still wins over the merchant-list guess it was stored with.
 */
export function CandidateReview({
  candidate,
  categories,
  accounts,
  rules,
  onDone,
}: CandidateReviewProps) {
  const confirm = useConfirmCandidate();
  const link = useLinkCandidate();
  const resolve = useResolveCandidate();
  const separate = useSeparateDuplicate();

  const [rememberAccount, setRememberAccount] = useState(true);
  const [rememberCategory, setRememberCategory] = useState(false);
  /* Matches the user has said are separate payments: nothing to write, the
     suggestion just goes away. */
  const [keptApart, setKeptApart] = useState<readonly string[]>([]);

  const appCurrency = getActiveCurrency().code;
  const isForeign = candidate.currency !== null && candidate.currency !== appCurrency;
  const payee = candidate.counterparty === null ? null : labelOf(candidate.counterparty);
  /* The tail is worth remembering only when no saved account already claims it. */
  const canRememberAccount = candidate.instrumentTail !== null && candidate.account === null;
  const doubt = doubtSentence(candidate.reasons, candidate.modelDoubt === true);

  const saveOnce = useSubmitOnce(async (draft: ExpenseDraft, appliedRuleId: string | null) => {
    const outcome = await confirm.run(candidate.id, {
      expense: {
        occurredAt: draft.occurredAt,
        amountMinor: draft.amountMinor,
        item: draft.item,
        note: draft.note,
        categoryId: draft.categoryId,
        accountId: draft.accountId,
        countsToBudget: draft.countsToBudget,
      },
      rememberAccount: canRememberAccount && rememberAccount,
      rememberCategoryId: rememberCategory ? draft.categoryId : null,
      appliedRuleId,
    });
    if (!outcome.ok) return false;
    const category = categories.find((entry) => entry.id === draft.categoryId);
    const amount = formatMinor(draft.amountMinor);
    const added = category ? `${amount} is in ${category.name}.` : `${amount} was added.`;
    const willRemember = rememberCategory && category !== undefined && payee !== null;
    onDone({
      kind: 'added',
      title: 'Added',
      text: willRemember ? `${added} Finly will fill this in next time.` : added,
    });
    return true;
  });

  const leaveAs = async (status: 'dismissed' | 'not_transaction') => {
    const outcome = await resolve.run(candidate.id, status);
    if (!outcome.ok) return;
    onDone(
      status === 'dismissed'
        ? { kind: status, title: 'Cleared', text: 'Only this message was removed.' }
        : { kind: status, title: 'Got it', text: 'It’s marked as not a payment.' },
    );
  };

  const linkTo = async (expense: { id: string; item: string }) => {
    const outcome = await link.run(candidate.id, expense.id);
    if (!outcome.ok) return;
    onDone({
      kind: 'linked',
      title: 'Linked',
      text: `The message is now kept with “${expense.item}”. No second expense was added.`,
    });
  };

  const notes = candidateNotes(candidate, appCurrency);
  if (doubt !== null) notes.push(doubt);
  const linkable = candidate.linkable.filter((expense) => !keptApart.includes(expense.id));
  const errorMessage =
    confirm.errorMessage ?? link.errorMessage ?? resolve.errorMessage ?? separate.errorMessage;

  /* Offsets must be into the string that is shown, which is the trimmed body. */
  const spans = messageSpans(candidate.body.trim(), candidate);

  const notice = (
    <>
      <SourceMessage
        text={candidate.sourceText}
        title={readTitle(candidate.source, candidate.packageName)}
        date={`${formatDayLabel(candidate.receivedAt)}, ${formatClock(candidate.receivedAt)}`}
        from={candidate.sender ?? candidate.title}
        spans={spans}
      />

      {notes.length > 0 && (
        <View className="gap-2 rounded-3xl bg-surface px-[18px] py-4">
          {notes.map((note) => (
            <View key={note} className="flex-row gap-2">
              <View className="pt-0.5">
                <Icon icon={Info} color="warning" size={16} />
              </View>
              <Typography className="type-caption flex-1 text-muted">{note}</Typography>
            </View>
          ))}
        </View>
      )}

      {linkable.map((expense) => (
        <View key={expense.id} className="gap-3 rounded-3xl bg-surface px-[18px] py-4">
          <View className="flex-row gap-2">
            <View className="pt-0.5">
              <Icon icon={Link2} color="link" size={16} />
            </View>
            <Typography className="type-body-sm flex-1">
              {`Is this “${expense.item}”, ${formatMinor(expense.amountMinor)} on ${formatDayLabel(expense.occurredAt)}, which you already added?`}
            </Typography>
          </View>
          <View className="flex-row flex-wrap gap-2">
            <Button
              label="Use the existing one"
              tone="secondary"
              size="sm"
              className="flex-auto"
              isDisabled={link.isPending}
              onPress={() => void linkTo(expense)}
            />
            <Button
              label="Keep both"
              tone="secondary"
              size="sm"
              className="flex-auto"
              onPress={() => setKeptApart((current) => [...current, expense.id])}
            />
          </View>
        </View>
      ))}

      {candidate.duplicates.map((duplicate) => (
        <View key={duplicate.id} className="gap-3 rounded-3xl bg-surface px-[18px] py-4">
          <Typography className="type-caption text-muted">
            {`Also announced by ${sourceAppName(duplicate.source, duplicate.packageName)}, so it is shown once.`}
          </Typography>
          <Button
            label="These are two different payments"
            tone="secondary"
            size="sm"
            isDisabled={separate.isPending}
            onPress={() => void separate.run(duplicate.id)}
          />
        </View>
      ))}
    </>
  );

  return (
    <ExpenseForm
      title={candidate.kind === 'transaction' ? 'Check expense' : 'Review message'}
      isBack
      submitLabel="Add expense"
      categories={categories}
      accounts={accounts}
      rules={rules}
      initial={{
        /* A foreign figure is never put in the rupee field: an expense is one
           currency, and USD 12.99 saved as ₹12.99 is silently wrong. */
        entry: candidate.amountMinor === null || isForeign ? '' : minorToEntry(candidate.amountMinor),
        item: candidate.item,
        categoryId: candidate.category?.id ?? null,
        accountId: candidate.account?.id ?? null,
        occurredAt: candidate.occurredAt,
      }}
      amountOptions={isForeign ? [] : candidate.amountCandidates}
      notice={notice}
      isSubmitting={confirm.isPending}
      errorMessage={errorMessage}
      onSubmit={(draft, appliedRuleId) => void saveOnce.submit(draft, appliedRuleId)}
      onClose={() => router.back()}
      extra={({ categoryId }) => {
        const category = categories.find((entry) => entry.id === categoryId);
        return (
          <>
            {canRememberAccount && (
              <ToggleRow
                card
                label={`Remember ••${candidate.instrumentTail} as the account you pick`}
                accessibilityLabel={`Remember ${candidate.instrumentTail} as the account you pick`}
                value={rememberAccount}
                onValueChange={setRememberAccount}
              />
            )}

            {/* Only with both halves of the rule: who was paid, and as what. */}
            {payee !== null && category !== undefined && (
              <ToggleRow
                card
                label={`Always use ${category.name} for this payee`}
                accessibilityLabel={`Always file ${payee} under the category you pick`}
                description="Finly fills it in next time. You still add it."
                value={rememberCategory}
                onValueChange={setRememberCategory}
              />
            )}

            <MisreadActions candidate={candidate} />

            <View className="flex-row gap-2.5">
              <Button
                label="Not a payment"
                description="Finly read it wrong"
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
          </>
        );
      }}
    />
  );
}
