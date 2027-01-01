import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { CandidateReview, type ReviewOutcome } from '@/components/candidate-review';
import { CardPaymentReview } from '@/components/card-payment-review';
import { DoneScreen } from '@/components/done-screen';
import { MoneyInReview } from '@/components/money-in-review';
import { NotFound } from '@/components/not-found';
import { useActiveRules } from '@/features/rules/hooks';
import { useAccounts, useCategoriesByUse } from '@/features/catalog/hooks';
import {
  useCandidate,
  useRestoreCandidates,
  useReviewCount,
  useUndoConfirms,
} from '@/features/capture/hooks';
import { useRecentExpenses } from '@/features/expenses/hooks';

/** How far back money in may be settled against, in expenses. */
const SETTLE_WINDOW = 40;

/**
 * One detected transaction. Every hook sits above every return — the candidate
 * is a query that flips from undefined to a row, and a hook under an early
 * return would change the hook count between those renders.
 */
export default function CandidateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const detail = useCandidate(id);
  const categories = useCategoriesByUse();
  const accounts = useAccounts();
  const rules = useActiveRules();
  const recent = useRecentExpenses(SETTLE_WINDOW);
  /* A card bill opens as a payment toward the card (D20); this is the way back
     to the ordinary form, for one that really was spending. */
  const [isExpense, setIsExpense] = useState(false);
  /* Held here, not in the review: resolving the candidate turns the live query
     non-pending at once, which takes the review off the screen. */
  const [done, setDone] = useState<(ReviewOutcome & { id: string; isUndone: boolean }) | null>(null);
  const restore = useRestoreCandidates();
  const undoConfirms = useUndoConfirms();
  const waiting = useReviewCount();
  /* The last reading seen waiting. Recording or dismissing turns the query
     non-pending while the screen is still closing, and what was on it should
     stay rather than flash "Already dealt with". */
  const [seen, setSeen] = useState<typeof detail.data>(null);
  if (detail.data?.status === 'pending' && detail.data !== seen) setSeen(detail.data);
  /* Coming back to the screen is not leaving it: what another screen did shows. */
  useFocusEffect(useCallback(() => setSeen(null), []));

  const failure = detail.error ?? categories.error ?? accounts.error ?? rules.error;
  if (failure !== null && failure !== undefined) {
    return <NotFound title="Can't open this" description={failure.message} />;
  }

  const live = detail.data;

  /* Stays up after an undo until the query has caught up, so "Already dealt
     with" never flashes between the two. */
  if (done !== null && done.id === id && !(done.isUndone && live?.status === 'pending')) {
    const undo = async () => {
      const action = done.kind === 'added' ? undoConfirms : restore;
      const outcome = await action.run([done.id]);
      if (outcome.ok) setDone({ ...done, isUndone: true });
    };
    const hasMore = (waiting.data ?? 0) > 0;

    return (
      <DoneScreen
        title={done.title}
        text={undoConfirms.errorMessage ?? restore.errorMessage ?? done.text}
        onUndo={done.kind === 'linked' ? undefined : () => void undo()}
        action={{
          label: hasMore ? 'See other detected expenses' : 'Done',
          onPress: () => (hasMore ? router.dismissTo('/inbox') : router.back()),
        }}
      />
    );
  }

  const candidate = live?.status !== 'pending' && seen?.id === id ? seen : live;

  if (candidate === null) {
    return <NotFound title="Already cleared" description="Its message has been removed from the inbox." />;
  }
  if (candidate === undefined) return null;

  if (candidate.status !== 'pending') {
    return (
      <NotFound
        title="Already dealt with"
        description={
          candidate.status === 'confirmed'
            ? candidate.cardPaymentId !== null
              ? 'This was recorded as a card payment.'
              : 'This was added as an expense.'
            : candidate.status === 'settled'
              ? 'This was recorded as money back.'
              : 'This was dismissed.'
        }
      />
    );
  }

  if (candidate.reasons.includes('transfer:card-bill') && !isExpense) {
    return (
      <CardPaymentReview
        candidate={candidate}
        accounts={accounts.data ?? []}
        onAddAsExpense={() => setIsExpense(true)}
      />
    );
  }

  if (candidate.direction === 'credit') {
    return <MoneyInReview candidate={candidate} expenses={recent.data ?? []} />;
  }

  return (
    <CandidateReview
      /* The form copies its starting values once, so a new reading of the same
         message (a format just taught) needs a new form. */
      key={[candidate.id, candidate.amountMinor, candidate.currency, candidate.item, candidate.occurredAt].join('|')}
      candidate={candidate}
      categories={categories.data ?? []}
      accounts={accounts.data ?? []}
      rules={rules.data ?? []}
      onDone={(outcome) => setDone({ ...outcome, id, isUndone: false })}
    />
  );
}
