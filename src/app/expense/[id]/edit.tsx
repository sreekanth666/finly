import { router, useLocalSearchParams } from 'expo-router';

import { ExpenseForm, type ExpenseDraft } from '@/components/expense-form';
import { NotFound } from '@/components/not-found';
import { updateExpense } from '@/db/repositories/expenses';
import { useAction, useSubmitOnce } from '@/db/use-action';
import { minorToEntry } from '@/domain/money';
import { useAccounts, useCategories, useCategoriesByUse } from '@/features/catalog/hooks';
import { useActiveRules } from '@/features/rules/hooks';
import { useExpenseDetail } from '@/features/expenses/hooks';

export default function EditExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  /*
   * Every hook is above every return. The design pass could get away with an
   * early return before its useState because the lookup was a synchronous
   * fixture read that could never change; a query flips from undefined to a row
   * between renders, and a hook underneath would change the hook count.
   */
  const detail = useExpenseDetail(id);
  const categories = useCategoriesByUse();
  /* The expense's own category may be archived, which the list above omits. */
  const allCategories = useCategories(true);
  const accounts = useAccounts();
  const rules = useActiveRules();
  const save = useAction(updateExpense);
  /* Above the early returns below, like every other hook here, and so it takes
     the expense id at press time rather than closing over a row that does not
     exist yet on the first render. */
  const saveOnce = useSubmitOnce(async (id: string, draft: ExpenseDraft) => {
    const outcome = await save.run(id, draft);
    if (!outcome.ok) return false;
    router.back();
    return true;
  });

  const failure = detail.error ?? categories.error ?? allCategories.error ?? accounts.error;
  if (failure !== null && failure !== undefined) {
    return <NotFound title="Can't edit this expense" description={failure.message} />;
  }

  const view = detail.data;
  if (view === null) {
    return (
      <NotFound
        title="Expense not found"
        description="It may have been deleted from another screen."
      />
    );
  }
  if (view === undefined) return null;

  const { expense } = view;
  const offered = categories.data ?? [];
  const archivedOwn = (allCategories.data ?? []).find(
    (category) => category.id === expense.category?.id && category.isArchived,
  );

  return (
    <ExpenseForm
      title="Edit expense"
      submitLabel="Save"
      isPrefilled
      categories={archivedOwn === undefined ? offered : [...offered, archivedOwn]}
      accounts={accounts.data ?? []}
      rules={rules.data ?? []}
      initial={{
        entry: minorToEntry(expense.amountMinor),
        item: expense.item,
        note: expense.note ?? '',
        categoryId: expense.category?.id ?? null,
        accountId: expense.account?.id ?? null,
        countsToBudget: expense.countsToBudget,
        occurredAt: expense.occurredAt,
      }}
      isSubmitting={save.isPending}
      errorMessage={save.errorMessage}
      onSubmit={(draft) => void saveOnce.submit(expense.id, draft)}
      /* Editing does not move a rule's use count: the rule did not decide this
         expense, the user did, and it was already counted when it was added. */
      onClose={() => router.back()}
    />
  );
}
