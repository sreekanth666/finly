import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { AppLock } from '../../features/security/app-lock';

/*
 * The lock follows the setting in the running session: turning it on must not
 * lock the person who just did, turning it off must stop it, and a cold start
 * with it on must never render what is behind.
 */

const mockListeners = new Set<(state: string) => void>();

/* This preset compiles `react-native` imports to react-native-web's files. */
jest.mock('react-native-web/dist/exports/View', () => 'View');
jest.mock('react-native-web/dist/exports/ScrollView', () => 'ScrollView');
jest.mock('react-native-web/dist/exports/AppState', () => ({
  addEventListener: (_type: string, listener: (state: string) => void) => {
    mockListeners.add(listener);
    return { remove: () => mockListeners.delete(listener) };
  },
}));
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1 },
  getEnrolledLevelAsync: jest.fn(async () => 1),
  authenticateAsync: jest.fn(async () => ({ success: false })),
}));
jest.mock('@/components/icons', () => ({ Lock: 'Lock' }));
jest.mock('@/components/button', () => ({ Button: 'Button' }));
jest.mock('@/components/empty-state', () => ({ StateMessage: 'StateMessage' }));
jest.mock('@/components/safe-area-view', () => ({ SafeAreaView: 'SafeAreaView' }));

const auth = jest.requireMock<{
  authenticateAsync: jest.Mock;
  getEnrolledLevelAsync: jest.Mock;
}>('expo-local-authentication');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let renderer: ReactTestRenderer;
let now = 0;

const content = jest.fn(() => null);
const Content = () => content();

const element = (isEnabled: boolean) => (
  <AppLock isEnabled={isEnabled}>
    <Content />
  </AppLock>
);
const mount = (isEnabled: boolean) => act(async () => void (renderer = create(element(isEnabled))));
const toggle = (isEnabled: boolean) => act(async () => renderer.update(element(isEnabled)));
const away = (milliseconds: number) =>
  act(async () => {
    for (const listener of [...mockListeners]) listener('background');
    now += milliseconds;
    for (const listener of [...mockListeners]) listener('active');
  });
const isShowing = () => renderer.root.findAllByType(Content).length === 1;

beforeEach(() => {
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});

afterEach(async () => {
  await act(async () => renderer.unmount());
  jest.restoreAllMocks();
});

it('locks a cold start before the content ever renders, and prompts once', async () => {
  await mount(true);
  expect(content).not.toHaveBeenCalled();
  expect(auth.authenticateAsync).toHaveBeenCalledTimes(1);
});

it('does not lock or prompt when turned on, and locks after a minute away', async () => {
  await mount(false);
  await toggle(true);
  expect(isShowing()).toBe(true);
  expect(auth.authenticateAsync).not.toHaveBeenCalled();

  await away(30_000);
  expect(isShowing()).toBe(true);

  await away(61_000);
  expect(isShowing()).toBe(false);
  expect(auth.authenticateAsync).toHaveBeenCalledTimes(1);
});

it('stops locking when turned off', async () => {
  await mount(false);
  await toggle(true);
  await toggle(false);
  await away(61_000);
  expect(isShowing()).toBe(true);
});

it('stands aside only when the phone has no screen lock at all', async () => {
  auth.getEnrolledLevelAsync.mockResolvedValueOnce(0);
  await mount(true);
  expect(isShowing()).toBe(true);
  expect(auth.authenticateAsync).not.toHaveBeenCalled();
});

it('stays locked and says so when the prompt itself fails', async () => {
  auth.authenticateAsync.mockRejectedValueOnce(new Error('no activity'));
  await mount(true);
  expect(isShowing()).toBe(false);
  expect(JSON.stringify(renderer.toJSON())).toContain('Try again');
});
