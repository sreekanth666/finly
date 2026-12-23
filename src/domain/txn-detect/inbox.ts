/**
 * How the review inbox sorts what the detector found (D17).
 *
 * - **Needs review**: money that left, read well enough to confirm in a tap.
 * - **Maybe**: money that probably left, but something important is missing,
 *   or the reader doubts it is a payment at all (D21).
 * - **Money in**: credits. Finly has no income ledger (D4), so a credit's only
 *   destinations are "money back against an expense" (D1) or dismissal.
 * - **Filtered**: everything that is not spending — OTPs, offers, statements,
 *   reminders, failed payments, transfers such as a card bill, and messages
 *   that show no sign of money (D21). Collapsed, never dropped, so a wrong
 *   call can be rescued.
 *
 * Only the first two count toward the badge. Salary and refunds in the count
 * would train the user to ignore it.
 */

import { sumMinor, ZERO_MINOR, type Minor } from '@/domain/money';
import { formatDateLong, formatTime } from '@/domain/period';

import { appHint, isSmsApp } from './sources';
import type { Confidence, DetectionKind, Direction } from './types';

export type InboxSection = 'review' | 'maybe' | 'money_in' | 'filtered';

export const INBOX_SECTIONS: readonly InboxSection[] = ['review', 'maybe', 'money_in', 'filtered'];

const FILTERED_KINDS: readonly DetectionKind[] = [
  'transfer',
  'failed',
  'upcoming',
  'statement',
  'otp',
  'balance',
  'promo',
  'reminder',
];

/** Kinds retention may clear while still pending: nothing in them is money that moved. */
export const EPHEMERAL_KINDS: readonly DetectionKind[] = [
  'failed',
  'upcoming',
  'statement',
  'otp',
  'balance',
  'promo',
  'reminder',
];

/** Whether the reader filed a message that shows no sign of money (D21). */
export const isFiled = (reasons: readonly string[]): boolean => reasons.includes('file:no-money');

/** Whether the reader doubted a payment it read (D21): a `doubt:` reason. */
export const isDoubted = (reasons: readonly string[]): boolean => reasons.some((reason) => reason.startsWith('doubt:'));

const DOUBT_WORDS: Record<string, string> = {
  'doubt:promo-sender': 'It came from a promotional sender id, which banks do not send payment alerts from.',
  'doubt:no-sender': 'It names no bank and no card or account, and has no sender id, so it may be a person writing.',
};

/**
 * Why a doubted payment is in Maybe, in a sentence; null when it is not
 * doubted. A rule's reason comes first, because it can be named; the model's
 * (D21) can only be described.
 */
export function doubtSentence(reasons: readonly string[], modelDoubted = false): string | null {
  for (const reason of reasons) {
    const words = DOUBT_WORDS[reason];
    if (words !== undefined) return `In Maybe, not Needs review. ${words}`;
  }
  if (isDoubted(reasons)) return 'In Maybe, not Needs review: Finly is not sure this is a payment.';
  return modelDoubted
    ? 'In Maybe, not Needs review. It reads more like an offer or a notice than a payment. What you choose for this sender teaches Finly.'
    : null;
}

export function sectionOf(candidate: {
  kind: DetectionKind;
  direction: Direction | null;
  confidence: Confidence;
  /** Doubted by the reader (D21): Maybe rather than Needs review. Absent reads as not doubted. */
  doubt?: boolean;
  /** Shows no sign of money (D21): Filtered. Absent reads as not filed. */
  filed?: boolean;
}): InboxSection {
  if (FILTERED_KINDS.includes(candidate.kind) || candidate.filed === true) return 'filtered';
  if (candidate.kind === 'refund' || candidate.direction === 'credit') return 'money_in';
  if (candidate.kind === 'unknown' || candidate.confidence === 'low' || candidate.doubt === true) return 'maybe';
  return 'review';
}

export const countsTowardBadge = (candidate: Parameters<typeof sectionOf>[0]): boolean => {
  const section = sectionOf(candidate);
  return section === 'review' || section === 'maybe';
};

/**
 * One tap confirms only what needs nothing typed: a sure amount, in the app's
 * own currency, with a payee. A card used abroad always goes through the form,
 * because an expense is stored in one currency and nothing here converts.
 */
export const canConfirmInOneTap = (
  candidate: {
    kind: DetectionKind;
    confidence: Confidence;
    amountMinor: number | null;
    currency: string | null;
  },
  appCurrency = 'INR',
): boolean =>
  candidate.kind === 'transaction' &&
  candidate.confidence === 'high' &&
  candidate.amountMinor !== null &&
  candidate.currency === appCurrency;

/**
 * What a batch add may take: only what one tap could confirm, and only from
 * Needs review. `canConfirmInOneTap` does not look at direction, so without the
 * section a sure credit would slip into the budget as spending.
 */
export const canAddInBatch = (
  candidate: Parameters<typeof sectionOf>[0] & Parameters<typeof canConfirmInOneTap>[0],
  appCurrency = 'INR',
): boolean => sectionOf(candidate) === 'review' && canConfirmInOneTap(candidate, appCurrency);

/**
 * A batch add splits into what goes in and what stays for a look (D17). A
 * payment that may already have been typed in (`sameAs`) stays: adding it
 * unasked would count it twice.
 */
export function splitForAdd<T extends Parameters<typeof canAddInBatch>[0] & { sameAs?: object | null }>(
  candidates: readonly T[],
  appCurrency = 'INR',
): { addable: T[]; skipped: T[] } {
  const addable: T[] = [];
  const skipped: T[] = [];
  for (const candidate of candidates) {
    const takes = candidate.sameAs == null && canAddInBatch(candidate, appCurrency);
    (takes ? addable : skipped).push(candidate);
  }
  return { addable, skipped };
}

/** What one tap can add from these, for "Add 3 ready". */
export function readyToAdd<
  T extends Parameters<typeof splitForAdd>[0][number] & { amountMinor: Minor | null },
>(candidates: readonly T[], appCurrency = 'INR'): { count: number; totalMinor: Minor } {
  const { addable } = splitForAdd(candidates, appCurrency);
  return {
    count: addable.length,
    totalMinor: sumMinor(addable.map((candidate) => candidate.amountMinor ?? ZERO_MINOR)),
  };
}

export type BatchAction = 'add' | 'discard' | 'discard_filtered';

export type BatchPrompt = { title: string; message: string; confirmLabel: string; destructive: boolean };

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** The words of the confirmation every batch action asks for first. */
export function batchPrompt(action: BatchAction, count: number, skipped = 0): BatchPrompt {
  if (action === 'add') {
    const stays =
      skipped === 0
        ? 'Each is added as read, with its suggested category and account.'
        : `${plural(skipped, 'other needs', 'others need')} a look and will stay here.`;
    return {
      title: `Add ${plural(count, 'payment', 'payments')}?`,
      message: stays,
      confirmLabel: 'Add',
      destructive: false,
    };
  }
  return {
    title:
      action === 'discard_filtered'
        ? `Discard ${plural(count, 'ignored message', 'ignored messages')}?`
        : `Discard ${plural(count, 'item', 'items')}?`,
    message: 'They leave the list without touching the budget. You can undo right after.',
    confirmLabel: 'Discard',
    destructive: true,
  };
}

/** What to call where a message came from: "SMS", "PhonePe", or the package name. */
export function sourceAppName(source: string, packageName: string | null): string {
  if (source === 'paste') return 'Pasted';
  if (source === 'share') return 'Shared';
  if (isSmsApp(packageName)) return 'SMS';
  return appHint(packageName)?.name ?? packageName ?? 'Notification';
}

/**
 * What a confirmed expense keeps of its alert: one line saying where and when
 * it arrived, then the message exactly as it was. Stored in `source_text`, not
 * the note, so search and rules never see bank boilerplate.
 */
export function sourceTextOf(message: {
  source: string;
  packageName: string | null;
  sender: string | null;
  title: string | null;
  body: string;
  receivedAt: number;
}): string {
  const from = message.sender ?? message.title;
  const header = [
    from,
    sourceAppName(message.source, message.packageName),
    `${formatDateLong(message.receivedAt)} ${formatTime(message.receivedAt)}`,
  ]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(' · ');
  return `${header}\n${message.body.trim()}`;
}

/**
 * An OTP is kept only so a wrong "this is an OTP" call can be undone; the code
 * itself is never worth storing. Four to eight digits standing alone go.
 */
export const redactCodes = (body: string): string =>
  body.replace(/\b\d{4,8}\b/g, (run, offset: number, whole: string) => {
    const before = whole.charAt(offset - 1);
    const after = whole.slice(offset + run.length, offset + run.length + 2);
    // Part of an amount: "5000.00", "1,2000", "Rs.5000".
    if (/^[.,]\d/.test(after) || before === ',' || /(?:rs\.?|inr|₹)\s*$/i.test(whole.slice(Math.max(0, offset - 5), offset))) {
      return run;
    }
    return '••••';
  });

export const DEFAULT_RETENTION_DAYS = 30;
export const RETENTION_CHOICES: readonly number[] = [7, 30, 90, 365];
