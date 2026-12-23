import { View } from 'react-native';

/**
 * Class strings are spelled out per tone so the CSS compiler can see every
 * utility this component can render. `hero` is the white bar on a hero card.
 */
const FILLS = {
  accent: { track: 'bg-surface-tertiary', fill: 'bg-accent' },
  warning: { track: 'bg-surface-tertiary', fill: 'bg-hero-amber' },
  danger: { track: 'bg-surface-tertiary', fill: 'bg-danger' },
  hero: { track: 'bg-hero-track', fill: 'bg-hero-foreground' },
} as const;

export type MeterTone = keyof typeof FILLS;

export type MeterProps = {
  /** Share of the track that is filled, 0–1. */
  progress: number;
  tone?: MeterTone;
  /** Omit only when an ancestor already labels the bar, as the card list does. */
  accessibilityLabel?: string;
};

/**
 * A single ratio against a limit. A meter rather than a chart — one number
 * against one ceiling doesn't need axes, and a one-bar bar chart would be
 * more chrome than data.
 */
export function Meter({ progress, tone = 'accent', accessibilityLabel }: MeterProps) {
  const filled = Math.min(Math.max(progress, 0), 1);

  return (
    <View
      className={`h-2 overflow-hidden rounded-full ${FILLS[tone].track}`}
      accessible={accessibilityLabel !== undefined}
      accessibilityRole={accessibilityLabel === undefined ? undefined : 'progressbar'}
      accessibilityValue={
        accessibilityLabel === undefined
          ? undefined
          : { min: 0, max: 100, now: Math.round(filled * 100) }
      }
      accessibilityLabel={accessibilityLabel}>
      <View className={`h-full rounded-full ${FILLS[tone].fill}`} style={{ width: `${filled * 100}%` }} />
    </View>
  );
}
