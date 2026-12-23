import { Typography } from 'heroui-native';
import { View } from 'react-native';

import { Amount } from './amount';
import { SectionHeader } from './section-header';
import { CARD, DIVIDER } from './shapes';
import { SwipeToDelete } from './swipe-to-delete';

import type { CardPaymentListItem } from '@/db/repositories/card-payments';
import { speakMinor } from '@/domain/money';
import { formatDayLabel } from '@/domain/period';

function PaymentRow({ payment, isFirst }: { payment: CardPaymentListItem; isFirst: boolean }) {
  return (
    <View className="min-h-16 flex-row items-center gap-3 px-5 py-2">
      {!isFirst && <View className={`absolute top-0 right-5 left-5 ${DIVIDER}`} />}

      <View className="flex-1">
        <Typography type="body" numberOfLines={1}>
          {payment.note ?? 'Payment'}
        </Typography>
        <Typography className="type-caption text-muted" numberOfLines={1}>
          {[formatDayLabel(payment.paidAt), payment.fromAccount?.name].filter(Boolean).join(' · ')}
        </Typography>
      </View>

      <Amount value={payment.amountMinor} className="type-amount text-link" showFraction="auto" />
    </View>
  );
}

/** The bill payments recorded against a card, each removable by a swipe. */
export function CardPaymentList({
  payments,
  onDelete,
}: {
  payments: readonly CardPaymentListItem[];
  onDelete: (id: string) => void;
}) {
  return (
    <View className="gap-2">
      <SectionHeader
        label="Payments"
        trailing={payments.length === 0 ? 'None yet' : `${payments.length} recorded`}
      />

      {payments.length === 0 ? (
        <View className={`px-5 py-4 ${CARD}`}>
          <Typography className="type-body-sm text-muted">
            Payments you record here, from a card-bill alert in the inbox, or from an expense that
            was really a bill payment will show up here.
          </Typography>
        </View>
      ) : (
        <View>
          {payments.map((payment, index) => (
            <SwipeToDelete
              key={payment.id}
              first={index === 0}
              last={index === payments.length - 1}
              accessibilityLabel={`Payment of ${speakMinor(payment.amountMinor)}`}
              onDelete={() => onDelete(payment.id)}>
              <PaymentRow payment={payment} isFirst={index === 0} />
            </SwipeToDelete>
          ))}
        </View>
      )}
    </View>
  );
}
