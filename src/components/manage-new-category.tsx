import { Typography } from 'heroui-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from './button';
import { Icon } from './icon';
import { IconButton } from './icon-button';
import { IconPicker } from './icon-picker';
import { FALLBACK_ICON_NAME, iconFor } from './icon-registry';
import { CARD } from './shapes';
import { TextField } from './text-field';
import { Plus, X } from '@/components/icons';

import { iconLabel, suggestIcon, type CategoryIconName } from '@/domain/category-icons';
import { useCreateCategory } from '@/features/catalog/hooks';

/** The gap, the "Add category" button and the card's edge, all below the field. */
export const ADD_BUTTON_CLEARANCE = 84;

/** The "New category" button, and the name-and-icon form it opens. */
export function ManageNewCategory() {
  const create = useCreateCategory();
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  /* Null until the user taps an icon: until then the name suggests one. */
  const [pickedIcon, setPickedIcon] = useState<CategoryIconName | null>(null);
  /* The grid stays out of the way until the icon beside the name is tapped. */
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  /* A name that is already taken adds nothing, which would look like a press
     that did nothing — so say what happened instead. */
  const [notice, setNotice] = useState<string | null>(null);
  const icon = pickedIcon ?? suggestIcon(name) ?? FALLBACK_ICON_NAME;
  const canAdd = name.trim().length > 0 && !create.isPending;

  const close = () => {
    setIsOpen(false);
    setName('');
    setPickedIcon(null);
    setIsPickerOpen(false);
    setNotice(null);
    create.reset();
  };

  const submit = async () => {
    if (!canAdd) return;
    const added = name.trim();
    const outcome = await create.run(added, icon);
    if (!outcome.ok) return;

    setName('');
    setPickedIcon(null);
    setIsPickerOpen(false);
    setNotice(
      outcome.value.outcome === 'existing'
        ? `“${added}” is already in your list.`
        : outcome.value.outcome === 'restored'
          ? `“${added}” was archived, so it’s been restored.`
          : null,
    );
  };

  if (!isOpen) {
    return <Button label="New category" icon={Plus} tone="secondary" onPress={() => setIsOpen(true)} />;
  }

  return (
    <View className={`gap-3 p-4 ${CARD}`}>
      <View className="flex-row items-center justify-between gap-2">
        <Typography accessibilityRole="header" className="type-heading flex-1">
          New category
        </Typography>
        <IconButton icon={X} label="Close new category" color="muted" onPress={close} />
      </View>

      <View className="flex-row items-center gap-2">
        {/* Shows what will be saved, and opens the grid to change it. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Icon: ${iconLabel(icon)}. Change`}
          accessibilityState={{ expanded: isPickerOpen }}
          onPress={() => setIsPickerOpen((open) => !open)}
          className={`size-[52px] items-center justify-center rounded-[18px] active:opacity-60 ${isPickerOpen ? 'bg-accent' : 'bg-surface-secondary'}`}>
          <Icon icon={iconFor(icon)} color={isPickerOpen ? 'accent-foreground' : 'link'} size={22} />
        </Pressable>
        {/* The form opens under a long list: focusing the field scrolls it
            into view, and its button with it: see ADD_BUTTON_CLEARANCE. */}
        <TextField
          autoFocus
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
        <IconPicker
          value={icon}
          onChange={(next) => {
            setPickedIcon(next);
            setIsPickerOpen(false);
          }}
        />
      )}

      {create.errorMessage !== null && (
        <Typography accessibilityRole="alert" className="type-body-sm text-danger">
          {create.errorMessage}
        </Typography>
      )}

      <Button label="Add category" icon={Plus} isDisabled={!canAdd} onPress={() => void submit()} />

      {notice !== null && (
        <Typography accessibilityRole="alert" className="type-body-sm text-muted">
          {notice}
        </Typography>
      )}
    </View>
  );
}
