import { Typography, useBottomSheetAwareHandlers } from 'heroui-native';
import type { Ref } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { FIELD } from './shapes';

export type TextFieldProps = TextInputProps & {
  /** Drawn above the field, and used as its accessibility label. */
  label?: string;
  helper?: string;
  /** Replaces the helper, in red. */
  error?: string | null;
  containerClassName?: string;
  ref?: Ref<TextInput>;
};

/**
 * The one text input: 52 high (120 when `multiline`), 18 radius, 1px border.
 *
 * Works inside a bottom sheet as it stands: the sheet-aware focus handlers are
 * no-ops anywhere else, so there is no separate variant to remember.
 */
export function TextField({
  label,
  helper,
  error,
  containerClassName = '',
  multiline = false,
  onFocus,
  onBlur,
  accessibilityLabel,
  className = '',
  ref,
  ...props
}: TextFieldProps) {
  const sheet = useBottomSheetAwareHandlers();
  const note = error || helper;

  return (
    <View className={`gap-1.5 ${containerClassName}`}>
      {label !== undefined && (
        <Typography type="body" weight="semibold" className="pl-1">
          {label}
        </Typography>
      )}
      <TextInput
        ref={ref}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        accessibilityLabel={accessibilityLabel ?? label ?? props.placeholder}
        placeholderTextColorClassName="accent-muted"
        selectionColorClassName="accent-accent"
        cursorColorClassName="accent-accent"
        onFocus={(event) => {
          sheet.onFocus(event);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          sheet.onBlur(event);
          onBlur?.(event);
        }}
        className={`px-[18px] ${multiline ? 'min-h-[120px] py-3.5' : 'min-h-[52px] py-2'} ${FIELD} ${className}`}
        {...props}
      />
      {!!note && (
        <Typography
          accessibilityRole={error ? 'alert' : undefined}
          className={`type-caption px-1 ${error ? 'text-danger' : 'text-muted'}`}>
          {note}
        </Typography>
      )}
    </View>
  );
}
