import { Typography } from 'heroui-native';
import { Check, Plus } from '@/components/icons';
import { Pressable, View } from 'react-native';

import { Button } from './button';
import { GroupCard } from './group-card';
import { Icon } from './icon';
import { Sheet } from './sheet';

export type AccountSheetItem = {
  id: string;
  name: string;
  /** The second line: "Credit card ••0194". */
  detail?: string;
};

export type AccountSheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  accounts: readonly AccountSheetItem[];
  selectedId: string | null;
  /** The sheet closes itself after this. */
  onSelect: (id: string) => void;
  /** Adds "New account" at the foot. The sheet closes first. */
  onNew?: () => void;
  title?: string;
};

/** Choose an account: one row each, the chosen one ticked. */
export function AccountSheet({
  isOpen,
  onOpenChange,
  accounts,
  selectedId,
  onSelect,
  onNew,
  title = 'Paid from',
}: AccountSheetProps) {
  return (
    <Sheet isOpen={isOpen} onOpenChange={onOpenChange} title={title} size="70%">
      {accounts.length === 0 ? (
        <Typography className="type-body text-muted">No accounts yet.</Typography>
      ) : (
        <GroupCard className="px-[18px]">
          {accounts.map((account) => {
            const isSelected = account.id === selectedId;
            return (
              <Pressable
                key={account.id}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  onSelect(account.id);
                  onOpenChange(false);
                }}
                className="min-h-[58px] flex-row items-center justify-between gap-3 py-2 active:opacity-60">
                <View className="flex-1">
                  <Typography type="body" weight="semibold" numberOfLines={1}>
                    {account.name}
                  </Typography>
                  {!!account.detail && (
                    <Typography className="type-caption text-muted" numberOfLines={1}>
                      {account.detail}
                    </Typography>
                  )}
                </View>
                {/* Reserved on every row so the names keep one width. */}
                <View className="w-6">
                  {isSelected && <Icon icon={Check} color="link" size={24} strokeWidth={2.4} />}
                </View>
              </Pressable>
            );
          })}
        </GroupCard>
      )}

      {onNew !== undefined && (
        <Button
          tone="secondary"
          icon={Plus}
          label="New account"
          onPress={() => {
            onOpenChange(false);
            onNew();
          }}
        />
      )}
    </Sheet>
  );
}
