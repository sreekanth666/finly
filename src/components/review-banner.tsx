import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';

import { formatMinor, speakMinor } from '@/domain/money';
import { useReviewSummary } from '@/features/capture/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';

/**
 * Detected payments waiting to be checked, on Home, only while there are some
 * (D17). The budget is only as right as what was logged, and a payment sitting
 * in the inbox is one the hero card does not know about yet.
 */
export function ReviewBanner() {
  const navigate = useNavigateOnce();
  const summary = useReviewSummary();
  const count = summary.data?.count ?? 0;
  if (count === 0) return null;

  /* Zero when no amount could be read, or all are in another currency. */
  const total = summary.data?.totalMinor;
  const label = count === 1 ? '1 expense detected' : `${count} expenses detected`;
  const spoken = total ? `${label}, ${speakMinor(total)} ready to check` : label;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${spoken}. Open the review inbox`}
      onPress={() => navigate('/inbox')}
      className="flex-row items-center justify-between gap-3 rounded-3xl bg-amber py-3.5 pr-3.5 pl-5 active:opacity-80">
      <View className="flex-1">
        <Typography className="type-heading-card text-amber-foreground">{label}</Typography>
        {total ? (
          <Typography className="type-body-sm text-amber-foreground">
            {`${formatMinor(total, { showFraction: total < 100 })} ready to check`}
          </Typography>
        ) : null}
      </View>
      {/* Drawn as a button, but the whole card is the one that is pressed. */}
      <View className="min-h-12 justify-center rounded-3xl bg-amber-foreground px-5">
        <Typography className="type-button text-amber-button-foreground">Check</Typography>
      </View>
    </Pressable>
  );
}
