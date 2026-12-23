import { Typography } from 'heroui-native';
import { RotateCw, TriangleAlert } from '@/components/icons';
import { Pressable, View } from 'react-native';

import { Icon } from './icon';

export type InlineErrorProps = {
  message?: string;
  onRetry?: () => void;
};

/**
 * A section that could not load, said out loud.
 *
 * The alternative — and what several screens did — is `?? []`, which renders the
 * section as empty. That reports a read failure as "you have no cards", which is
 * both wrong and unrecoverable, because nothing tells the user to try again.
 * Kept small so it can sit inside a section without taking the screen over; use
 * `ErrorState` when the whole screen has nothing to show.
 */
export function InlineError({
  message = "This couldn't be loaded.",
  onRetry,
}: InlineErrorProps) {
  return (
    <View className="min-h-14 flex-row items-center gap-3 rounded-3xl bg-surface py-1 pr-3 pl-5">
      <Icon icon={TriangleAlert} color="danger" size={20} />
      <Typography className="type-body-sm flex-1 text-muted">{message}</Typography>
      {onRetry && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try loading again"
          onPress={onRetry}
          className="min-h-12 flex-row items-center gap-1.5 px-2 active:opacity-60">
          <Icon icon={RotateCw} color="link" size={16} />
          <Typography className="type-button text-link">Retry</Typography>
        </Pressable>
      )}
    </View>
  );
}
