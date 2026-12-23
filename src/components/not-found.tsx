import { router } from 'expo-router';
import { CircleQuestionMark } from '@/components/icons';
import { View } from 'react-native';

import { Button } from './button';
import { StateMessage } from './empty-state';
import { SafeAreaView } from './safe-area-view';

export type NotFoundProps = {
  title: string;
  description: string;
};

/**
 * A record that is not there.
 *
 * Four detail routes had a near-identical hand-rolled version of this. They also
 * had it as an early return *above* their hooks, which was safe only while the
 * lookup was a synchronous fixture read — the moment it became a query that
 * flips from null to a row, the hook count changed between renders. Every caller
 * now renders this from the bottom of the component, with all hooks above.
 */
export function NotFound({ title, description }: NotFoundProps) {
  return (
    <SafeAreaView className="flex-1 justify-center bg-background px-8">
      <StateMessage icon={CircleQuestionMark} title={title} description={description}>
        <View className="self-stretch pt-3">
          <Button label="Go back" tone="secondary" onPress={() => router.back()} />
        </View>
      </StateMessage>
    </SafeAreaView>
  );
}
