import { Typography, useBottomSheetAwareHandlers } from 'heroui-native';
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { TextInput, useWindowDimensions, View, type TextInputProps } from 'react-native';

import { acceptEntry } from '@/domain/amount-entry';
import { getActiveCurrency } from '@/domain/money';

/** Spelled out per state so the compiler sees both. */
const SYMBOL = {
  empty: 'type-figure text-muted',
  filled: 'type-figure text-foreground',
} as const;

/* The two figure sizes of the boards: Add, and Budget or Card. */
const FIGURE = { lg: 64, md: 60 } as const;
/* The widest digit of the figure font, in ems. A TextInput cannot shrink its
   own text to fit, so the size is worked out from the length. */
const DIGIT_EM = 0.55;
const MAX_SCALE = 1.2;

/* Android pads an EditText for its font's ascenders unless told not to, which
   pushes a figure this large off the symbol's baseline. */
const INPUT_STYLE = { includeFontPadding: false, textAlignVertical: 'center' } as const;

export type AmountInputProps = {
  /** The entry, as `acceptEntry` last left it. */
  value: string;
  onChangeValue: (entry: string) => void;
  accessibilityLabel: string;
  ref?: Ref<TextInput>;
  /** `lg` is 64, `md` is 60. */
  size?: keyof typeof FIGURE;
  /**
   * The width the figure may take, where the default (the window less 80) is
   * too generous — between the Budget stepper's buttons, say. Given rather than
   * measured: the field's width follows its text, so measuring it would feed
   * the size back into itself.
   */
  maxWidth?: number;
} & Pick<TextInputProps, 'autoFocus' | 'onFocus' | 'onBlur'>;

/**
 * The amount, typed on the system number pad.
 *
 * This replaced an in-app keypad that could only append. A pre-filled amount
 * there was dead until it had been backspaced away; here the whole value is
 * selected on focus, so the first key replaces it.
 *
 * The selecting is done in `onFocus`, not with `selectTextOnFocus`. On Android
 * that prop also selects everything once more, on the first layout pass after
 * focus (ReactEditText.onLayout). This field's width follows its text, so that
 * pass was the first key typed: "5000" became "8", the field narrowed, and the
 * "8" was selected — and the second key replaced it. Typing 6500 over a stored
 * budget saved 500.
 *
 * The field shows plain digits while typing. Regrouping "124050" into
 * "1,24,050" under the caret makes the caret jump on Android — grouping is for
 * everywhere the amount is read, not the one place it is written.
 *
 * A key `acceptEntry` turns down has already widened the native field, and
 * putting the old text back does not measure it again, which left the figure
 * off centre. Native moves the caret once the old text is back, so that event
 * changes a prop: any prop change has the field measured afresh.
 */
export function AmountInput({
  value,
  onChangeValue,
  accessibilityLabel,
  ref,
  autoFocus,
  onFocus,
  onBlur,
  size = 'lg',
  maxWidth,
}: AmountInputProps) {
  const symbol = getActiveCurrency().symbol;
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const sheet = useBottomSheetAwareHandlers();

  const chars = symbol.length + Math.max(value.length, 1);
  const scale = Math.min(fontScale, MAX_SCALE);
  const fontSize = Math.floor(
    Math.min(FIGURE[size], (maxWidth ?? windowWidth - 80) / (chars * DIGIT_EM * scale)),
  );
  const figure = { fontSize, lineHeight: Math.round(fontSize * 1.12) };

  /* Owned here so focusing can select through it, and handed on so a parent
     can still move focus into the field. */
  const inputRef = useRef<TextInput>(null);
  useImperativeHandle(ref, () => inputRef.current as TextInput, []);

  /* Whether the last key was turned down, in whole or in part. */
  const isCorrected = useRef(false);
  const [corrections, setCorrections] = useState(0);

  return (
    <View className="flex-row items-center justify-center">
      <Typography
        className={value.length > 0 ? SYMBOL.filled : SYMBOL.empty}
        style={figure}
        maxFontSizeMultiplier={MAX_SCALE}>
        {symbol}
      </Typography>
      <TextInput
        ref={inputRef}
        className="type-figure min-w-12 p-0 text-foreground"
        style={[INPUT_STYLE, figure]}
        maxFontSizeMultiplier={MAX_SCALE}
        value={value}
        nativeID={`amount-${corrections}`}
        onChangeText={(typed) => {
          const next = acceptEntry(value, typed);
          isCorrected.current = next !== typed;
          onChangeValue(next);
        }}
        onSelectionChange={() => {
          if (isCorrected.current) setCorrections((count) => count + 1);
        }}
        placeholder="0"
        placeholderTextColorClassName="accent-muted"
        selectionColorClassName="accent-accent"
        cursorColorClassName="accent-accent"
        keyboardType="decimal-pad"
        autoFocus={autoFocus}
        onFocus={(event) => {
          inputRef.current?.setSelection(0, value.length);
          sheet.onFocus(event);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          sheet.onBlur(event);
          onBlur?.(event);
        }}
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
}
