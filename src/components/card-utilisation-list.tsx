import { Typography } from 'heroui-native';
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  TriangleAlert,
  type LucideIcon,
} from '@/components/icons';
import { Pressable, View } from 'react-native';

import { Icon } from './icon';
import { InsightsCard } from './insights-card';
import { Meter, type MeterTone } from './meter';

import type { CardStanding } from '@/features/accounts/hooks';
import type { UtilisationBand } from '@/domain/utilisation';
import { absMinor, formatMinor, speakMinor, type Minor } from '@/domain/money';
import type { AppColor } from '@/theme';

export type UtilisationStatus = {
  meter: MeterTone;
  icon: LucideIcon;
  iconTone: AppColor;
  text: string;
  label: string;
};

/**
 * Utilisation is a status, so it ships with an icon and a word — never the bar
 * colour on its own. Class strings are spelled out per state.
 */
export const UTILISATION_STATUSES: Record<UtilisationBand, UtilisationStatus> = {
  healthy: {
    meter: 'accent',
    icon: CircleCheck,
    iconTone: 'accent',
    text: 'text-muted',
    label: 'Comfortable',
  },
  high: {
    meter: 'warning',
    icon: TriangleAlert,
    iconTone: 'warning',
    text: 'text-warning',
    label: 'High usage',
  },
  critical: {
    meter: 'danger',
    icon: CircleAlert,
    iconTone: 'danger',
    text: 'text-danger',
    label: 'Near limit',
  },
  over: {
    meter: 'danger',
    icon: CircleAlert,
    iconTone: 'danger',
    text: 'text-danger',
    label: 'Over limit',
  },
};

export type CardUtilisationListProps = {
  cards: readonly CardStanding[];
  /** Opens a card. Without it the rows are figures only. */
  onPressCard?: (id: string) => void;
  /** A heading inside the card, with an optional muted note beside it. */
  title?: string;
  trailing?: string;
};

/** "₹15,200 owed" for a tracked card (D20), "₹24,000" of cycle spend otherwise. */
const spokenUse = (card: CardStanding): string => {
  const limit = card.creditLimitMinor > 0 ? speakMinor(card.creditLimitMinor) : null;
  if (card.owedMinor === null) {
    const spent = speakMinor(card.cycleSpendMinor);
    return limit === null ? `${spent} spent this cycle` : `${spent} of ${limit} spent this cycle`;
  }
  const owed = speakMinor(absMinor(card.owedMinor));
  if (card.owedMinor < 0) {
    return limit === null ? `${owed} in credit` : `${owed} in credit, ${limit} limit`;
  }
  return limit === null ? `${owed} owed` : `${owed} owed of ${limit}`;
};

const whole = (value: Minor): string => formatMinor(value, { showFraction: false });

/** The figure at the end of the card's name. */
const shownUse = (card: CardStanding): string => {
  const limit = card.creditLimitMinor > 0 ? whole(card.creditLimitMinor) : null;
  if (card.owedMinor === null) {
    const spent = whole(card.cycleSpendMinor);
    return limit === null ? `${spent} this cycle` : `${spent} of ${limit}`;
  }
  const owed = whole(absMinor(card.owedMinor));
  if (card.owedMinor < 0) return `${owed} in credit`;
  return limit === null ? `${owed} owed` : `${owed} owed of ${limit}`;
};

const statementIn = (days: number): string =>
  days === 0 ? 'Statement today' : days === 1 ? 'Statement tomorrow' : `Statement in ${days} days`;

const ROWS = {
  first: 'min-h-14 justify-center gap-2 py-2',
  rest: 'min-h-14 justify-center gap-2 border-t border-border py-3',
} as const;

export function CardUtilisationList({
  cards,
  onPressCard,
  title,
  trailing,
}: CardUtilisationListProps) {
  return (
    <InsightsCard title={title} trailing={trailing}>
      {cards.map((card, index) => {
        /* The band comes from domain/utilisation.ts now — the thresholds used to
           be magic numbers here, where nothing could test them. */
        const status = UTILISATION_STATUSES[card.band];
        const percent = Math.round(card.utilisation * 100);
        /* A card with no limit can owe, but has nothing to be a share of. */
        const hasLimit = card.creditLimitMinor > 0;
        const statement = card.statementDay === null ? null : statementIn(card.daysToStatement);
        const label = [
          `${card.name}: ${spokenUse(card)}`,
          hasLimit ? `${percent} percent, ${status.label}` : 'no limit set',
          statement,
        ]
          .filter(Boolean)
          .join(', ');

        const content = (
          <>
            <View className="flex-row items-center gap-2">
              <View className="flex-1 flex-row flex-wrap items-center justify-between gap-x-3">
                <Typography className="type-body shrink" numberOfLines={1}>
                  {card.name}
                </Typography>
                <Typography className="type-amount">{shownUse(card)}</Typography>
              </View>
              {onPressCard !== undefined && <Icon icon={ChevronRight} color="muted" size={18} />}
            </View>

            {hasLimit && <Meter progress={card.utilisation} tone={status.meter} />}

            <View className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1">
              {hasLimit ? (
                <View className="flex-row items-center gap-1.5">
                  <Icon icon={status.icon} color={status.iconTone} size={14} />
                  <Typography className={`type-caption ${status.text}`}>
                    {`${status.label} · ${percent}%`}
                  </Typography>
                </View>
              ) : (
                <Typography className="type-caption text-muted">No limit set</Typography>
              )}
              {statement !== null && (
                <Typography className="type-caption text-muted">{statement}</Typography>
              )}
            </View>
          </>
        );

        const className = index === 0 ? ROWS.first : ROWS.rest;

        /* The bar and the icon are both visual; the label carries the same
           information in words for a screen reader. */
        return onPressCard === undefined ? (
          <View key={card.id} accessible accessibilityLabel={label} className={className}>
            {content}
          </View>
        ) : (
          <Pressable
            key={card.id}
            accessibilityRole="button"
            accessibilityLabel={`${label}. Open card`}
            onPress={() => onPressCard(card.id)}
            className={`${className} active:opacity-60`}>
            {content}
          </Pressable>
        );
      })}
    </InsightsCard>
  );
}
