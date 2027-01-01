/**
 * The biometric gate, opt-in and off by default (P4).
 *
 * Locks on cold start and again on resume, but only after a grace period —
 * without one, glancing at a notification and coming straight back would demand
 * a fingerprint, which is the fastest way to make someone turn the feature off.
 *
 * If the device has neither biometrics nor a screen lock the gate stands aside
 * rather than locking the user out of their own data: a passcode fallback is
 * offered by `authenticateAsync`, and where even that is unavailable there is
 * nothing to authenticate against.
 */

import * as LocalAuthentication from 'expo-local-authentication';
import { Lock } from '@/components/icons';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, ScrollView, View } from 'react-native';

import { Button } from '@/components/button';
import { StateMessage } from '@/components/empty-state';
import { SafeAreaView } from '@/components/safe-area-view';

/** Long enough to answer a message, short enough to still be a lock. */
const GRACE_MS = 60_000;

/** True when the phone has nothing to authenticate against, not even a PIN. */
export const hasNoScreenLock = async (): Promise<boolean> =>
  (await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE;

export type AppLockProps = {
  isEnabled: boolean;
  children: ReactNode;
};

export function AppLock({ isEnabled, children }: AppLockProps) {
  /* Whether this session began locked. Only a cold start does: turning the
     setting on later must not shut out the person who just turned it on. */
  const [startedLocked] = useState(isEnabled);
  /* Combined with isEnabled at render, so turning it off needs no effect. */
  const [hasUnlocked, setHasUnlocked] = useState(!startedLocked);
  const isUnlocked = !isEnabled || hasUnlocked;
  const [error, setError] = useState<string | null>(null);
  const backgroundedAt = useRef<number | null>(null);

  const authenticate = useCallback(async () => {
    setError(null);

    try {
      if (await hasNoScreenLock()) {
        // Nothing to authenticate against. Standing aside beats locking the user
        // out of a local-only database with no recovery path.
        setHasUnlocked(true);
        return;
      }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Finly',
        cancelLabel: 'Cancel',
      });

      if (result.success) {
        setHasUnlocked(true);
      } else {
        setError('Unlock cancelled.');
      }
    } catch {
      // Stays locked, and says so: the Unlock button tries again.
      setError('Couldn’t ask for your screen lock. Try again.');
    }
  }, []);

  useEffect(() => {
    if (!startedLocked) return;
    void authenticate();
  }, [startedLocked, authenticate]);

  useEffect(() => {
    if (!isEnabled) return;

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        backgroundedAt.current ??= Date.now();
        return;
      }

      if (state !== 'active') return;
      const since = backgroundedAt.current;
      backgroundedAt.current = null;
      if (since !== null && Date.now() - since > GRACE_MS) {
        setHasUnlocked(false);
        void authenticate();
      }
    });

    return () => subscription.remove();
  }, [isEnabled, authenticate]);

  if (isUnlocked) return <>{children}</>;

  /* Rendered instead of the app, not over it: nothing behind is mounted, so
     there is nothing to show through or to reach with a screen reader. */
  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView contentContainerClassName="grow justify-center px-8 py-8">
        <View accessibilityLiveRegion="polite">
          <StateMessage
            icon={Lock}
            title="Finly is locked"
            description={error ?? 'Unlock to see your expenses.'}>
            <View className="self-stretch pt-3">
              <Button label="Unlock" onPress={() => void authenticate()} />
            </View>
          </StateMessage>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
