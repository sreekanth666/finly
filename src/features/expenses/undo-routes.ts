/** Routes with a button pinned to the bottom, which the undo offer would cover. */
const WITH_FOOTER = new Set([
  'expense/new',
  'expense/[id]/edit',
  'rule/new',
  'rule/[id]',
  'inbox/[id]',
  'inbox/paste',
  'profile',
  'onboarding',
  'settings/budget',
  'settings/contact',
  'settings/capture-consent',
  'settings/accounts/new',
  'settings/accounts/[id]',
  'settings/templates/editor',
]);

export const coversAFooter = (segments: readonly string[]): boolean =>
  WITH_FOOTER.has(segments.join('/'));
