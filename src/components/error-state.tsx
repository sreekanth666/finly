import { Typography } from 'heroui-native';
import { RotateCw, TriangleAlert } from '@/components/icons';
import { View } from 'react-native';

import { Button } from './button';
import { StateMessage } from './empty-state';

import { RepositoryError } from '@/db/errors';

export type ErrorStateProps = {
  error: Error;
  onRetry?: () => void;
};

/**
 * What a screen shows when a query fails.
 *
 * A `RepositoryError` was raised deliberately and carries a sentence written for
 * the user; anything else is a surprise, and saying so plainly beats showing
 * them a stack trace or, worse, an empty list that looks like they have no data.
 */
export function ErrorState({ error, onRetry }: ErrorStateProps) {
  const message =
    error instanceof RepositoryError
      ? error.userMessage
      : 'Something went wrong reading your data.';

  return (
    <View className="px-8 py-16">
      <StateMessage icon={TriangleAlert} tone="danger" title="That didn’t load" description={message}>
        <Typography className="type-caption text-center text-muted">{error.message}</Typography>
        {onRetry && (
          <View className="pt-3">
            <Button label="Try again" icon={RotateCw} tone="secondary" size="sm" onPress={onRetry} />
          </View>
        )}
      </StateMessage>
    </View>
  );
}
