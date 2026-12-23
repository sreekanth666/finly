import { Typography } from 'heroui-native';
import { MessageSquareText } from '@/components/icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from './icon';

import type { MessageSpan } from '@/domain/txn-detect';

export type SourceMessageProps = {
  /** `sourceTextOf`'s output: one line of where and when, then the message. */
  text: string;
  /** Open from the start, for a screen whose whole point is the message. */
  initiallyOpen?: boolean;
  /**
   * The check screen's card: this heading, the message always whole. Without
   * it, the collapsible reference card.
   */
  title?: string;
  /** Beside `title`: when the message arrived. */
  date?: string;
  /** Under `title`: who sent it. */
  from?: string | null;
  /** What was read, as ordered offsets into the message under the first line. */
  spans?: readonly MessageSpan[];
};

/** The message with each span picked out; the text itself is left untouched. */
function highlighted(body: string, spans: readonly MessageSpan[]) {
  if (spans.length === 0) return body;

  const parts = [];
  let end = 0;
  for (const span of spans) {
    parts.push(body.slice(end, span.start));
    parts.push(
      /* Typography, not Text: it is what picks the weight's font family. */
      <Typography
        key={span.start}
        type="body"
        weight="semibold"
        className="rounded-md bg-surface-secondary leading-7 text-foreground">
        {body.slice(span.start, span.end)}
      </Typography>,
    );
    end = span.end;
  }
  parts.push(body.slice(end));
  return parts;
}

/**
 * The payment alert an expense was confirmed from (D17), kept verbatim.
 *
 * Collapsed to its first lines by default — it is a reference, not the record —
 * and selectable when open, so a reference number can be copied out with a long
 * press and no clipboard dependency.
 */
export function SourceMessage({
  text,
  initiallyOpen = false,
  title,
  date,
  from,
  spans = [],
}: SourceMessageProps) {
  const [isOpen, setIsOpen] = useState(initiallyOpen);
  const newline = text.indexOf('\n');
  const header = newline === -1 ? null : text.slice(0, newline);
  const body = newline === -1 ? text : text.slice(newline + 1);

  if (title !== undefined) {
    return (
      <View className="gap-2 rounded-3xl bg-surface px-[18px] py-4">
        <View className="flex-row flex-wrap items-center justify-between gap-x-3">
          <Typography
            accessibilityRole="header"
            type="body-xs"
            weight="semibold"
            className="shrink text-muted">
            {title}
          </Typography>
          {date !== undefined && <Typography className="type-caption text-muted">{date}</Typography>}
        </View>
        {!!from && (
          <Typography className="type-caption text-muted" numberOfLines={1}>
            {from}
          </Typography>
        )}
        <Typography type="body" selectable className="leading-7 text-muted">
          {highlighted(body, spans)}
        </Typography>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: isOpen }}
      accessibilityLabel={isOpen ? 'Original message, shown' : 'Original message, tap to show'}
      onPress={() => setIsOpen((current) => !current)}
      className="min-h-12 gap-2 rounded-3xl bg-surface px-[18px] py-4 active:opacity-80">
      <View className="flex-row items-center gap-2">
        <Icon icon={MessageSquareText} color="muted" size={16} />
        <Typography className="type-caption flex-1 text-muted" numberOfLines={1}>
          {header ?? 'Original message'}
        </Typography>
        <Typography type="body-xs" weight="semibold" className="text-link">
          {isOpen ? 'Hide' : 'Show'}
        </Typography>
      </View>
      <Typography
        type="body-sm"
        selectable={isOpen}
        numberOfLines={isOpen ? undefined : 2}>
        {highlighted(body, spans)}
      </Typography>
    </Pressable>
  );
}
