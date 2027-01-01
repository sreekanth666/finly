/**
 * Class strings the shared components agree on, so a radius or a height lives
 * in one place. They are spelled out in full because the CSS compiler only sees
 * whole utility names, never ones assembled from parts.
 */

/** A card: surface fill, 24 radius, no border. */
export const CARD = 'rounded-3xl bg-surface';

/** The 1px rule between rows of a card. */
export const DIVIDER = 'h-px bg-border';

/** The 1px-bordered inputs, the only controls in the app with a border. */
export const FIELD =
  'rounded-[18px] border border-field-border focus:border-link bg-field-background text-foreground type-field';

/**
 * Corners for rows that are drawn as one card without being wrapped in it — a
 * virtualised list has no element to put the radius on.
 */
export function rowCorners(first: boolean | undefined, last: boolean | undefined): string {
  if (first && last) return 'rounded-3xl';
  if (first) return 'rounded-t-3xl';
  if (last) return 'rounded-b-3xl';
  return '';
}
