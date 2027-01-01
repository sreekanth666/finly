import { Typography } from 'heroui-native';
import { ChevronLeft, ChevronRight } from '@/components/icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { IconButton } from './icon-button';
import { Sheet } from './sheet';

import {
  addPeriods,
  comparePeriods,
  formatPeriodLong,
  formatPeriodMonth,
  parsePeriod,
  periodOf,
  startOfLocalDay,
  type PeriodKey,
} from '@/domain/period';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * The month as weeks of seven, Monday first, with null for the cells that
 * belong to a neighbouring month. Local calendar throughout.
 */
function monthGrid(period: PeriodKey): (number | null)[][] {
  const { year, month } = parsePeriod(period);
  const lead = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  /* Day 0 of the next month is the last day of this one. */
  const days = new Date(year, month, 0).getDate();

  return Array.from({ length: Math.ceil((lead + days) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (__, weekday) => {
      const day = week * 7 + weekday - lead + 1;
      return day >= 1 && day <= days ? day : null;
    }),
  );
}

/* The clock is a defaulted parameter, so rendering stays free of it. */
const latestSelectableDay = (maxDate: number = Date.now()) => startOfLocalDay(maxDate);

export type DateSheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Epoch ms of the chosen day. */
  value: number;
  /**
   * Given local midday of the tapped day, so a DST hour cannot move it across
   * midnight. The sheet closes itself afterwards.
   */
  onSelect: (ms: number) => void;
  /** Days after this one are disabled. Defaults to today. */
  maxDate?: number;
  /** Days before this one are disabled. Unset allows any. */
  minDate?: number;
};

/** Pick a day from a Monday-first month grid. */
export function DateSheet({ isOpen, onOpenChange, value, onSelect, maxDate, minDate }: DateSheetProps) {
  /* Null shows the month of the chosen day. Cleared at each open rather than at
     close, so the month does not jump while the sheet slides away. */
  const [browsed, setBrowsed] = useState<PeriodKey | null>(null);
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setBrowsed(null);
  }

  const latestDay = latestSelectableDay(maxDate);
  const earliestDay = minDate === undefined ? -Infinity : startOfLocalDay(minDate);
  const chosenDay = startOfLocalDay(value);
  const period = browsed ?? periodOf(value);
  const { year, month } = parsePeriod(period);
  const canGoBack = minDate === undefined || comparePeriods(period, periodOf(minDate)) > 0;
  const canGoForward = comparePeriods(period, periodOf(latestDay)) < 0;

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={formatPeriodLong(period)}
      size="65%"
      headerTrailing={
        <View className="flex-row">
          <IconButton
            icon={ChevronLeft}
            label="Previous month"
            color={canGoBack ? 'foreground' : 'control-off'}
            disabled={!canGoBack}
            accessibilityState={{ disabled: !canGoBack }}
            onPress={() => setBrowsed(addPeriods(period, -1))}
          />
          <IconButton
            icon={ChevronRight}
            label="Next month"
            color={canGoForward ? 'foreground' : 'control-off'}
            disabled={!canGoForward}
            accessibilityState={{ disabled: !canGoForward }}
            onPress={() => setBrowsed(addPeriods(period, 1))}
          />
        </View>
      }>
      <View className="gap-1">
        <View className="flex-row gap-1">
          {WEEKDAYS.map((day) => (
            <Typography
              key={day}
              className="type-weekday flex-1 text-center text-muted"
              maxFontSizeMultiplier={1.2}>
              {day}
            </Typography>
          ))}
        </View>

        {monthGrid(period).map((week, row) => (
          <View key={row} className="flex-row gap-1">
            {week.map((day, column) => {
              if (day === null) return <View key={column} className="flex-1" />;

              const start = new Date(year, month - 1, day).getTime();
              const isChosen = start === chosenDay;
              const isOutside = start > latestDay || start < earliestDay;

              return (
                <Pressable
                  key={column}
                  accessibilityRole="button"
                  accessibilityLabel={`${day} ${formatPeriodMonth(period)}${isOutside ? ', not available' : ''}`}
                  accessibilityState={{ selected: isChosen, disabled: isOutside }}
                  disabled={isOutside}
                  onPress={() => {
                    onSelect(new Date(year, month - 1, day, 12).getTime());
                    onOpenChange(false);
                  }}
                  className={`min-h-[46px] flex-1 items-center justify-center rounded-full active:opacity-60 ${isChosen ? 'bg-accent' : ''}`}>
                  <Typography
                    className={`type-day ${
                      isChosen
                        ? 'text-accent-foreground'
                        : isOutside
                          ? 'text-control-off'
                          : 'text-foreground'
                    }`}
                    maxFontSizeMultiplier={1.3}>
                    {day}
                  </Typography>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </Sheet>
  );
}
