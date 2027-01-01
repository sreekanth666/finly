import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BottomSheet, Typography } from 'heroui-native';
import { X } from '@/components/icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './icon-button';
import { VERTICAL_ONLY_PAN } from './sheet-pan';

/* Padding is applied by the body below, where the safe area can be added. */
const BARE_CONTAINER = { style: { padding: 0, paddingBottom: 0 } } as const;
const AIR_BELOW = 24;

/* The pickers sit tighter than Filter and the month list do. */
const HEADER = { tight: 'px-5 pt-3.5 pb-3', roomy: 'px-5 pt-5 pb-[18px]' } as const;

export type SheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  /** A muted line under the title. */
  subtitle?: string;
  /** More air above the title and under it: Filter and the month list. */
  roomy?: boolean;
  /** A text button at the end of the title row: "Clear". */
  action?: { label: string; onPress: () => void };
  /** The X. Turn off where `action` takes its place. */
  showClose?: boolean;
  /** Icon buttons before the X. */
  headerTrailing?: ReactNode;
  /**
   * A snap height, and the content scrolls within it. `'auto'` sizes to the
   * content and does not scroll: only for a few fixed rows.
   */
  size?: `${number}%` | 'auto';
  /** `extend` suits a sheet with a search field at its top. */
  keyboardBehavior?: 'interactive' | 'extend';
  /**
   * Pinned under the scrolling content, and above the keyboard: the sheet's
   * main button.
   */
  footer?: ReactNode;
  /**
   * The children bring their own `SheetBody`. For a form whose state lives
   * inside the sheet, which could not otherwise hand its button to `footer`.
   */
  hasOwnBody?: boolean;
  children: ReactNode;
};

/**
 * A sheet's scrolling content and the button pinned under it. The sheet shortens
 * this by the keyboard's height, so the footer stays in reach while typing.
 */
export function SheetBody({
  footer,
  roomy = false,
  children,
}: Pick<SheetProps, 'footer' | 'roomy' | 'children'>) {
  const insets = useSafeAreaInsets();
  const isKeyboardUp = useKeyboardState((state) => state.isVisible);
  const bottom = insets.bottom + AIR_BELOW;

  return (
    <>
      <BottomSheetScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View
          className="gap-3 px-5"
          style={{ paddingBottom: footer === undefined ? bottom : roomy ? 14 : 12 }}>
          {children}
        </View>
      </BottomSheetScrollView>
      {footer !== undefined && (
        <View className="px-5 pt-1" style={{ paddingBottom: isKeyboardUp ? 12 : bottom }}>
          {footer}
        </View>
      )}
    </>
  );
}

/**
 * Every bottom sheet's frame.
 *
 * The sheet itself stays mounted for the life of its parent, because a sheet
 * mounted a frame before it is opened has not been laid out and drops the first
 * open. Its *content* mounts when it opens and stays until the closing
 * animation has finished, so hooks inside it run only while it is on screen and
 * its local state starts fresh every time.
 *
 * Inputs inside need no special handling: `TextField`, `SearchField` and
 * `AmountInput` are sheet-aware. Don't `autoFocus` one — opening dismisses the
 * keyboard.
 */
export function Sheet({
  isOpen,
  onOpenChange,
  title,
  subtitle,
  roomy = false,
  action,
  showClose = true,
  headerTrailing,
  size = '60%',
  keyboardBehavior = 'interactive',
  footer,
  hasOwnBody = false,
  children,
}: SheetProps) {
  const insets = useSafeAreaInsets();
  const isAuto = size === 'auto';

  const [isMounted, setIsMounted] = useState(isOpen);
  if (isOpen && !isMounted) setIsMounted(true);

  /* Read by the close callback, which the sheet may call from an older render. */
  const openRef = useRef(isOpen);
  useEffect(() => {
    /* Opening: a field on the screen behind would leave the keyboard over the
       sheet. Closing: one in the sheet would leave it over the screen. */
    if (isOpen || openRef.current) Keyboard.dismiss();
    openRef.current = isOpen;
  }, [isOpen]);

  const bottom = insets.bottom + AIR_BELOW;

  const header = (
    <View className={roomy ? HEADER.roomy : HEADER.tight}>
      <View className="min-h-12 flex-row items-center gap-1">
        <View className="flex-1">
          <BottomSheet.Title
            className="type-title-sheet text-foreground"
            numberOfLines={2}
            adjustsFontSizeToFit>
            {title}
          </BottomSheet.Title>
        </View>
        {headerTrailing}
        {action !== undefined && (
          <Pressable
            accessibilityRole="button"
            onPress={action.onPress}
            className="min-h-12 justify-center px-1 active:opacity-60">
            <Typography className="type-button text-link">{action.label}</Typography>
          </Pressable>
        )}
        {showClose && (
          <IconButton icon={X} label="Close" onPress={() => onOpenChange(false)} className="-mr-3" />
        )}
      </View>
      {/* Under the row, so the buttons stay level with the title however long
          this runs. Pulled up into the row's spare height below the title. */}
      {subtitle !== undefined && (
        <Typography className="type-body -mt-2 text-muted">{subtitle}</Typography>
      )}
    </View>
  );

  const body = isAuto ? (
    <View>
      {header}
      <View className="gap-3 px-5" style={{ paddingBottom: footer === undefined ? bottom : roomy ? 14 : 12 }}>
        {children}
      </View>
      {footer !== undefined && (
        <View className="px-5" style={{ paddingBottom: bottom }}>
          {footer}
        </View>
      )}
    </View>
  ) : (
    <View className="flex-1">
      {header}
      {hasOwnBody ? (
        children
      ) : (
        <SheetBody footer={footer} roomy={roomy}>
          {children}
        </SheetBody>
      )}
    </View>
  );

  return (
    /* The root renders a View of its own, which would otherwise take a share of
       the parent's gap. Out of flow, it takes nothing. */
    <BottomSheet className="absolute" isOpen={isOpen} onOpenChange={onOpenChange}>
      <BottomSheet.Portal>
        <BottomSheet.Overlay />
        <BottomSheet.Content
          {...(isAuto
            ? { enableDynamicSizing: true }
            : { enableDynamicSizing: false, snapPoints: [size] })}
          {...VERTICAL_ONLY_PAN}
          enableOverDrag={false}
          topInset={insets.top}
          handleComponent={null}
          keyboardBehavior={keyboardBehavior}
          keyboardBlurBehavior="restore"
          backgroundClassName="rounded-t-4xl border-t border-sheet-border"
          contentContainerClassName={isAuto ? undefined : 'h-full'}
          contentContainerProps={BARE_CONTAINER}
          onClose={() => {
            if (!openRef.current) setIsMounted(false);
          }}>
          {isMounted ? body : null}
        </BottomSheet.Content>
      </BottomSheet.Portal>
    </BottomSheet>
  );
}
