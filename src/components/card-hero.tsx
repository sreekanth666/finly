import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';

import { inDays } from './accounts-card-row';
import { Amount } from './amount';
import { UTILISATION_STATUSES } from './card-utilisation-list';
import { Icon } from './icon';
import { Meter } from './meter';

import { absMinor, formatMinor, speakMinor } from '@/domain/money';
import { formatDateLong, formatPeriodMonth, periodOf } from '@/domain/period';
import type { CardStanding } from '@/features/accounts/hooks';

/** '1 January' */
const formatStatementDate = (ms: number): string =>
  `${new Date(ms).getDate()} ${formatPeriodMonth(periodOf(ms))}`;

/** A missing detail, asked for where its figure would have been. */
function Prompt({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="min-h-12 justify-center active:opacity-60">
      <Typography className="type-button text-hero-amber-text">{label}</Typography>
    </Pressable>
  );
}

function DateCell({
  label,
  at,
  days,
  prompt,
  onEdit,
}: {
  label: string;
  at: number | null;
  days: number | null;
  prompt: string;
  onEdit: () => void;
}) {
  return (
    <View className="flex-1">
      <Typography className="type-caption text-hero-muted">{label}</Typography>
      {at === null || days === null ? (
        <Prompt label={prompt} onPress={onEdit} />
      ) : (
        <View
          accessible
          accessibilityLabel={`${label} ${formatDateLong(at)}, ${inDays(days)}`}>
          <Typography type="body" className="text-hero-foreground">
            {formatStatementDate(at)}
          </Typography>
          <Typography className="type-caption text-hero-muted">{inDays(days)}</Typography>
        </View>
      )}
    </View>
  );
}

/**
 * What a card owes once it is tracked (D20), and what it has carried this cycle
 * until then, against its limit and its two dates.
 */
export function CardHero({ standing, onEdit }: { standing: CardStanding; onEdit: () => void }) {
  const { owedMinor, cycleSpendMinor, creditLimitMinor, schedule, last4 } = standing;
  const status = UTILISATION_STATUSES[standing.band];
  const isTracked = owedMinor !== null;
  const isInCredit = owedMinor !== null && owedMinor < 0;
  const headline = owedMinor === null ? cycleSpendMinor : absMinor(owedMinor);
  const hasLimit = creditLimitMinor > 0;
  const percent = Math.round(standing.utilisation * 100);
  const limitText = formatMinor(creditLimitMinor, { showFraction: false });
  const isStrained = standing.band !== 'healthy';

  /* Without a statement day the figures run from the 1st, so they say month. */
  const span = standing.statementDay === null ? 'month' : 'cycle';
  const title = !isTracked ? `Spent this ${span}` : isInCredit ? 'In credit' : 'Owed';

  const of = hasLimit ? ` of ${speakMinor(creditLimitMinor)}, ${status.label}` : '';
  const spoken = !isTracked
    ? `${speakMinor(cycleSpendMinor)} spent this ${span}${of}`
    : isInCredit
      ? `${speakMinor(headline)} in credit`
      : `${speakMinor(headline)} owed${of}`;

  return (
    <View className="gap-3.5 rounded-[28px] bg-hero p-[22px]">
      <View className="gap-3.5" accessible accessibilityLabel={spoken}>
        <View className="flex-row flex-wrap justify-between gap-x-3">
          <Typography type="body" className="text-hero-muted">
            {title}
          </Typography>
          {last4 !== null && (
            <Typography type="body" className="text-hero-muted">
              {`ends ${last4}`}
            </Typography>
          )}
        </View>

        <Amount
          value={headline}
          className="type-figure-md text-hero-foreground"
          fractionClassName="type-title text-hero-foreground"
          showFraction="auto"
          fit
          maxFontSizeMultiplier={1.2}
        />

        {hasLimit && !isInCredit && (
          <>
            <Meter progress={standing.utilisation} tone="hero" />
            <View className="flex-row flex-wrap items-center justify-between gap-x-3">
              <Typography type="body" className="text-hero-foreground">
                {`${percent}% of ${limitText}`}
              </Typography>
              <View className="flex-row items-center gap-1.5">
                <Icon
                  icon={status.icon}
                  color={isStrained ? 'hero-amber-text' : 'hero-muted'}
                  size={14}
                />
                <Typography
                  className={`type-caption ${isStrained ? 'text-hero-amber-text' : 'text-hero-muted'}`}>
                  {status.label}
                </Typography>
              </View>
            </View>
          </>
        )}
        {hasLimit && isInCredit && (
          <Typography type="body" className="text-hero-foreground">
            {`${limitText} limit`}
          </Typography>
        )}
      </View>

      {!hasLimit && <Prompt label="Add credit limit" onPress={onEdit} />}

      {isTracked && (
        <View>
          <Typography className="type-caption text-hero-muted">
            {`This ${span}: ${formatMinor(cycleSpendMinor, { showFraction: false })} spent`}
          </Typography>
          {standing.trackedSince !== null && (
            <Typography className="type-caption text-hero-muted">
              {`Counting since ${formatDateLong(standing.trackedSince)}`}
            </Typography>
          )}
        </View>
      )}

      <View className="flex-row gap-3 border-t border-hero-track pt-3.5">
        <DateCell
          label="Next statement"
          at={schedule.statementAt}
          days={schedule.daysToStatement}
          prompt="Add statement day"
          onEdit={onEdit}
        />
        <DateCell
          label="Payment due"
          at={schedule.dueAt}
          days={schedule.daysToDue}
          prompt="Add due day"
          onEdit={onEdit}
        />
      </View>
    </View>
  );
}
