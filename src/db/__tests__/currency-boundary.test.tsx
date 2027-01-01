import { useEffect } from 'react';
import { act, create } from 'react-test-renderer';

import { CurrencyBoundary } from '../../features/currency/currency-boundary';
import { CURRENCIES, setActiveCurrency } from '../../domain/money';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => act(() => setActiveCurrency(CURRENCIES.INR)));

it('rebuilds a covered screen on a currency change, and leaves the front one alone', () => {
  const mounted = jest.fn();
  function Screen({ name }: { name: string }) {
    useEffect(() => void mounted(name), [name]);
    return null;
  }

  act(() => {
    create(
      <>
        <CurrencyBoundary isFocused={() => false}>
          <Screen name="covered" />
        </CurrencyBoundary>
        <CurrencyBoundary isFocused={() => true}>
          <Screen name="front" />
        </CurrencyBoundary>
      </>,
    );
  });
  mounted.mockClear();

  act(() => setActiveCurrency(CURRENCIES.USD));

  expect(mounted.mock.calls).toEqual([['covered']]);
});
