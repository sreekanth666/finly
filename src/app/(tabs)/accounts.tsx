import { Typography } from 'heroui-native';
import { ScrollView, View } from 'react-native';

import { AccountsCardRow } from '@/components/accounts-card-row';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { GroupCard } from '@/components/group-card';
import { CreditCard, Plus } from '@/components/icons';
import { SafeAreaView } from '@/components/safe-area-view';
import { ScreenHeader } from '@/components/screen-header';
import { SectionHeader } from '@/components/section-header';
import { SettingsRow } from '@/components/settings-row';
import type { AccountRow } from '@/db/schema';
import { useAccountsOverview } from '@/features/accounts/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';

/** Banks, cash and wallets: a name, the last digits, and the way to its spending. */
function AccountGroup({
  heading,
  accounts,
  onOpen,
}: {
  heading: string;
  accounts: readonly AccountRow[];
  onOpen: (id: string) => void;
}) {
  if (accounts.length === 0) return null;

  return (
    /* Spaced as the credit cards are. */
    <View className="gap-2.5">
      <View className="pt-1.5">
        <SectionHeader label={heading} />
      </View>
      <GroupCard>
        {accounts.map((account) => (
          <SettingsRow
            key={account.id}
            label={account.name}
            accessibilityLabel={`${account.name}${account.last4 === null ? '' : `, ending ${account.last4}`}, see transactions`}
            onPress={() => onOpen(account.id)}
            /* Given even when empty: it takes the chevron's place. */
            trailing={
              <View>
                {account.last4 !== null && (
                  <Typography type="body" weight="semibold">
                    {`••${account.last4}`}
                  </Typography>
                )}
              </View>
            }
          />
        ))}
      </GroupCard>
    </View>
  );
}

export default function AccountsScreen() {
  const overview = useAccountsOverview();
  const navigate = useNavigateOnce();

  const data = overview.data;
  const isEmpty =
    data !== undefined && data.cards.length + data.banks.length + data.cash.length === 0;

  const openSpending = (id: string) =>
    navigate({ pathname: '/transactions', params: { account: id, at: String(Date.now()) } });
  const addAccount = () => navigate('/settings/accounts/new');

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView
        contentContainerClassName="gap-2.5 px-5 pb-6"
        showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title="Accounts"
          trailing={
            <Button
              label="Edit"
              tone="text"
              size="sm"
              accessibilityLabel="Edit accounts"
              onPress={() => navigate('/settings/accounts')}
            />
          }
        />

        {overview.error !== null ? (
          <ErrorState error={overview.error} onRetry={overview.refetch} />
        ) : data === undefined ? null : isEmpty ? (
          <EmptyState
            icon={CreditCard}
            title="No accounts yet"
            description="Add the cards, bank accounts and cash you pay from."
            action={{ label: 'Add account', icon: Plus, onPress: addAccount }}
          />
        ) : (
          <>
            {data.cards.length > 0 && (
              <View className="gap-2.5">
                <View className="pt-1.5">
                  <SectionHeader
                    label="Credit cards"
                    /* Only an order worth naming when there is one. */
                    trailing={data.cards.length > 1 ? 'Next date first' : undefined}
                  />
                </View>
                <GroupCard className="pr-[18px] pl-3.5">
                  {data.cards.map((card) => (
                    <AccountsCardRow
                      key={card.id}
                      card={card}
                      onPress={() => navigate(`/card/${card.id}`)}
                    />
                  ))}
                </GroupCard>
              </View>
            )}

            <AccountGroup heading="Bank accounts" accounts={data.banks} onOpen={openSpending} />
            <AccountGroup heading="Cash" accounts={data.cash} onOpen={openSpending} />

            <Button
              label="Add account"
              tone="secondary"
              icon={Plus}
              onPress={addAccount}
              className="mt-1"
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
