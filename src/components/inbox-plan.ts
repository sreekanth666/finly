/**
 * What the inbox can do with one waiting payment from its card.
 */

import type { CandidateAccount, CandidateCategory, CandidateSummary } from '@/db/repositories/captures';
import type { Rule } from '@/domain/rules';
import { canConfirmInOneTap, type InboxSection } from '@/domain/txn-detect';
import { oneTapInput } from '@/features/capture/presentation';

/** The button on a card. `add`, `keep`, `account` and `category` end in a one-tap add. */
export type Pill = 'add' | 'keep' | 'account' | 'category' | 'check' | 'review' | 'open';

export type PlanContext = {
  rules: readonly Rule[];
  /** With nothing to choose from, a missing one does not hold the add back. */
  hasAccounts: boolean;
  hasCategories: boolean;
  appCurrency: string;
};

export type Picks = { account?: CandidateAccount; category?: CandidateCategory };

export type Plan = {
  pill: Pill;
  /** What one tap would write, rules applied; the suggestion where one tap is not on offer. */
  accountId: string | null;
  categoryId: string | null;
};

export const withPicks = <T extends CandidateSummary>(candidate: T, picks: Picks): T => ({
  ...candidate,
  account: picks.account ?? candidate.account,
  category: picks.category ?? candidate.category,
});

/**
 * @param keptBoth The user has said a possible second copy is a payment of its own.
 */
export function planFor(
  candidate: CandidateSummary & { sameAs: object | null },
  section: InboxSection,
  context: PlanContext,
  keptBoth = false,
): Plan {
  /* `canConfirmInOneTap` ignores direction, and money in must never be added as spending. */
  const oneTap =
    section !== 'money_in' &&
    candidate.direction !== 'credit' &&
    canConfirmInOneTap(candidate, context.appCurrency);

  if (!oneTap) {
    return {
      pill: section === 'money_in' ? 'review' : section === 'filtered' ? 'open' : 'check',
      accountId: candidate.account?.id ?? null,
      categoryId: candidate.category?.id ?? null,
    };
  }

  /* From the input itself: a rule may fill what the alert could not. */
  const { expense } = oneTapInput(candidate, context.rules);
  const accountId = expense.accountId ?? null;
  const categoryId = expense.categoryId ?? null;

  const pill: Pill =
    candidate.sameAs !== null && !keptBoth
      ? 'keep'
      : accountId === null && context.hasAccounts
        ? 'account'
        : categoryId === null && context.hasCategories
          ? 'category'
          : 'add';

  return { pill, accountId, categoryId };
}
