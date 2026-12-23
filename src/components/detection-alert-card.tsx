import { Typography } from 'heroui-native';
import { View } from 'react-native';

import { Button } from './button';

export type DetectionAlertCardProps = {
  title: string;
  body: string;
  action: { label: string; onPress: () => void };
};

/** The amber card: something is keeping alerts from Finly, and the one thing to do about it. */
export function DetectionAlertCard({ title, body, action }: DetectionAlertCardProps) {
  return (
    <View className="gap-3.5 rounded-3xl bg-amber px-5 pt-[18px] pb-5">
      <View>
        <Typography accessibilityRole="header" className="type-heading-card text-amber-foreground">
          {title}
        </Typography>
        <Typography type="body" className="text-amber-foreground">
          {body}
        </Typography>
      </View>
      <Button label={action.label} tone="amber" onPress={action.onPress} />
    </View>
  );
}
