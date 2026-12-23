import { useBottomSheetAwareHandlers } from 'heroui-native';
import { Search, X } from '@/components/icons';
import type { Ref } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { Icon } from './icon';

export type SearchFieldProps = Omit<TextInputProps, 'value' | 'onChangeText'> & {
  value: string;
  onChangeText: (value: string) => void;
  ref?: Ref<TextInput>;
  /** Layout only. */
  className?: string;
};

/** The 52 pill with a magnifier and a clear button. Safe inside a sheet. */
export function SearchField({
  value,
  onChangeText,
  placeholder = 'Search',
  accessibilityLabel,
  onFocus,
  onBlur,
  ref,
  className = '',
  ...props
}: SearchFieldProps) {
  const sheet = useBottomSheetAwareHandlers();

  return (
    <View
      className={`min-h-[52px] flex-row items-center rounded-[26px] border border-field-border bg-field-background pl-[18px] ${className}`}>
      <Icon icon={Search} color="muted" size={20} />
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColorClassName="accent-muted"
        selectionColorClassName="accent-accent"
        cursorColorClassName="accent-accent"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={accessibilityLabel ?? placeholder}
        onFocus={(event) => {
          sheet.onFocus(event);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          sheet.onBlur(event);
          onBlur?.(event);
        }}
        className="type-field flex-1 py-2 pr-2 pl-2.5 text-foreground"
        {...props}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChangeText('')}
          className="size-12 items-center justify-center active:opacity-60">
          <Icon icon={X} color="muted" size={20} />
        </Pressable>
      ) : (
        <View className="w-3" />
      )}
    </View>
  );
}
