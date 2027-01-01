import { Fragment, useEffect, useState, type ReactNode } from 'react';

import { getCurrencyVersion, subscribeToCurrency } from '@/domain/money';

/**
 * Wraps one screen of the root stack and rebuilds it when the currency changes
 * while something else is on top of it.
 *
 * The screen in front is left alone: it is the one making the change, and
 * rebuilding it would drop what it is holding — onboarding's step and typed
 * name, the "Restored" notice. The key sits below the navigator, so the routes
 * on the stack stay as they were.
 */
export function CurrencyBoundary({
  isFocused,
  children,
}: {
  isFocused: () => boolean;
  children: ReactNode;
}) {
  const [version, setVersion] = useState(getCurrencyVersion);

  useEffect(
    () =>
      subscribeToCurrency(() => {
        if (!isFocused()) setVersion(getCurrencyVersion());
      }),
    [isFocused],
  );

  return <Fragment key={version}>{children}</Fragment>;
}
