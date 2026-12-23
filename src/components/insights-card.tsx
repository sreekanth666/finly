import { Typography } from 'heroui-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { CARD } from './shapes';

/** Spacing per card. `list` rows carry their own height; `bars` ends on a bar. */
const FRAMES = {
  plain: 'gap-1.5 px-5 py-4',
  bars: 'gap-1.5 px-5 pt-4 pb-3',
  list: 'px-5 pt-4 pb-2',
} as const;

/** The frame every section on Insights sits in, with its heading row. */
export function InsightsCard({
  title,
  trailing,
  variant = 'plain',
  children,
}: {
  title?: string;
  trailing?: string;
  variant?: keyof typeof FRAMES;
  children: ReactNode;
}) {
  return (
    <View className={`${FRAMES[variant]} ${CARD}`}>
      {title !== undefined && (
        <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
          <Typography accessibilityRole="header" className="type-heading shrink">
            {title}
          </Typography>
          {trailing !== undefined && (
            <Typography className="type-caption text-muted">{trailing}</Typography>
          )}
        </View>
      )}
      {children}
    </View>
  );
}

const ROWS = {
  plain: 'min-h-14 flex-row items-center justify-between gap-3 py-1',
  ruled: 'min-h-14 flex-row items-center justify-between gap-3 border-t border-border py-1',
} as const;

/** A name over a muted line, with a figure at the end. */
export function InsightsRow({
  name,
  detail,
  value,
  ruled,
  label,
  onPress,
}: {
  name: string;
  detail: string;
  value: string;
  ruled: boolean;
  /** What a screen reader says for the whole row. */
  label: string;
  onPress?: () => void;
}) {
  const content = (
    <>
      <View className="flex-1">
        <Typography className="type-body" numberOfLines={2}>
          {name}
        </Typography>
        <Typography className="type-caption text-muted">{detail}</Typography>
      </View>
      <Typography className="type-amount shrink-0 text-right">{value}</Typography>
    </>
  );
  const className = ruled ? ROWS.ruled : ROWS.plain;

  return onPress === undefined ? (
    <View accessible accessibilityLabel={label} className={className}>
      {content}
    </View>
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={`${className} active:opacity-60`}>
      {content}
    </Pressable>
  );
}

const FILLS = {
  accent: 'h-1.5 rounded-full bg-accent',
  amber: 'h-1.5 rounded-full bg-hero-amber',
} as const;

const BAR_ROWS = {
  tight: 'min-h-11 justify-center gap-1.5',
  /* A touch target, where the row opens something. */
  pressable: 'min-h-12 justify-center gap-1.5 active:opacity-60',
} as const;

/** A name and amount over a bar as long as its share of the list's total. */
export function InsightsBar({
  name,
  value,
  share,
  tone = 'accent',
  label,
  onPress,
}: {
  name: string;
  value: string;
  /** 0–1. */
  share: number;
  tone?: keyof typeof FILLS;
  label: string;
  onPress?: () => void;
}) {
  const content = (
    <>
      <View className="flex-row justify-between gap-3">
        <Typography className="type-body flex-1" numberOfLines={1}>
          {name}
        </Typography>
        <Typography className="type-amount shrink-0">{value}</Typography>
      </View>
      {/* A minimum width, so the smallest share is still a mark. */}
      <View
        className={FILLS[tone]}
        style={{ width: `${Math.min(Math.max(share, 0), 1) * 100}%`, minWidth: 6 }}
      />
    </>
  );

  return onPress === undefined ? (
    <View accessible accessibilityLabel={label} className={BAR_ROWS.tight}>
      {content}
    </View>
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={BAR_ROWS.pressable}>
      {content}
    </Pressable>
  );
}
