import { Typography } from 'heroui-native';
import { useMemo, useState } from 'react';
import { Pressable, View, type TextInputProps } from 'react-native';

import { Icon } from './icon';
import { iconFor } from './icon-registry';
import { SearchField } from './search-field';

import { iconLabel, searchIcons, type CategoryIconName } from '@/domain/category-icons';

/** Spelled out per state so the CSS compiler sees both. */
const TILE = {
  selected: 'size-12 items-center justify-center rounded-[16px] bg-accent',
  idle: 'size-12 items-center justify-center rounded-[16px] bg-surface-secondary',
} as const;

/** The tile's 48pt plus the least room a column may have around it. */
const MIN_CELL = 52;

export type IconPickerProps = {
  value: CategoryIconName;
  onChange: (name: CategoryIconName) => void;
  /**
   * Inside a bottom sheet the search field has to tell the sheet about the
   * keyboard, and `useBottomSheetAwareHandlers` only works from inside
   * `BottomSheet.Content` — so the caller that is inside it passes them in.
   */
  onSearchFocus?: TextInputProps['onFocus'];
  onSearchBlur?: TextInputProps['onBlur'];
};

/**
 * Every icon a category may have, as a grid of bare glyphs, with a search over
 * their names and the words people use for them ("rent", "cab", "netflix").
 * Callers show it only on request — it opens from the icon beside the name.
 *
 * The chosen icon stays in the grid whatever the search says, so narrowing it
 * never makes the current choice look like it has gone.
 */
export function IconPicker({
  value,
  onChange,
  onSearchFocus,
  onSearchBlur,
}: IconPickerProps) {
  const [query, setQuery] = useState('');
  /* Measured rather than a fractional class: the column count comes from the
     room there is, and each cell is an exact share of it, so the last column
     ends at the edge on every screen instead of leaving a gap beside it. */
  const [gridWidth, setGridWidth] = useState(0);
  const columns = Math.max(1, Math.floor(gridWidth / MIN_CELL));
  const cellWidth = gridWidth / columns;

  const matches = useMemo(() => searchIcons(query), [query]);
  const shown = matches.includes(value) ? matches : [value, ...matches];

  return (
    <View className="gap-3">
      <SearchField
        placeholder="Search icons — rent, cab, netflix…"
        value={query}
        onChangeText={setQuery}
        onFocus={onSearchFocus}
        onBlur={onSearchBlur}
        autoCapitalize="none"
        accessibilityLabel="Search icons"
      />

      <View
        accessibilityRole="radiogroup"
        onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}
        className="flex-row flex-wrap">
        {gridWidth > 0 && shown.map((name) => {
          const isSelected = name === value;

          /* Glyphs only on screen; the label is still what a screen reader says. */
          return (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={iconLabel(name)}
              onPress={() => onChange(name)}
              style={{ width: cellWidth }}
              className="items-center py-1 active:opacity-60">
              <View className={isSelected ? TILE.selected : TILE.idle}>
                <Icon
                  icon={iconFor(name)}
                  color={isSelected ? 'accent-foreground' : 'link'}
                  size={22}
                />
              </View>
            </Pressable>
          );
        })}
      </View>

      {matches.length === 0 && (
        <Typography className="type-caption text-muted">
          {`No icon matches “${query.trim()}”.`}
        </Typography>
      )}
    </View>
  );
}
