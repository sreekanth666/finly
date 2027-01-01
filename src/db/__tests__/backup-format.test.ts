import { BACKUP_VERSION, parseBackup } from '../../features/data-transfer/backup';
import { RepositoryError } from '../errors';

/* What the restore screen shows is the error's userMessage, and only a
   RepositoryError's reaches it. */

jest.mock('../client', () => ({ db: {} }));
jest.mock('../live', () => ({}));
jest.mock('../transaction', () => ({}));
jest.mock('../repositories/settings', () => ({}));

const messageFor = (content: string) => {
  try {
    parseBackup(content);
  } catch (cause) {
    expect(cause).toBeInstanceOf(RepositoryError);
    return (cause as RepositoryError).userMessage;
  }
  throw new Error('expected a rejection');
};

const file = (over: object) =>
  JSON.stringify({ format: 'finly.backup', version: BACKUP_VERSION, data: { expenses: [] }, ...over });

it.each(['date,item\n1,2', '', '{}', '[1]', file({ format: 'other' })])(
  'says %j is not a backup',
  (content) => {
    expect(messageFor(content)).toBe('That file is not a Finly backup.');
  },
);

it('says a newer backup is newer', () => {
  expect(messageFor(file({ version: BACKUP_VERSION + 1 }))).toBe(
    `This backup was written by a newer version of Finly (v${BACKUP_VERSION + 1}).`,
  );
});

it('accepts its own', () => {
  expect(parseBackup(file({})).version).toBe(BACKUP_VERSION);
});
