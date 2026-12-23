import { Children, Fragment, type ReactNode } from 'react';
import { View } from 'react-native';

import { SectionHeader } from './section-header';
import { CARD, DIVIDER } from './shapes';

export type GroupCardProps = {
  /**
   * One element per row. A rule is drawn between them; `false` and `null` are
   * skipped, so conditional rows leave no stray rule. A fragment counts as one.
   */
  children: ReactNode;
  /** A section heading above the card. */
  heading?: string;
  /** The heading's right-hand slot. */
  trailing?: ReactNode;
  /** Appended to the card, e.g. to change its `px-5`. */
  className?: string;
};

/** A card of divided rows. */
export function GroupCard({ children, heading, trailing, className = 'px-5' }: GroupCardProps) {
  const card = (
    <View className={`py-0.5 ${CARD} ${className}`}>
      {Children.toArray(children).map((child, index) => (
        /* toArray gives every element a stable key; the fragment borrows it. */
        <Fragment key={(child as { key?: string }).key ?? index}>
          {index > 0 && <View className={DIVIDER} />}
          {child}
        </Fragment>
      ))}
    </View>
  );

  if (heading === undefined) return card;

  return (
    <View className="gap-2">
      <SectionHeader label={heading} trailing={trailing} />
      {card}
    </View>
  );
}
