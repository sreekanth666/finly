import { router } from 'expo-router';
import { Typography } from 'heroui-native';
import { useCallback, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState } from './error-state';
import { FormScreen } from './form-screen';
import { Icon } from './icon';
import { IconButton } from './icon-button';
import { ManageRow, type ManageItem } from './manage-row';
import { SectionHeader } from './section-header';
import { CARD, DIVIDER } from './shapes';
import { UndoToast } from './undo-toast';
import { RotateCcw } from '@/components/icons';

import { isAtEdge, moveItem, type MoveDirection } from '@/domain/reorder';

export type ManageScreenProps = {
  title: string;
  /** In their saved order. Undefined while loading. */
  active: ManageItem[] | undefined;
  archived: ManageItem[];
  error: Error | null;
  onRetry: () => void;
  /** Opens an item's full editor. Without it a tap on the name renames. */
  onOpen?: (id: string) => void;
  onRename: (id: string, name: string) => void;
  /** Every id, active first, in the new order. */
  onReorder: (orderedIds: string[]) => void;
  /** Resolves to whether the write landed. */
  onSetArchived: (id: string, isArchived: boolean) => Promise<boolean>;
  /** Shown when nothing is active. */
  empty?: ReactNode;
  /** The add button or form under the card. */
  add?: ReactNode;
  /** Room the add form needs under its field, to keep its button in view. */
  focusClearance?: number;
  footnote: string;
  failure: string | null;
};

/* The card is padded 18 on the left and 8 on the right, for the menu button. */
const ROW_DIVIDER = `${DIVIDER} mr-2.5`;

/** The list behind Categories and Edit accounts: reorder, rename, archive. */
export function ManageScreen({
  title,
  active,
  archived,
  error,
  onRetry,
  onOpen,
  onRename,
  onReorder,
  onSetArchived,
  empty,
  add,
  focusClearance,
  footnote,
  failure,
}: ManageScreenProps) {
  const insets = useSafeAreaInsets();
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [gone, setGone] = useState<{ id: string; name: string } | null>(null);
  /* Stable, or the toast's timer would re-arm on every render. */
  const forget = useCallback(() => setGone(null), []);
  const rows = active ?? [];

  /* moveItem only reorders the array; the order has to be written back or it
     resets on the next read. */
  const move = (index: number, direction: MoveDirection) => {
    onReorder([...moveItem(rows, index, direction), ...archived].map((row) => row.id));
  };

  const archive = async ({ id, name }: ManageItem) => {
    setOpenId(null);
    setEditingId(null);
    if (await onSetArchived(id, true)) setGone({ id, name });
  };

  const restore = async (id: string) => {
    if ((await onSetArchived(id, false)) && gone?.id === id) setGone(null);
  };

  return (
    <View className="flex-1">
      <FormScreen
        title={title}
        onClose={() => router.back()}
        focusClearance={focusClearance}
        /* Deep bottom padding so the undo toast never covers the last row. */
        contentContainerClassName="gap-3.5 px-5 pt-3.5 pb-28">
        {error !== null ? (
          <ErrorState error={error} onRetry={onRetry} />
        ) : rows.length > 0 ? (
          <View className={`overflow-hidden pr-2 pl-[18px] ${CARD}`}>
            {rows.map((item, index) => (
              <View key={item.id}>
                {index > 0 && <View className={ROW_DIVIDER} />}
                <ManageRow
                  item={item}
                  isOpen={openId === item.id}
                  isEditing={editingId === item.id}
                  canMoveUp={!isAtEdge(rows, index, -1)}
                  canMoveDown={!isAtEdge(rows, index, 1)}
                  pressHint={onOpen ? 'Opens all its details' : 'Renames it'}
                  onPressName={() => {
                    if (onOpen) {
                      setEditingId(null);
                      onOpen(item.id);
                      return;
                    }
                    setOpenId(item.id);
                    setEditingId(item.id);
                  }}
                  onToggle={() => {
                    setOpenId(openId === item.id ? null : item.id);
                    setEditingId(null);
                  }}
                  onToggleRename={() => setEditingId(editingId === item.id ? null : item.id)}
                  onRename={(name) => onRename(item.id, name)}
                  onMoveUp={() => move(index, -1)}
                  onMoveDown={() => move(index, 1)}
                  onArchive={() => void archive(item)}
                />
              </View>
            ))}
          </View>
        ) : (
          active !== undefined && empty
        )}

        {add}

        {failure !== null && (
          <Typography accessibilityRole="alert" className="type-body-sm px-5 text-danger">
            {failure}
          </Typography>
        )}

        {(rows.length > 0 || archived.length > 0) && (
          <Typography className="type-body-sm px-5 text-muted">{footnote}</Typography>
        )}

        {archived.length > 0 && (
          <View className="gap-2 pt-2">
            <SectionHeader label="Archived" trailing={`${archived.length} hidden`} />
            <View className={`pr-2 pl-[18px] ${CARD}`}>
              {archived.map((item, index) => (
                <View key={item.id}>
                  {index > 0 && <View className={ROW_DIVIDER} />}
                  <View className="min-h-14 flex-row items-center gap-3.5">
                    <Icon icon={item.icon} color="muted" size={22} />
                    <View className="flex-1 py-1">
                      <Typography type="body" className="text-muted" numberOfLines={2}>
                        {item.name}
                      </Typography>
                      {item.subtitle !== undefined && (
                        <Typography className="type-caption text-muted" numberOfLines={2}>
                          {item.subtitle}
                        </Typography>
                      )}
                    </View>
                    <IconButton
                      icon={RotateCcw}
                      label={`Restore ${item.name}`}
                      color="muted"
                      size={22}
                      onPress={() => void restore(item.id)}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}
      </FormScreen>

      {gone !== null && (
        <View
          pointerEvents="box-none"
          className="absolute inset-x-0 bottom-0"
          style={{ paddingBottom: insets.bottom }}>
          <UndoToast
            message={`Archived ${gone.name}`}
            accessibilityLabel="Undo archive"
            onExpire={forget}
            onUndo={() => void restore(gone.id)}
          />
        </View>
      )}
    </View>
  );
}
