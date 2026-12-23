import { Typography } from 'heroui-native';
import { Pressable, View } from 'react-native';

import { Amount } from './amount';
import { Icon } from './icon';

import { Calendar } from '@/components/icons';
import { absMinor, formatMinor, speakMinor } from '@/domain/money';
import { formatPeriodShort, periodOf } from '@/domain/period';
import type { CardStanding } from '@/features/accounts/hooks';

/** '16 Jan', for a date that is at most a couple of months away. */
export const formatDueDate = (ms: number): string =>
  `${new Date(ms).getDate()} ${formatPeriodShort(periodOf(ms))}`;

/** 'today' | 'tomorrow' | 'in 5 days' */
export const inDays = (days: number): string =>
  days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;

/* The tile and the figure sit in fixed columns, so large text is capped there. */
const TILE_SCALE = 1.2;
const FIGURE_SCALE = 1.4;

/** The day of the next date: amber when it is money to pay. */
function DateTile({ at, isDue }: { at: number | null; isDue: boolean }) {
  const text = isDue ? 'text-amber-foreground' : 'text-link';

  return (
    <View
      className={`min-h-[60px] w-[54px] items-center justify-center rounded-2xl py-1 ${isDue ? 'bg-amber' : 'bg-surface-secondary'}`}>
      {at === null ? (
        <Icon icon={Calendar} color="muted" size={22} />
      ) : (
        <>
          <Typography
            className={`font-bold text-[22px] leading-[25px] ${text}`}
            maxFontSizeMultiplier={TILE_SCALE}>
            {String(new Date(at).getDate())}
          </Typography>
          <Typography
            type="body-xs"
            weight="semibold"
            className={text}
            maxFontSizeMultiplier={TILE_SCALE}>
            {formatPeriodShort(periodOf(at))}
          </Typography>
        </>
      )}
    </View>
  );
}

type Line = { text: string; isPrompt?: boolean };

/**
 * What comes first, then what follows it. A day the card lacks turns its line
 * into a prompt; the card's own screen is where the prompt is acted on.
 */
function scheduleLines({ schedule }: CardStanding): Line[] {
  const { first, daysToStatement, daysToDue, statementAt, dueAt } = schedule;
  const addStatement: Line = { text: 'Add statement day', isPrompt: true };
  const addDue: Line = { text: 'Add due day', isPrompt: true };

  if (first === 'due' && daysToDue !== null) {
    return [
      { text: `Payment due ${inDays(daysToDue)}` },
      statementAt === null ? addStatement : { text: `Next statement ${formatDueDate(statementAt)}` },
    ];
  }
  if (first === 'statement' && daysToStatement !== null) {
    return [
      { text: `Statement ${inDays(daysToStatement)}` },
      dueAt === null ? addDue : { text: `Then pay by ${formatDueDate(dueAt)}` },
    ];
  }
  return [addStatement];
}

/** One credit card in the Accounts list. */
export function AccountsCardRow({ card, onPress }: { card: CardStanding; onPress: () => void }) {
  const [next, then] = scheduleLines(card);
  const isTracked = card.owedMinor !== null;
  const isInCredit = card.owedMinor !== null && card.owedMinor < 0;
  const figure = card.owedMinor === null ? card.cycleSpendMinor : absMinor(card.owedMinor);
  const hasLimit = card.creditLimitMinor > 0;

  const limit = hasLimit ? speakMinor(card.creditLimitMinor) : null;
  const spokenFigure = isInCredit
    ? `${speakMinor(figure)} in credit`
    : isTracked
      ? `${speakMinor(figure)} owed${limit === null ? '' : ` of ${limit}`}`
      : `${speakMinor(figure)} spent${limit === null ? '' : ` of ${limit}`}`;
  const spoken = [
    card.name,
    card.last4 === null ? null : `ending ${card.last4}`,
    next?.text,
    then?.text,
    spokenFigure,
    hasLimit ? null : 'Add credit limit',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      className="min-h-[92px] flex-row items-center gap-3.5 py-2.5 active:opacity-60">
      <DateTile at={card.schedule.nextAt} isDue={card.schedule.first === 'due'} />

      <View className="flex-1">
        <Typography type="body" weight="semibold" numberOfLines={1}>
          {card.name}
          {card.last4 !== null && (
            <Typography type="body" color="muted">
              {` ${card.last4}`}
            </Typography>
          )}
        </Typography>
        {next !== undefined && (
          <Typography className={`type-body-sm ${next.isPrompt ? 'text-link' : 'text-foreground'}`}>
            {next.text}
          </Typography>
        )}
        {then !== undefined && (
          <Typography className={`type-caption ${then.isPrompt ? 'text-link' : 'text-muted'}`}>
            {then.text}
          </Typography>
        )}
      </View>

      <View className="max-w-[40%] items-end">
        <Amount
          value={figure}
          className="type-amount text-foreground"
          fractionClassName="type-amount"
          showFraction="auto"
          fit
          maxFontSizeMultiplier={FIGURE_SCALE}
        />
        <Typography
          className={`type-caption text-right ${hasLimit || isInCredit ? 'text-muted' : 'text-link'}`}
          numberOfLines={2}
          maxFontSizeMultiplier={FIGURE_SCALE}>
          {isInCredit
            ? 'in credit'
            : hasLimit
              ? `${isTracked ? 'owed ' : ''}of ${formatMinor(card.creditLimitMinor, { showFraction: false })}`
              : 'Add limit'}
        </Typography>
      </View>
    </Pressable>
  );
}
