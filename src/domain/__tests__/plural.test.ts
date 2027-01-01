import { plural } from '../plural';

it('agrees with the count', () => {
  expect(plural(0, 'row', 'rows')).toBe('0 rows');
  expect(plural(1, 'row', 'rows')).toBe('1 row');
  expect(plural(2, 'row', 'rows')).toBe('2 rows');
});
