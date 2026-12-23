import { ScrollView, View } from 'react-native';

import { ErrorState } from '@/components/error-state';
import { GroupCard } from '@/components/group-card';
import { SafeAreaView } from '@/components/safe-area-view';
import { ScreenHeader } from '@/components/screen-header';
import { SettingsRow } from '@/components/settings-row';
import { ACCOUNT_TYPE_LABELS } from '@/features/accounts/presentation';
import { useAccounts } from '@/features/catalog/hooks';

export default function AccountsScreen() {
  const accounts = useAccounts();
  const list = accounts.data ?? [];

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView contentContainerClassName="gap-3 px-5 pt-2 pb-6">
        <ScreenHeader title="Accounts" />

        {accounts.error !== null ? (
          <ErrorState error={accounts.error} onRetry={accounts.refetch} />
        ) : (
          list.length > 0 && (
            <View>
              <GroupCard>
                {list.map((account) => (
                  <SettingsRow
                    key={account.id}
                    label={account.name}
                    value={ACCOUNT_TYPE_LABELS[account.type]}
                  />
                ))}
              </GroupCard>
            </View>
          )
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
