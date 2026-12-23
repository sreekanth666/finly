import { View } from 'react-native';

import { Button } from './button';
import { StateMessage } from './empty-state';

import { BellOff, Check } from '@/components/icons';

export type InboxEmptyProps = {
  /** The switch in Finly. */
  isEnabled: boolean;
  /** Notification access, granted in system settings. */
  isGranted: boolean;
  onSetUp: () => void;
};

/** Nothing waiting. "New payments show up by themselves" is said only when they will. */
export function InboxEmpty({ isEnabled, isGranted, onSetUp }: InboxEmptyProps) {
  const isOn = isEnabled && isGranted;

  return (
    <View className="px-3 pt-[78px] pb-[70px]">
      <StateMessage
        icon={isOn ? Check : BellOff}
        title={isOn ? 'All caught up' : isEnabled ? 'Notification access is off' : 'Detection is off'}
        description={
          isOn
            ? 'New payments show up here by themselves.'
            : isEnabled
              ? 'Finly can’t read new payment alerts until it has access. You can still paste a message.'
              : 'Turn on transaction detection to have payments waiting here, or paste a payment message yourself.'
        }>
        {!isOn && (
          <View className="pt-3">
            <Button
              label={isEnabled ? 'Open detection settings' : 'Set up detection'}
              tone="secondary"
              size="sm"
              onPress={onSetUp}
            />
          </View>
        )}
      </StateMessage>
    </View>
  );
}
