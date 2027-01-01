import { Typography } from 'heroui-native';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { InsightsCard } from './insights-card';
import {
  comparisonTitle,
  monthName,
  paceSentence,
  previousByNow,
  whole,
} from './insights-copy';

import { speakMinor, type Minor } from '@/domain/money';
import type { InsightsTop } from '@/features/insights/hooks';
import { useAppColor } from '@/theme';

/** Screen padding and the card's own, 20 a side each. */
const SIDES = 80;
const HEIGHT = 118;
const BASELINE = 113;
const RISE = 100;
/** Room at both ends for the line caps and the end dot, whose radius is 5.5:
 * on day 1 the dot sits at the left edge. */
const LEFT = 6;
const RIGHT = 6;

/**
 * Running budget spend by day of the month, this one over the one before. This
 * month is solid and ends in a dot, the other dashed, so neither depends on
 * colour to be told apart.
 */
export function InsightsPace({ top }: { top: InsightsTop }) {
  const { width: windowWidth } = useWindowDimensions();
  const [link, earlier, baseline] = useAppColor(['link', 'control-off', 'border']);
  const width = Math.max(windowWidth - SIDES, 1);

  const { curve, isCurrent, spentMinor, previousSpentMinor } = top;
  const hasPrevious = previousSpentMinor > 0;
  const current = curve.current.filter((value): value is Minor => value !== null);
  const previous = hasPrevious
    ? curve.previous.filter((value): value is Minor => value !== null)
    : [];

  const lastDay = Math.max(curve.daysInMonth - 1, 1);
  const largest = Math.max(1, ...current, ...previous);
  const x = (day: number) => LEFT + (Math.min(day, lastDay) / lastDay) * (width - LEFT - RIGHT);
  const y = (value: number) => BASELINE - (value / largest) * RISE;
  const points = (values: readonly Minor[]) =>
    values.map((value, day) => `${x(day)},${y(value)}`).join(' ');

  /* A shorter previous month had finished: its total holds to the edge. */
  const previousEnd = previous.at(-1);
  const previousPoints =
    previousEnd !== undefined && previous.length - 1 < lastDay
      ? `${points(previous)} ${x(lastDay)},${y(previousEnd)}`
      : points(previous);
  const end = current.at(-1);

  const month = monthName(top.period);
  const before = monthName(top.previousPeriod);
  const spoken = [
    isCurrent
      ? `${month} budget spending is ${speakMinor(spentMinor)} by day ${current.length}.`
      : `${month} budget spending ended at ${speakMinor(spentMinor)}.`,
    !hasPrevious
      ? ''
      : isCurrent
        ? `${before} was at ${speakMinor(previousByNow(top))} by then and ended at ${speakMinor(previousSpentMinor)}.`
        : `${before} ended at ${speakMinor(previousSpentMinor)}.`,
  ].join(' ');

  return (
    <InsightsCard title={comparisonTitle(top)}>
      <View accessible accessibilityRole="image" accessibilityLabel={spoken}>
        <Svg width={width} height={HEIGHT}>
          <Line x1={0} y1={BASELINE} x2={width} y2={BASELINE} stroke={baseline} />
          {previous.length > 0 && (
            <Polyline
              points={previousPoints}
              fill="none"
              stroke={earlier}
              strokeWidth={2}
              strokeDasharray="4 4"
              strokeLinejoin="round"
            />
          )}
          {end !== undefined && (
            <>
              <Polyline
                points={points(current)}
                fill="none"
                stroke={link}
                strokeWidth={3.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Circle cx={x(current.length - 1)} cy={y(end)} r={5.5} fill={link} />
            </>
          )}
        </Svg>
      </View>

      <View className="flex-row flex-wrap gap-x-[18px] gap-y-1">
        <View className="flex-row items-center gap-1.5">
          <View className="h-1 w-[18px] rounded-full bg-link" />
          <Typography className="type-caption">{`${month} ${whole(spentMinor)}`}</Typography>
        </View>
        {hasPrevious && (
          <View className="flex-row items-center gap-1.5">
            <Svg width={18} height={2}>
              <Line
                x1={0}
                y1={1}
                x2={18}
                y2={1}
                stroke={earlier}
                strokeWidth={2}
                strokeDasharray="4 3"
              />
            </Svg>
            <Typography className="type-caption text-muted">
              {`${before} ${whole(previousSpentMinor)}`}
            </Typography>
          </View>
        )}
      </View>

      {top.paceMinor !== null && (
        <View className="mt-2 border-t border-border pt-3">
          <Typography className="type-body">
            {paceSentence(top.period, top.paceMinor, spentMinor)}
          </Typography>
        </View>
      )}
    </InsightsCard>
  );
}
