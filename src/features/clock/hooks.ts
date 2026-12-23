import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { dayBounds, dayKey, periodOf, type PeriodKey } from '@/domain/period';

/**
 * The local calendar day, for reads whose answer changes when it does.
 *
 * Nothing is written at midnight, so a query that measures from today would keep
 * yesterday's answer until the next expense. Coming back to the app covers the
 * usual case; the timer covers a screen left open across midnight.
 */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let appState: { remove: () => void } | null = null;

const announce = () => listeners.forEach((listener) => listener());

const arm = () => {
  if (timer !== null) clearTimeout(timer);
  const now = Date.now();
  timer = setTimeout(() => {
    arm();
    announce();
  }, dayBounds(now).endMs - now + 1);
};

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    arm();
    appState = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      /* A timer does not run while the phone sleeps, and the zone may differ. */
      arm();
      announce();
    });
  }
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    appState?.remove();
    appState = null;
  };
}

/* Strings, so an announcement that changes nothing does not re-render. */
const readToday = (): string => dayKey(Date.now());
const readPeriod = (): PeriodKey => periodOf(Date.now());

/** Today's `dayKey`. Put it in the key of any query that reads the clock. */
export const useToday = (): string => useSyncExternalStore(subscribe, readToday);

/** The running month, which moves on by itself. */
export const useCurrentPeriod = (): PeriodKey => useSyncExternalStore(subscribe, readPeriod);
