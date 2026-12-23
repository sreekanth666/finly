import { router, Stack } from 'expo-router';
import { Compass } from '@/components/icons';
import { ScrollView, View } from 'react-native';

import { Button } from '@/components/button';
import { StateMessage } from '@/components/empty-state';
import { SafeAreaView } from '@/components/safe-area-view';

/**
 * expo-router's catch-all, for a path that matches no route.
 *
 * Distinct from `components/not-found.tsx`, which is for a *record* that no
 * longer exists — a deleted expense reached from a stale screen. This one is for
 * a bad deep link or a typo'd route, and without it the user drops out of the
 * app's own chrome onto the framework's stock unmatched-route screen.
 */
export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Not found' }} />
      <SafeAreaView className="flex-1 bg-background">
        <ScrollView contentContainerClassName="grow justify-center px-8 py-8">
          <StateMessage
            icon={Compass}
            title="There is nothing here"
            description="That link does not point anywhere in Finly.">
            <View className="self-stretch pt-3">
              <Button label="Go to Home" onPress={() => router.replace('/')} />
            </View>
          </StateMessage>
        </ScrollView>
      </SafeAreaView>
    </>
  );
}
