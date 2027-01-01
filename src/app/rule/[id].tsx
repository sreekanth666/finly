import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { NotFound } from '@/components/not-found';
import { RuleEditor, type RuleDraft, type RuleNames } from '@/components/rule-editor';
import { softDeleteRule, updateRule } from '@/db/repositories/rules';
import { useAction, useSubmitOnce } from '@/db/use-action';
import { draftToInput, ruleToDraft } from '@/features/rules/mappers';
import { useRule } from '@/features/rules/hooks';

export default function EditRuleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  /* Hooks above returns — the lookup is a query and flips between renders. */
  const rule = useRule(id);
  const save = useAction(updateRule);
  const remove = useAction(softDeleteRule);
  /* The last rule found: deleting it turns the query empty while the screen is
     still closing, and that should not flash "Rule not found". */
  const [seen, setSeen] = useState<typeof rule.data>(null);
  if (rule.data && rule.data !== seen) setSeen(rule.data);
  /* Above the early returns with the rest, so the rule id is passed at press
     time. Delete is not guarded here: its confirmation dialog dismisses on the
     first press, which is a stronger guard than this one. */
  const saveOnce = useSubmitOnce(async (id: string, draft: RuleDraft, names: RuleNames) => {
    const outcome = await save.run(id, draftToInput(draft, names));
    if (!outcome.ok) return false;
    router.back();
    return true;
  });

  if (rule.error !== null) {
    return <NotFound title="Can't open this rule" description={rule.error.message} />;
  }

  const found = rule.data === null && seen?.id === id ? seen : rule.data;
  if (found === null) {
    return (
      <NotFound title="Rule not found" description="It may have been deleted from another screen." />
    );
  }
  if (found === undefined) return null;

  return (
    <RuleEditor
      title="Edit rule"
      submitLabel="Save rule"
      initial={ruleToDraft(found)}
      isSubmitting={save.isPending}
      errorMessage={save.errorMessage ?? remove.errorMessage}
      onDelete={() => {
        Alert.alert('Delete this rule?', 'Expenses it already filled in are not affected.', [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              const outcome = await remove.run(found.id);
              if (outcome.ok) router.back();
            },
          },
        ]);
      }}
      onSubmit={(draft, names) => void saveOnce.submit(found.id, draft, names)}
      onClose={() => router.back()}
    />
  );
}
