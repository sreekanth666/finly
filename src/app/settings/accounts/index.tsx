import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { CreditCard, Plus } from '@/components/icons';
import { ManageScreen } from '@/components/manage-screen';
import { renameAccount, reorderAccounts, setAccountArchived } from '@/db/repositories/accounts';
import type { AccountRow } from '@/db/schema';
import { useAction } from '@/db/use-action';
import { ACCOUNT_TYPE_ICONS, ACCOUNT_TYPE_LABELS } from '@/features/accounts/presentation';
import { useAccounts } from '@/features/catalog/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';

const toItem = (account: AccountRow) => ({
  id: account.id,
  name: account.name,
  subtitle: [ACCOUNT_TYPE_LABELS[account.type], account.last4 && `••${account.last4}`]
    .filter(Boolean)
    .join(' '),
  icon: ACCOUNT_TYPE_ICONS[account.type],
});

export default function AccountsSettingsScreen() {
  /* One push per press: the row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();

  const accounts = useAccounts(true);

  const rename = useAction(renameAccount);
  const reorder = useAction(reorderAccounts);
  const archive = useAction(setAccountArchived);

  const rows = accounts.data;
  const active = rows?.filter((row) => !row.isArchived);
  const add = () => navigate('/settings/accounts/new');

  return (
    <ManageScreen
      title="Edit accounts"
      active={active?.map(toItem)}
      archived={(rows ?? []).filter((row) => row.isArchived).map(toItem)}
      error={accounts.error}
      onRetry={accounts.refetch}
      onOpen={(id) => navigate(`/settings/accounts/${id}`)}
      onRename={(id, name) => void rename.run(id, name)}
      onReorder={(ids) => void reorder.run(ids)}
      onSetArchived={async (id, isArchived) => (await archive.run(id, isArchived)).ok}
      /* §5 seeds no accounts on purpose, so this is the first-run state. It
         carries the add button itself. */
      empty={
        <EmptyState
          icon={CreditCard}
          title="No accounts yet"
          description="Add the cards and accounts you pay from, and Finly can show what each one is carrying."
          action={{ label: 'Add account', icon: Plus, onPress: add }}
        />
      }
      add={
        active !== undefined && active.length > 0 ? (
          <Button label="Add account" icon={Plus} tone="secondary" onPress={add} />
        ) : null
      }
      footnote="This order is used across the app. Archived accounts stay on old expenses."
      failure={rename.errorMessage ?? reorder.errorMessage ?? archive.errorMessage}
    />
  );
}
