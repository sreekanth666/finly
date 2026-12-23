import { Typography } from 'heroui-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';

import { Icon } from './icon';
import { Ellipsis, type LucideIcon } from '@/components/icons';

export type ManageItem = {
  id: string;
  name: string;
  subtitle?: string;
  icon: LucideIcon;
};

/* The narrowest an action may be at the default text size. Scaled with the
   system font, so the four wrap onto a second line instead of clipping. */
const ACTION_WIDTH = 56;

function Action({
  label,
  accessibilityLabel,
  onPress,
  isDisabled = false,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  isDisabled?: boolean;
}) {
  const { fontScale } = useWindowDimensions();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={{ minWidth: ACTION_WIDTH * fontScale }}
      className={`min-h-12 flex-1 items-center justify-center rounded-[16px] py-1 active:opacity-60 ${isDisabled ? 'bg-surface-tertiary' : 'bg-surface-secondary'}`}>
      <Typography
        type="body-sm"
        weight="semibold"
        className={isDisabled ? 'text-muted' : 'text-link'}>
        {label}
      </Typography>
    </Pressable>
  );
}

/**
 * The inline name editor.
 *
 * The text is held here and written on blur or when the field goes away, never
 * per keystroke: a write refetches the list this field belongs to, which would
 * replace the value under the caret and drop characters. Writing on unmount as
 * well covers the exits that never blur it — the back button, or the row's own
 * buttons.
 */
function RenameField({
  name,
  onCommit,
  onDone,
}: {
  name: string;
  onCommit: (name: string) => void;
  onDone: () => void;
}) {
  const [text, setText] = useState(name);
  const latest = useRef(name);
  const saved = useRef(name);
  const commitRef = useRef(() => {});

  const commit = () => {
    const next = latest.current.trim();
    if (next.length === 0 || next === saved.current) return;
    saved.current = next;
    onCommit(next);
  };

  useEffect(() => {
    commitRef.current = commit;
  });
  useEffect(() => () => commitRef.current(), []);

  return (
    <TextInput
      autoFocus
      value={text}
      onChangeText={(value) => {
        latest.current = value;
        setText(value);
      }}
      onBlur={commit}
      onSubmitEditing={onDone}
      returnKeyType="done"
      accessibilityLabel={`Rename ${name}`}
      placeholderTextColorClassName="accent-muted"
      selectionColorClassName="accent-accent"
      cursorColorClassName="accent-accent"
      className="type-body min-h-12 min-w-0 flex-1 rounded-[16px] border border-field-border bg-field-background px-3.5 py-1 text-foreground"
    />
  );
}

export type ManageRowProps = {
  item: ManageItem;
  isOpen: boolean;
  isEditing: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** A tap on the name: opens the full editor, or starts renaming. */
  onPressName: () => void;
  pressHint: string;
  onToggle: () => void;
  onToggleRename: () => void;
  onRename: (name: string) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onArchive: () => void;
};

/** Icon, name and an ellipsis that unfolds the row's four actions beneath it. */
export function ManageRow({
  item,
  isOpen,
  isEditing,
  canMoveUp,
  canMoveDown,
  onPressName,
  pressHint,
  onToggle,
  onToggleRename,
  onRename,
  onMoveUp,
  onMoveDown,
  onArchive,
}: ManageRowProps) {
  const { name, subtitle, icon } = item;

  return (
    <View>
      <View className="min-h-14 flex-row items-center gap-3.5">
        <Icon icon={icon} color="link" size={22} />

        {isEditing ? (
          <RenameField name={name} onCommit={onRename} onDone={onToggleRename} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityHint={pressHint}
            onPress={onPressName}
            className="min-h-14 flex-1 justify-center py-1 active:opacity-60">
            <Typography type="body" weight="medium" numberOfLines={2}>
              {name}
            </Typography>
            {subtitle !== undefined && (
              <Typography className="type-caption text-muted" numberOfLines={2}>
                {subtitle}
              </Typography>
            )}
          </Pressable>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Options for ${name}`}
          accessibilityState={{ expanded: isOpen }}
          onPress={onToggle}
          className="size-12 items-center justify-center rounded-full active:opacity-60">
          <Icon icon={Ellipsis} color="muted" size={24} strokeWidth={3} />
        </Pressable>
      </View>

      {isOpen && (
        <View className="flex-row flex-wrap gap-1.5 pr-2.5 pb-3">
          <Action label="Rename" accessibilityLabel={`Rename ${name}`} onPress={onToggleRename} />
          <Action
            label="Up"
            accessibilityLabel={`Move ${name} up`}
            isDisabled={!canMoveUp}
            onPress={onMoveUp}
          />
          <Action
            label="Down"
            accessibilityLabel={`Move ${name} down`}
            isDisabled={!canMoveDown}
            onPress={onMoveDown}
          />
          <Action label="Archive" accessibilityLabel={`Archive ${name}`} onPress={onArchive} />
        </View>
      )}
    </View>
  );
}
