import { Typography } from 'heroui-native';
import { Plus } from '@/components/icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from './button';
import { Icon } from './icon';
import { iconFor } from './icon-registry';
import { Sheet } from './sheet';
import { TextField } from './text-field';

export type CategorySheetItem = { id: string; name: string; icon: string | null };

export type CategorySheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  categories: readonly CategorySheetItem[];
  selectedId: string | null;
  /** The sheet closes itself after this. */
  onSelect: (id: string) => void;
  /**
   * Adds the button at the foot. `name` is the search text when it names no
   * existing category, else ''. The sheet closes first, so the caller can open
   * `NewCategorySheet` or create straight away.
   */
  onCreate?: (name: string) => void;
  title?: string;
};

/* The content holds the search, so it starts empty at every open. */
function CategoryList({
  categories,
  selectedId,
  onSelect,
  onCreate,
}: Pick<CategorySheetProps, 'categories' | 'selectedId' | 'onSelect' | 'onCreate'>) {
  const [query, setQuery] = useState('');
  const trimmed = query.trim();
  const needle = trimmed.toLowerCase();

  const matches = categories.filter((category) => category.name.toLowerCase().includes(needle));
  const isNewName =
    trimmed !== '' && !categories.some((category) => category.name.toLowerCase() === needle);

  const rows = Array.from({ length: Math.ceil(matches.length / 2) }, (_, row) =>
    matches.slice(row * 2, row * 2 + 2),
  );

  return (
    <>
      <TextField
        value={query}
        onChangeText={setQuery}
        placeholder={onCreate === undefined ? 'Search' : 'Search or type a new one'}
        autoCorrect={false}
      />

      {/* Its own box for the 8 between rows; none when empty, or the sheet's
          gap would be drawn twice. */}
      {rows.length > 0 && (
        <View className="gap-2">
          {rows.map((pair) => (
            <View key={pair[0]!.id} className="flex-row gap-2">
              {pair.map((category) => {
                const isSelected = category.id === selectedId;
                return (
                  <Pressable
                    key={category.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => onSelect(category.id)}
                    className={`min-h-[52px] flex-1 flex-row items-center gap-3 rounded-[18px] px-3.5 py-2 active:opacity-60 ${isSelected ? 'bg-accent' : 'bg-surface'}`}>
                    <Icon
                      icon={iconFor(category.icon)}
                      color={isSelected ? 'accent-foreground' : 'foreground'}
                      size={22}
                    />
                    <Typography
                      type="body"
                      weight="semibold"
                      className={`flex-1 ${isSelected ? 'text-accent-foreground' : 'text-foreground'}`}
                      numberOfLines={2}>
                      {category.name}
                    </Typography>
                  </Pressable>
                );
              })}
              {/* Padded as a tile is: flex-1 shares only what is left over the
                  padding, so a bare filler would leave the lone tile wider. */}
              {pair.length === 1 && <View className="flex-1 px-3.5" />}
            </View>
          ))}
        </View>
      )}

      {matches.length === 0 && trimmed !== '' && (
        <Typography className="type-body-sm text-center text-muted">
          {`No category matches “${trimmed}”.`}
        </Typography>
      )}

      {onCreate !== undefined && (
        <Button
          tone="secondary"
          icon={Plus}
          label={isNewName ? `Create “${trimmed}”` : 'New category'}
          onPress={() => onCreate(isNewName ? trimmed : '')}
        />
      )}
    </>
  );
}

/** Choose a category: search, a two-column grid, and a way to make one. */
export function CategorySheet({
  isOpen,
  onOpenChange,
  categories,
  selectedId,
  onSelect,
  onCreate,
  title = 'Category',
}: CategorySheetProps) {
  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={title}
      size="80%"
      keyboardBehavior="extend">
      <CategoryList
        categories={categories}
        selectedId={selectedId}
        onSelect={(id) => {
          onSelect(id);
          onOpenChange(false);
        }}
        onCreate={
          onCreate === undefined
            ? undefined
            : (name) => {
                onOpenChange(false);
                onCreate(name);
              }
        }
      />
    </Sheet>
  );
}
