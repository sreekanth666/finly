import {
  CURRENCIES,
  getCurrencyVersion,
  setActiveCurrency,
  subscribeToCurrency,
} from '../money';

afterEach(() => setActiveCurrency(CURRENCIES.INR));

it('tells subscribers when the currency changes, and only then', () => {
  const listener = jest.fn();
  const before = getCurrencyVersion();
  const stop = subscribeToCurrency(listener);

  setActiveCurrency(CURRENCIES.INR);
  expect(listener).not.toHaveBeenCalled();
  expect(getCurrencyVersion()).toBe(before);

  setActiveCurrency(CURRENCIES.USD);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(getCurrencyVersion()).toBe(before + 1);

  stop();
  setActiveCurrency(CURRENCIES.EUR);
  expect(listener).toHaveBeenCalledTimes(1);
});
