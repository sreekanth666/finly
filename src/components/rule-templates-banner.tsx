import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';

import { Icon } from './icon';
import { IconButton } from './icon-button';
import { LayoutTemplate, X } from './icons';

export type RuleTemplatesBannerProps = {
  /** Templates not yet among the user's rules. */
  availableCount: number;
  onOpen: () => void;
  onDismiss: () => void;
};

/**
 * The way into rule templates, at the top of the Rules list.
 *
 * Filled with the accent on purpose. Everything else on this screen is a plain
 * card, and a way in that looks like one more of them is a way in nobody
 * finds — the point of templates is to be seen by someone who doesn't know
 * yet what a rule should look like. Once closed, a plain "Templates" button
 * beside "New" takes over, so dismissing it never loses them.
 */
export function RuleTemplatesBanner({ availableCount, onOpen, onDismiss }: RuleTemplatesBannerProps) {
  const count =
    availableCount === 1 ? '1 ready-made rule' : `${availableCount} ready-made rules`;

  return (
    <View className="flex-row items-start gap-1 rounded-3xl bg-accent pr-1">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Start from a template. ${count}.`}
        onPress={onOpen}
        className="flex-1 flex-row items-center gap-3 py-4 pl-5 active:opacity-80">
        <Icon icon={LayoutTemplate} color="accent-foreground" size={22} />

        <View className="flex-1">
          <Typography type="body" weight="semibold" className="text-accent-foreground">
            Start from a template
          </Typography>
          <Typography className="type-caption text-accent-foreground">
            {`${count} for Swiggy, Uber, Amazon, Starbucks and more — see how each one is built.`}
          </Typography>
        </View>
      </Pressable>

      {/* Its own target, so closing the banner never also opens the sheet. */}
      <IconButton
        icon={X}
        label="Hide templates banner"
        color="accent-foreground"
        size={20}
        onPress={onDismiss}
      />
    </View>
  );
}
