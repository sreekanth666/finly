/**
 * Where, in a message as it arrived, the things Finly read from it are written —
 * for highlighting them on the check screen.
 *
 * The reader works on a normalised copy of the text, so its positions cannot be
 * used directly; each value is found again in the original. A value that cannot
 * be pinned to one place gets no highlight: nothing is better than wrong.
 */

import { parseMinor, type Minor } from '@/domain/money';

import { readAmounts } from './amount';
import { findDate } from './date';
import { normaliseText } from './normalise';

export type SpanField = 'amount' | 'merchant' | 'date' | 'account';

/** Offsets into the original body; `end` is exclusive. */
export type MessageSpan = { start: number; end: number; field: SpanField };

/** What a `Detection` or a stored candidate can supply. Absent reads as unknown. */
export type SpanFacts = {
  amountMinor: Minor | null;
  counterparty: string | null;
  instrumentTail: string | null;
  occurredAt: number;
  dateConfidence: string;
};

type Range = { start: number; end: number };

const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
const CURRENCY_MARK = /(?:₹|\$|\b(?:Rs|INR|USD|EUR|GBP|AED|SGD|AUD|CAD|Rupees))\s*[.:]?\s*[.:]?\s*$/i;

const numbersIn = (text: string) =>
  [...text.matchAll(NUMBER)]
    .map((match) => {
      const raw = match[0].replace(/,+$/, '');
      return { raw, start: match.index, end: match.index + raw.length };
    })
    /* Digits inside a word or a masked number are not a figure of money. */
    .filter(
      ({ start }) =>
        !/[A-Za-z*#]$/.test(text.slice(0, start)) || CURRENCY_MARK.test(text.slice(0, start)),
    );

function amountRange(body: string, amountMinor: Minor): Range | null {
  const same = numbersIn(body).filter((token) => parseMinor(token.raw) === amountMinor);
  let chosen = same.length === 1 ? same[0] : undefined;

  if (chosen === undefined && same.length > 1) {
    /* The same figure twice: take the one the reader chose. Normalising moves
       numbers but never adds, drops or reorders them, so the nth is the nth. */
    const text = normaliseText(body);
    const best = readAmounts(text).best;
    if (best !== null && best.amountMinor === amountMinor) {
      const normalised = numbersIn(text).filter((token) => parseMinor(token.raw) === amountMinor);
      const nth = normalised.findIndex((token) => token.start >= best.index && token.start < best.end);
      if (normalised.length === same.length && nth >= 0) chosen = same[nth];
    }
  }
  if (chosen === undefined) return null;

  const mark = CURRENCY_MARK.exec(body.slice(0, chosen.start));
  return { start: mark === null ? chosen.start : mark.index, end: chosen.end };
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function merchantRange(body: string, counterparty: string): Range | null {
  const pattern = counterparty.trim().split(/\s+/).map(escape).join('\\s+');
  if (pattern === '') return null;
  const found = [...body.matchAll(new RegExp(`(?<![A-Za-z0-9])${pattern}(?![A-Za-z0-9])`, 'g'))];
  if (found.length !== 1) return null;
  return { start: found[0]!.index, end: found[0]!.index + found[0]![0].length };
}

function dateRange(body: string, occurredAt: number, confidence: string): Range | null {
  if (confidence === 'fallback_received') return null;
  const found = findDate(body);
  if (found === null) return null;
  const read = new Date(occurredAt);
  const agrees =
    found.day === read.getDate() &&
    found.month === read.getMonth() + 1 &&
    (found.year === null || found.year === read.getFullYear());
  return agrees ? { start: found.index, end: found.end } : null;
}

function accountRange(body: string, tail: string): Range | null {
  if (!/^\d{3,}$/.test(tail)) return null;
  const found: Range[] = [];
  for (const match of body.matchAll(/\d+/g)) {
    if (!match[0].endsWith(tail)) continue;
    const before = body.slice(0, match.index);
    const mask = /[xX*•]+$/.exec(before)?.[0] ?? '';
    const named =
      mask !== '' ||
      /(?:a\/c|\bac|\bacct|\baccount|card|ending)(?:\s+(?:no|number|with|in))?\s*[.:-]?\s*$/i.test(before);
    if (named) found.push({ start: match.index - mask.length, end: match.index + match[0].length });
  }
  /* A card named twice is still the same card: the first mention will do. */
  return found[0] ?? null;
}

/** Ordered and never overlapping. */
export function messageSpans(body: string, detection: SpanFacts): MessageSpan[] {
  const found: (MessageSpan | null)[] = [];
  const add = (field: SpanField, range: Range | null) =>
    found.push(range === null ? null : { ...range, field });

  if (detection.amountMinor !== null) add('amount', amountRange(body, detection.amountMinor));
  if (detection.instrumentTail !== null) add('account', accountRange(body, detection.instrumentTail));
  add('date', dateRange(body, detection.occurredAt, detection.dateConfidence));
  if (detection.counterparty !== null) add('merchant', merchantRange(body, detection.counterparty));

  /* Earlier in the list wins an overlap: the surer reading. */
  const kept: MessageSpan[] = [];
  for (const span of found) {
    if (span === null) continue;
    if (kept.every((other) => span.end <= other.start || span.start >= other.end)) kept.push(span);
  }
  return kept.sort((a, b) => a.start - b.start);
}
