/** Where the undo toast would sit over a form's Save. */

import { coversAFooter } from '@/features/expenses/undo-routes';

it.each([
  [['expense', 'new']],
  [['expense', '[id]', 'edit']],
  [['rule', 'new']],
  [['rule', '[id]']],
  [['inbox', '[id]']],
  [['inbox', 'paste']],
  [['settings', 'accounts', 'new']],
  [['settings', 'accounts', '[id]']],
  [['settings', 'templates', 'editor']],
  [['settings', 'budget']],
  [['profile']],
])('steps aside on %j', (segments) => {
  expect(coversAFooter(segments)).toBe(true);
});

it.each([
  [['(tabs)']],
  [['(tabs)', 'transactions']],
  [['expense', '[id]']],
  [['card', '[id]']],
  [['inbox']],
  [['settings', 'accounts']],
])('is drawn on %j', (segments) => {
  expect(coversAFooter(segments)).toBe(false);
});
