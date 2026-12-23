/**
 * The biometric gate, opt-in and off by default (P4).
 *
 * Locks on cold start and again on resume, but only after a grace period —
 * without one, glancing at a notification and coming straight back would demand
 * a fingerprint, which is the fastest way to make someone turn the feature off.
 *
 * If the device has no biometrics enrolled the gate stands aside rather than
 * locking the user out of their own data: a passcode fallback is offered by
 * `authenticateAsync`, and where even that is unavailable there is nothing to
 * authenticate against.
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

export type AppLockProps = {
  isEnabled: boolean;
  children: ReactNode;
};

export function AppLock({ isEnabled, children }: AppLockProps) {
  /* Stored as "has been unlocked this session" and combined with isEnabled at
     render, rather than seeded from isEnabled and corrected by an effect —
     which is a second source of truth for the same fact. */
  const [hasUnlocked, setHasUnlocked] = useState(false);
  const isUnlocked = !isEnabled || hasUnlocked;
  const [error, setError] = useState<string | null>(null);
  const backgroundedAt = useRef<number | null>(null);

  const authenticate = useCallback(async () => {
    setError(null);

    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();

    if (!hasHardware || !isEnrolled) {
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
  }, []);

  useEffect(() => {
    if (!isEnabled) return;
    void authenticate();
  }, [isEnabled, authenticate]);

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
