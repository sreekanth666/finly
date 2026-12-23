import { Typography, useBottomSheetAwareHandlers } from 'heroui-native';
import { Plus } from '@/components/icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from './button';
import { Icon } from './icon';
import { IconPicker, type IconPickerProps } from './icon-picker';
import { FALLBACK_ICON_NAME, iconFor } from './icon-registry';
import { Sheet } from './sheet';
import { TextField } from './text-field';

import { iconLabel, suggestIcon, type CategoryIconName } from '@/domain/category-icons';
import { useCreateCategory } from '@/features/catalog/hooks';

export type NewCategorySheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /**
   * The category to select — new, or the existing one the name already named.
   * `made` is what was asked for, for a caller that cannot wait for the query.
   */
  onCreated: (id: string, made: { name: string; icon: string }) => void;
  /** What was already typed while looking for it. */
  initialName?: string;
};

/** Spelled out per state so the CSS compiler sees both. */
const ICON_BUTTON = {
  closed: 'size-[52px] items-center justify-center rounded-[18px] bg-surface-secondary active:opacity-60',
  open: 'size-[52px] items-center justify-center rounded-[18px] bg-accent active:opacity-60',
} as const;

/** The icon grid, split out for the same reason: its search field is a sheet input. */
function SheetIconPicker(props: Omit<IconPickerProps, 'onSearchFocus' | 'onSearchBlur'>) {
  const { onFocus, onBlur } = useBottomSheetAwareHandlers();

  return <IconPicker {...props} onSearchFocus={onFocus} onSearchBlur={onBlur} />;
}

type FieldsProps = Pick<NewCategorySheetProps, 'onOpenChange' | 'onCreated' | 'initialName'> & {
  isPickerOpen: boolean;
  onPickerOpenChange: (isOpen: boolean) => void;
};

/* Mounted by the sheet on open and dropped after it closes, so the name, the
   picked icon and any error start fresh each time. */
function Fields({
  onOpenChange,
  onCreated,
  initialName = '',
  isPickerOpen,
  onPickerOpenChange,
}: FieldsProps) {
  const create = useCreateCategory();
  const [name, setName] = useState(initialName);
  /* Null until the user taps an icon: until then the name suggests one, and
     keeps suggesting as it is typed. */
  const [pickedIcon, setPickedIcon] = useState<CategoryIconName | null>(null);

  const suggestedIcon = suggestIcon(name);
  const icon = pickedIcon ?? suggestedIcon ?? FALLBACK_ICON_NAME;

  const canAdd = name.trim().length > 0 && !create.isPending;

  const submit = async () => {
    if (!canAdd) return;
    const outcome = await create.run(name.trim(), icon);
    if (!outcome.ok) return;

    onCreated(outcome.value.id, { name: name.trim(), icon });
    onOpenChange(false);
  };

  return (
    <>
      <View className="flex-row items-center gap-2">
        {/* Shows what will be saved, and opens the grid to change it. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Icon: ${iconLabel(icon)}. Change`}
          accessibilityState={{ expanded: isPickerOpen }}
          onPress={() => onPickerOpenChange(!isPickerOpen)}
          className={isPickerOpen ? ICON_BUTTON.open : ICON_BUTTON.closed}>
          <Icon
            icon={iconFor(icon)}
            color={isPickerOpen ? 'accent-foreground' : 'soft-foreground'}
            size={22}
          />
        </Pressable>
        <TextField
          containerClassName="flex-1"
          placeholder="Pets, Travel, Gifts…"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          accessibilityLabel="New category name"
        />
      </View>

      {isPickerOpen && (
        <SheetIconPicker
          value={icon}
          onChange={(next) => {
            setPickedIcon(next);
            onPickerOpenChange(false);
          }}
        />
      )}

      {create.errorMessage !== null && (
        <Typography accessibilityRole="alert" className="type-caption text-danger">
          {create.errorMessage}
        </Typography>
      )}

      <Button
        label={create.isPending ? 'Adding…' : 'Add category'}
        icon={Plus}
        isDisabled={!canAdd}
        onPress={() => void submit()}
      />
    </>
  );
}

/**
 * A category, made without leaving the form that needed it.
 *
 * The expense and rule forms are modal routes holding their drafts in local
 * state, so going to Settings → Categories and back risked the draft and
 * always cost the flow. A sheet over the form never navigates: the form stays
 * mounted underneath with everything in it, and the new category arrives in
 * its picker through the live query like any other write.
 *
 * Same two choices as Settings, name and icon, through the same hook — so a
 * name that already exists selects that category rather than duplicating it.
 */
export function NewCategorySheet({
  isOpen,
  onOpenChange,
  onCreated,
  initialName,
}: NewCategorySheetProps) {
  /* The grid stays out of the way until the icon beside the name is tapped.
     Held here because it sets the sheet's height. */
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const change = (open: boolean) => {
    onOpenChange(open);
    if (!open) setIsPickerOpen(false);
  };

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={change}
      title="New category"
      subtitle="It’s selected for you once it’s added. Rename, reorder or archive it later in Settings."
      size={isPickerOpen ? '80%' : '50%'}>
      <Fields
        onOpenChange={change}
        onCreated={onCreated}
        initialName={initialName}
        isPickerOpen={isPickerOpen}
        onPickerOpenChange={setIsPickerOpen}
      />
    </Sheet>
  );
}
