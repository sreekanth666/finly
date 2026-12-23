import { Typography } from 'heroui-native';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { Amount } from './amount';
import { Button } from './button';
import { Icon } from './icon';
import type { Pill } from './inbox-plan';
import { SwipeToDelete } from './swipe-to-delete';

import { Circle, CircleCheck, X } from '@/components/icons';
import { asMinor, formatMinorPlain, speakMinor } from '@/domain/money';

export type CandidateAction = Pill | 'card' | 'dismiss' | 'mark';

/** Primitives only, so `memo` re-renders just the row that changed. */
export type CandidateRowProps = {
  id: string;
  title: string;
  /** Category and account, or when, or what it may be a second copy of. */
  detail: string;
  /** The rest: kind, time, source. */
  caption: string;
  amountMinor: number | null;
  /** Set only when it is not the app's own: such a figure never wears its symbol. */
  foreignCurrency: string | null;
  isCredit: boolean;
  pill: Pill;
  selecting: boolean;
  marked: boolean;
  onAction: (id: string, action: CandidateAction) => void;
};

const PILL_LABELS: Record<Pill, string> = {
  add: 'Add',
  keep: 'Keep both',
  account: 'Choose account',
  category: 'Choose category',
  check: 'Check',
  review: 'Review',
  open: 'Open',
};

function ActionPill({ pill, title, onPress }: { pill: Pill; title: string; onPress: () => void }) {
  const label = PILL_LABELS[pill];
  const spoken = `${label}, ${title}`;

  if (pill === 'add') {
    return <Button label={label} size="sm" accessibilityLabel={spoken} onPress={onPress} />;
  }
  if (pill === 'review' || pill === 'open') {
    return <Button label={label} size="sm" tone="secondary" accessibilityLabel={spoken} onPress={onPress} />;
  }
  /* The amber card's colours; `Button`'s amber tone is their inverse. */
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      className="min-h-12 shrink justify-center rounded-3xl bg-amber px-[22px] py-2 active:opacity-60">
      <Typography className="type-button text-center text-amber-foreground">{label}</Typography>
    </Pressable>
  );
}

/** One detected payment as a card: what it looks like, dismiss, and the next step. */
function CandidateRowBase({
  id,
  title,
  detail,
  caption,
  amountMinor,
  foreignCurrency,
  isCredit,
  pill,
  selecting,
  marked,
  onAction,
}: CandidateRowProps) {
  const figure =
    amountMinor === null
      ? 'amount not read'
      : foreignCurrency === null
        ? speakMinor(asMinor(amountMinor))
        : `${foreignCurrency} ${formatMinorPlain(asMinor(amountMinor))}`;
  const spoken = [title, figure, isCredit ? 'received' : null, detail, caption]
    .filter((part) => part !== null && part !== '')
    .join(', ');

  const summary = (
    <View className="flex-row items-start gap-3 pr-1.5">
      <View className="flex-1">
        <Typography className="type-heading-card" numberOfLines={2}>
          {title}
        </Typography>
        <Typography className="type-body-sm text-muted" numberOfLines={2}>
          {detail}
        </Typography>
        {caption !== '' && (
          <Typography className="type-caption text-muted" numberOfLines={2}>
            {caption}
          </Typography>
        )}
      </View>
      <View className="max-w-[50%] items-end">
        {amountMinor === null ? (
          <Typography className="type-body-sm text-muted">No amount</Typography>
        ) : foreignCurrency !== null ? (
          <Typography className="type-amount-lg" numberOfLines={1} adjustsFontSizeToFit>
            {`${foreignCurrency} ${formatMinorPlain(asMinor(amountMinor))}`}
          </Typography>
        ) : (
          <Amount
            value={asMinor(amountMinor)}
            sign={isCredit ? 'always' : 'negative'}
            showFraction="auto"
            fit
            className={`type-amount-lg ${isCredit ? 'text-income' : 'text-foreground'}`}
            fractionClassName="type-amount-lg"
          />
        )}
      </View>
    </View>
  );

  if (selecting) {
    return (
      <View className="pb-3">
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`Mark ${spoken}`}
          accessibilityState={{ checked: marked }}
          onPress={() => onAction(id, 'mark')}
          className="flex-row items-center gap-3 rounded-3xl bg-surface py-3.5 pr-3.5 pl-4 active:opacity-60">
          <Icon icon={marked ? CircleCheck : Circle} color={marked ? 'link' : 'muted'} size={24} />
          <View className="flex-1">{summary}</View>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="pb-3">
      <SwipeToDelete
        accessibilityLabel={title}
        actionLabel="Dismiss"
        actionIcon={X}
        onDelete={() => onAction(id, 'dismiss')}>
        <View className="gap-2 rounded-3xl bg-surface pt-3.5 pr-3.5 pb-3 pl-5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={spoken}
            accessibilityActions={[{ name: 'longpress', label: 'Mark several' }]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'longpress') onAction(id, 'mark');
            }}
            onPress={() => onAction(id, 'card')}
            onLongPress={() => onAction(id, 'mark')}
            className="min-h-12 active:opacity-60">
            {summary}
          </Pressable>
          <View className="flex-row items-center justify-between gap-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Dismiss ${title}`}
              onPress={() => onAction(id, 'dismiss')}
              className="min-h-12 justify-center pr-3 active:opacity-60">
              <Typography className="type-button text-muted">Dismiss</Typography>
            </Pressable>
            <ActionPill pill={pill} title={title} onPress={() => onAction(id, pill)} />
          </View>
        </View>
      </SwipeToDelete>
    </View>
  );
}

export const CandidateRow = memo(CandidateRowBase);
