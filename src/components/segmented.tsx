import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';

/**
 * `screen` sits on the page: a white track, the choice filled with the accent
 * (the date control). `card` sits inside a card: a page-coloured track with a
 * raised white choice (the lists on Insights).
 */
const LOOKS = {
  screen: {
    track: 'bg-surface',
    chosen: 'bg-accent',
    chosenText: 'type-button text-accent-foreground',
    idleText: 'type-button text-foreground',
  },
  card: {
    track: 'bg-background',
    chosen: 'bg-surface',
    chosenText: 'type-button text-foreground',
    idleText: 'type-button text-muted',
  },
} as const;

export type SegmentedProps<Id extends string> = {
  /** Two to four. */
  options: readonly { id: Id; label: string }[];
  selectedId: Id | null;
  onSelect: (id: Id) => void;
  on?: keyof typeof LOOKS;
  accessibilityLabel?: string;
  /** Layout only. */
  className?: string;
};

export function Segmented<Id extends string>({
  options,
  selectedId,
  onSelect,
  on = 'screen',
  accessibilityLabel,
  className = '',
}: SegmentedProps<Id>) {
  const look = LOOKS[on];

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      className={`flex-row gap-1 rounded-[26px] p-1 ${look.track} ${className}`}>
      {options.map((option) => {
        const isChosen = option.id === selectedId;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected: isChosen }}
            onPress={() => onSelect(option.id)}
            className={`min-h-12 flex-1 items-center justify-center rounded-3xl px-2 py-1 active:opacity-60 ${isChosen ? look.chosen : ''}`}>
            <Typography
              className={`text-center ${isChosen ? look.chosenText : look.idleText}`}
              maxFontSizeMultiplier={1.4}
              numberOfLines={2}>
              {option.label}
            </Typography>
          </Pressable>
        );
      })}
    </View>
  );
}
