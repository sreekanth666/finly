import { Typography } from 'heroui-native';
import { useState } from 'react';

import { Button } from './button';
import { ChipWrap } from './chip';
import { Sheet } from './sheet';

import type { AccountRow } from '@/db/schema';

export type ConvertToCardPaymentSheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  expenseTitle: string;
  /** Live credit cards, the only things a bill payment can be toward. */
  cards: readonly AccountRow[];
  /** The card the expense was logged against, when it was one. */
  suggestedCardId: string | null;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onConvert: (cardId: string) => void;
};

type ConvertFormProps = Pick<
  ConvertToCardPaymentSheetProps,
  'cards' | 'suggestedCardId' | 'isSubmitting' | 'errorMessage' | 'onConvert'
>;

/* The sheet's content, mounted at each open, so it starts at the suggestion. */
function ConvertForm({
  cards,
  suggestedCardId,
  isSubmitting = false,
  errorMessage = null,
  onConvert,
}: ConvertFormProps) {
  const [cardId, setCardId] = useState<string | null>(
    suggestedCardId ?? (cards.length === 1 ? (cards[0]?.id ?? null) : null),
  );

  return (
    <>
      <Typography type="body" weight="semibold">
        Card paid
      </Typography>
      <ChipWrap
        accessibilityLabel="Card paid"
        tone="surface"
        options={cards.map(({ id, name }) => ({ id, label: name }))}
        selectedId={cardId}
        onSelect={setCardId}
      />

      {errorMessage !== null && (
        <Typography accessibilityRole="alert" className="type-caption text-danger">
          {errorMessage}
        </Typography>
      )}

      <Button
        label={isSubmitting ? 'Moving…' : 'Move to card payments'}
        isBusy={isSubmitting}
        isDisabled={cardId === null || isSubmitting}
        onPress={() => {
          if (cardId !== null) onConvert(cardId);
        }}
      />
    </>
  );
}

/**
 * "This was a card bill payment" (D20). Before card payments existed, an
 * expense — usually set not to count toward the budget — was the only place to
 * put one, and it counted the card's purchases a second time. This moves it to
 * where it belongs.
 */
export function ConvertToCardPaymentSheet({
  isOpen,
  onOpenChange,
  expenseTitle,
  ...form
}: ConvertToCardPaymentSheetProps) {
  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Card bill payment"
      subtitle={`“${expenseTitle}” becomes a payment toward the card you pick. It leaves your spending and your budget — the card’s purchases were already counted — and lowers what the card owes.`}
      size="60%">
      <ConvertForm {...form} />
    </Sheet>
  );
}
