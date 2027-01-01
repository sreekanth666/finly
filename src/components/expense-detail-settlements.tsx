import { Typography } from 'heroui-native';
import { Trash2 } from '@/components/icons';
import { View } from 'react-native';

import { Amount } from './amount';
import { GroupCard } from './group-card';
import { IconButton } from './icon-button';

import type { SettlementListItem } from '@/db/repositories/settlements';
import type { Minor } from '@/domain/money';
import { formatDayLabel } from '@/domain/period';
import { sentenceAmount } from '@/features/capture/presentation';

export type SettlementsCardProps = {
  settlements: readonly SettlementListItem[];
  settledMinor: Minor;
  onRemove: (id: string) => void;
};

/** The money that has come back, one row each. */
export function SettlementsCard({ settlements, settledMinor, onRemove }: SettlementsCardProps) {
  return (
    <GroupCard heading="Settlements" trailing={`${sentenceAmount(settledMinor)} returned`}>
      {settlements.map((settlement) => (
        <View key={settlement.id} className="min-h-16 flex-row items-center gap-3 py-2">
          <View className="flex-1">
            <Typography type="body" weight="semibold" numberOfLines={1}>
              {settlement.note ?? 'Returned'}
            </Typography>
            <Typography className="type-caption text-muted" numberOfLines={1}>
              {[formatDayLabel(settlement.settledAt), settlement.account?.name]
                .filter(Boolean)
                .join(' · ')}
            </Typography>
          </View>

          <Amount
            value={settlement.amountMinor}
            sign="always"
            showFraction="auto"
            className="type-amount text-link"
            fractionClassName="type-amount"
          />

          {/* A settlement entered by mistake has to be removable, or the expense
              is stuck reading a figure that never happened. Soft delete, so the
              expense's own history stays intact. */}
          <IconButton
            icon={Trash2}
            label="Remove this settlement"
            color="muted"
            size={20}
            onPress={() => onRemove(settlement.id)}
            className="-mr-3"
          />
        </View>
      ))}
    </GroupCard>
  );
}
