/*
 * Converting the database closes the one connection, so nothing may reach for
 * it afterwards: a call on the closed handle throws, and a conversion that had
 * succeeded was reported as "nothing was saved".
 */

const mockLog: string[] = [];
let mockClosed = false;
let mockKey: string | null = null;

const mockUse = (call: string) => {
  mockLog.push(call);
  if (mockClosed) throw new Error('Access to closed resource');
};

jest.mock('../client', () => ({
  DATABASE_NAME: 'finly.db',
  ENCRYPTION_KEY_STORE_KEY: 'finly.db.key',
  sqlite: {
    execSync: () => mockUse('exec'),
    closeSync: () => {
      mockLog.push('close');
      mockClosed = true;
    },
  },
}));

jest.mock('../repositories/settings', () => ({ setFlag: () => mockUse('setFlag') }));

jest.mock('expo-crypto', () => ({ getRandomBytes: (size: number) => new Uint8Array(size) }));

jest.mock('expo-file-system', () => ({
  Paths: { document: 'file:///doc' },
  File: class {
    exists = false;
    uri = 'file:///doc/SQLite/finly-rekey.db';
    delete() {}
    move() {
      mockLog.push('move');
    }
  },
}));

jest.mock('expo-secure-store', () => ({
  getItem: () => mockKey,
  setItem: (_name: string, value: string) => {
    mockLog.push('setKey');
    mockKey = value;
  },
  deleteItemAsync: async () => {
    mockLog.push('deleteKey');
  },
}));

jest.mock('expo-sqlite', () => ({ deleteDatabaseSync: () => mockLog.push('deleteDatabase') }));

const load = () =>
  jest.requireActual<typeof import('../../features/security/encryption')>(
    '../../features/security/encryption',
  );

let encryption: ReturnType<typeof load>;

beforeEach(() => {
  jest.resetModules();
  mockLog.length = 0;
  mockClosed = false;
  mockKey = null;
  encryption = load();
});

const SWAP = ['exec', 'exec', 'exec', 'close', 'deleteDatabase', 'move'];

it('encrypts without touching the closed connection, keying only after the swap', () => {
  expect(encryption.pendingRestart()).toBeNull();
  expect(() => encryption.enableEncryption()).not.toThrow();
  expect(mockLog).toEqual([...SWAP, 'setKey']);
  expect(encryption.pendingRestart()).toEqual({ encrypted: true });
});

it('decrypts without touching the closed connection', () => {
  mockKey = 'abc';
  expect(() => encryption.disableEncryption()).not.toThrow();
  expect(mockLog).toEqual([...SWAP, 'deleteKey']);
  expect(encryption.pendingRestart()).toEqual({ encrypted: false });
});
