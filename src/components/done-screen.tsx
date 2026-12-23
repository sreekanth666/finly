import { Check } from '@/components/icons';
import { ScrollView, View } from 'react-native';

import { Button } from './button';
import { StateMessage } from './empty-state';
import { SafeAreaView } from './safe-area-view';

export type DoneScreenProps = {
  title: string;
  /** What was done, in one sentence. */
  text: string;
  /** Omit when the action cannot be taken back. */
  onUndo?: () => void;
  /** The way onward, as the main button. */
  action?: { label: string; onPress: () => void };
};

/**
 * The finished state of a task: tick, what happened, undo, what's next. It fills
 * its parent, so render it in place of the screen's content.
 */
export function DoneScreen({ title, text, onUndo, action }: DoneScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <ScrollView contentContainerClassName="grow justify-center px-8 py-8">
        <View accessibilityLiveRegion="polite">
          <StateMessage icon={Check} title={title} description={text}>
            {onUndo !== undefined && <Button label="Undo" tone="text" onPress={onUndo} />}
            {action !== undefined && (
              <View className="self-stretch pt-3">
                <Button label={action.label} onPress={action.onPress} />
              </View>
            )}
          </StateMessage>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
