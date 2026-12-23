/**
 * The offer to take a deleted expense back.
 *
 * Held outside any screen because deleting from the detail screen also leaves
 * it, so the offer has to outlive the screen that made it. One offer at a time:
 * a second delete replaces the first, as the toast always did.
 */

import { useSegments } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarHeight } from '@/components/tab-bar';
import { UndoToast } from '@/components/undo-toast';
import { restoreExpense } from '@/db/repositories/expenses';
import { useAction } from '@/db/use-action';

type Offer = { id: string; item: string };

let offer: Offer | null = null;
const listeners = new Set<() => void>();

const set = (next: Offer | null) => {
  offer = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const clear = () => set(null);

/** Call once the delete has landed, or the undo is for something never deleted. */
export const offerExpenseUndo = (deleted: Offer): void => set(deleted);

/** Drawn once, over every screen. */
export function DeletedExpenseToast() {
  const current = useSyncExternalStore(subscribe, () => offer);
  const insets = useSafeAreaInsets();
  const isOnTabs = useSegments()[0] === '(tabs)';

  if (current === null) return null;

  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-0"
      style={{ bottom: isOnTabs ? tabBarHeight(insets.bottom) : insets.bottom }}>
      {/* Keyed, so each delete has its own time to undo and its own failure. */}
      <OfferToast key={current.id} offer={current} />
    </View>
  );
}

function OfferToast({ offer: { id, item } }: { offer: Offer }) {
  const restore = useAction(restoreExpense);

  return (
    <UndoToast
      message={restore.errorMessage ?? `Deleted “${item}”`}
      onUndo={async () => {
        const outcome = await restore.run(id);
        /* A later delete may have replaced this offer while it ran. */
        if (outcome.ok && offer?.id === id) clear();
      }}
      onExpire={clear}
    />
  );
}
