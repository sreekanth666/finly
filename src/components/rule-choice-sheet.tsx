import { Typography } from 'heroui-native';
import { Pressable } from 'react-native';

import { GroupCard } from './group-card';
import { Icon } from './icon';
import { Check } from './icons';
import { Sheet } from './sheet';

export type RuleChoiceSheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  options: readonly { id: string; label: string }[];
  selectedId: string | null;
  /** The sheet closes itself after this. */
  onSelect: (id: string) => void;
};

/** The two or three words one pill of the rule's sentence can be. */
export function RuleChoiceSheet({
  isOpen,
  onOpenChange,
  title,
  options,
  selectedId,
  onSelect,
}: RuleChoiceSheetProps) {
  return (
    <Sheet isOpen={isOpen} onOpenChange={onOpenChange} title={title} size="45%">
      <GroupCard>
        {options.map((option) => {
          const isSelected = option.id === selectedId;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => {
                onSelect(option.id);
                onOpenChange(false);
              }}
              className="min-h-[54px] flex-row items-center gap-3 py-2 active:opacity-60">
              <Typography type="body" weight="semibold" className="flex-1">
                {option.label}
              </Typography>
              {isSelected && <Icon icon={Check} color="link" size={24} strokeWidth={2.4} />}
            </Pressable>
          );
        })}
      </GroupCard>
    </Sheet>
  );
}
