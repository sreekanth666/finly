/** Two accounts sharing a name have to be told apart in the filter. */

import { accountLabels } from '@/features/expenses/account-labels';

it('leaves a name alone when no other account has it', () => {
  const labels = accountLabels([{ id: 'a', name: 'Cash', type: 'cash', last4: null }]);
  expect(labels.get('a')).toBe('Cash');
});

it('adds the last four digits, or the type without them, when names collide', () => {
  const labels = accountLabels([
    { id: 'a', name: 'HDFC', type: 'credit_card', last4: '0194' },
    { id: 'b', name: 'hdfc ', type: 'bank', last4: null },
    { id: 'c', name: 'Cash', type: 'cash', last4: null },
  ]);
  expect([...labels.values()]).toEqual(['HDFC ••0194', 'hdfc  · Bank account', 'Cash']);
});

it('numbers the ones that still read alike', () => {
  const labels = accountLabels([
    { id: 'a', name: 'SBI', type: 'bank', last4: null },
    { id: 'b', name: 'SBI', type: 'bank', last4: null },
    { id: 'c', name: 'SBI', type: 'bank', last4: '4821' },
  ]);
  expect([...labels.values()]).toEqual([
    'SBI · Bank account (1)',
    'SBI · Bank account (2)',
    'SBI ••4821',
  ]);
});
