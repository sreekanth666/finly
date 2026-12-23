import { Typography } from 'heroui-native';
import { useState } from 'react';
import { View } from 'react-native';

import { AmountInput } from './amount-input';
import { Button } from './button';
import { Sheet } from './sheet';

import { EMPTY_ENTRY } from '@/domain/amount-entry';
import { entryToMinor, type Minor } from '@/domain/money';

export type CardOwedSheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  cardName: string;
  /** True once the card is tracked: the sheet then corrects the figure. */
  isAdjusting: boolean;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onSave: (owedMinor: Minor) => void;
};

/**
 * What a card owes today, read off the card's own app or statement (D20).
 *
 * The first time, it starts the card being tracked. After that it corrects it —
 * interest, a fee or a purchase never entered all move the real balance without
 * anything in Finly to show for it, and re-anchoring is the honest fix.
 * An empty field means zero: a card paid off in full owes nothing.
 */
export function CardOwedSheet({
  isOpen,
  onOpenChange,
  cardName,
  isAdjusting,
  isSubmitting = false,
  errorMessage = null,
  onSave,
}: CardOwedSheetProps) {
  const [entry, setEntry] = useState(EMPTY_ENTRY);

  /* Empty on every open, including after a save closed it from the screen. */
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setEntry(EMPTY_ENTRY);
  }

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={isAdjusting ? 'Adjust balance' : 'Track what you owe'}
      size="62%"
      keyboardBehavior="extend">
      <Typography className="type-body-sm text-muted">
        {isAdjusting
          ? `Enter what ${cardName} owes today, from its app or statement. It replaces the figure here and counts on from now.`
          : `Enter what ${cardName} owes today, from its app or statement. From now on, spending on the card adds to it and payments bring it down.`}
      </Typography>

      <View className="items-center gap-1">
        <Typography className="type-caption text-muted">Owed today</Typography>
        <AmountInput value={entry} onChangeValue={setEntry} accessibilityLabel="Owed today" />
        <Typography className="type-caption text-muted">Leave it empty if nothing is owed.</Typography>
      </View>

      {errorMessage !== null && (
        <Typography accessibilityRole="alert" className="type-caption text-danger">
          {errorMessage}
        </Typography>
      )}

      <Button
        label={isSubmitting ? 'Saving…' : isAdjusting ? 'Save balance' : 'Start tracking'}
        isDisabled={isSubmitting}
        onPress={() => onSave(entryToMinor(entry))}
      />
    </Sheet>
  );
}
