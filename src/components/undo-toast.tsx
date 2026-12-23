import { Typography } from 'heroui-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

export type UndoToastProps = {
  message: string;
  /** Called when the window closes without the user undoing. */
  onExpire: () => void;
  onUndo: () => void;
  /** How long the offer stands. */
  durationMs?: number;
  /** What the button says to a screen reader. */
  accessibilityLabel?: string;
};

const DEFAULT_DURATION = 6000;

/**
 * The offer to take a deletion back.
 *
 * Soft delete is what makes this nearly free — the row is still there, so undo
 * is a single flag flip rather than a re-insert with a new id that would break
 * every reference to it.
 *
 * The toast is deliberately not a confirmation dialog. Deleting one expense is
 * not worth a modal, and a dialog before every delete is worse than an undo
 * after the rare wrong one.
 */
export function UndoToast({
  message,
  onExpire,
  onUndo,
  durationMs = DEFAULT_DURATION,
  accessibilityLabel = 'Undo delete',
}: UndoToastProps) {
  useEffect(() => {
    const timer = setTimeout(onExpire, durationMs);
    return () => clearTimeout(timer);
    // Re-arms whenever the message changes, so a second delete during the first
    // window gets its own full window rather than inheriting the remainder.
  }, [message, durationMs, onExpire]);

  return (
    <View
      accessibilityRole="alert"
      className="mx-5 mb-4 min-h-14 flex-row items-center gap-3 rounded-[20px] bg-hero py-1 pr-2 pl-5">
      <Typography type="body" className="flex-1 text-hero-foreground" numberOfLines={2}>
        {message}
      </Typography>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onUndo}
        className="min-h-12 justify-center px-3.5 active:opacity-60">
        <Typography className="type-button text-hero-amber-text">Undo</Typography>
      </Pressable>
    </View>
  );
}
