/**
 * Reading a payment alert: `detect(message)` → what, how much, when, who, and
 * how sure.
 *
 * Pure and synchronous. It runs on every captured notification, so it never
 * touches the database, the clock (everything is relative to `receivedAt`) or
 * React; suggestions that need the user's rules and accounts are `suggest`'s
 * job, one step later.
 *
 * Generic extraction first, sender hints second, and a per-bank special case
 * only when a real message in the corpus needed one. `PARSER_VERSION` goes up
 * whenever a change here could read an existing message differently, and
 * pending candidates are re-read when it does.
 */

import type { Minor } from '@/domain/money';

import { readAmounts } from './amount';
import { classify, isBankCharge, MOVED_KINDS } from './classify';
import { labelOf, readCounterparty } from './counterparty';
import { readDate } from './date';
import { readChannel, readDirection, readInstrument, readReference } from './fields';
import { isRedacted, normaliseText } from './normalise';
import { appHint, isDltSenderId, isSmsApp, resolveIssuer, senderHeader, senderHint, senderSuffix } from './sources';
import type { Channel, Confidence, DetectContext, Detection, DetectionKind, Direction, MessageInput } from './types';
import { matchTemplates } from './user-templates';

export * from './types';
export { isRedacted, normaliseText } from './normalise';
export { labelOf } from './counterparty';
export { appHint, isSmsApp, PAYMENT_APPS, SMS_APP_PACKAGES } from './sources';
export * from './user-templates';
export * from './contribution';

/**
 * 2: Federal Bank's glued ".Ref", Bank of Baroda's "Dr./Cr.", month-first and
 * colon-separated dates, bank charges, interest credits, AU's payer in the
 * UPI narration, long printed account numbers, Amazon Pay balance.
 *
 * 3: offers and future credits that lead with their pitch, card limit
 * notices, and doubt about payments from a promotional sender or from a
 * person rather than a bank (D21).
 *
 * 4: messages that show no sign of money are filed; SBI's "debited by 20.0"
 * and "Rs .680", PNB's "debited with 1050 00"; securities moved through NSDL
 * or CDSL; "EMI due today" and bonus-point offers.
 */
export const PARSER_VERSION = 4;

/**
 * A message that shows no sign of money moving (D21): read as nothing in
 * particular, with no money verb and no card or account named, and either no
 * amount or no bank behind it. Offers, delivery updates and chats that only
 * share a figure and a word with a payment end up here — tens of thousands of
 * them in the datasets reader 4 was measured on — and so do chats whose only
 * sign is a verb, with no amount, no bank and no sender id. Filed, so they leave the
 * badge, and kept, so a wrong call can still be rescued (D17). A bank's own
 * message with an amount stays in Maybe: the first part of a split SMS
 * looks exactly like this.
 */
function showsNoMoney(input: {
  kind: DetectionKind;
  direction: Direction | null;
  instrumentTail: string | null;
  amountMinor: number | null;
  issuer: string | null;
  sender: string | null | undefined;
  title: string | null | undefined;
  taught: boolean;
}): boolean {
  if (input.kind !== 'unknown' || input.instrumentTail !== null || input.taught) return false;
  const fromBank = isDltSenderId(input.sender) || isDltSenderId(input.title);
  if (input.direction === null) return input.amountMinor === null || !fromBank;
  /* A verb, but nothing else a payment has — "Sorry, sent a blank msg", "I
     spent the afternoon in casualty": a person writing. */
  return input.amountMinor === null && !fromBank && input.issuer === null;
}

/**
 * Why a payment the rules read might not be one, short of a gate (D21). A
 * doubt never changes the kind: it moves the candidate from Needs review to
 * Maybe, where it still counts and can still be confirmed, and keeps it out of
 * a batch add.
 *
 * - A **promotional sender** (`-P`): TRAI registers payment alerts as
 *   transactional or service messages, so an alert from a `-P` id is an offer
 *   that happens to name an amount.
 * - **No sender at all**: a message from an SMS app with no sender id, no bank
 *   named anywhere and no card or account digits is a person writing, not a
 *   bank — "I sent Rs 500 to your account".
 */
function doubtsOf(input: {
  kind: DetectionKind;
  direction: Direction | null;
  sender: string | null | undefined;
  title: string | null | undefined;
  packageName: string | null | undefined;
  issuer: string | null;
  instrumentTail: string | null;
  taught: boolean;
}): string[] {
  if (input.kind !== 'transaction' || input.direction === 'credit' || input.taught) return [];
  const doubts: string[] = [];
  if ((senderSuffix(input.sender) ?? senderSuffix(input.title)) === 'P') doubts.push('doubt:promo-sender');
  if (
    isSmsApp(input.packageName) &&
    !isDltSenderId(input.sender) &&
    !isDltSenderId(input.title) &&
    input.issuer === null &&
    input.instrumentTail === null
  ) {
    doubts.push('doubt:no-sender');
  }
  return doubts;
}

/** Kinds whose date is about the future or about nothing, so the arrival time stands. */
const UNDATED_KINDS: readonly DetectionKind[] = ['statement', 'reminder', 'upcoming', 'promo', 'otp', 'balance'];

function fallbackItem(input: {
  kind: DetectionKind;
  direction: Direction | null;
  channel: Channel | null;
  text: string;
  bankCharge: boolean;
}): string {
  if (input.kind === 'refund') return /\brevers/i.test(input.text) ? 'Reversal' : 'Refund';
  if (input.bankCharge) return 'Bank charges';
  if (input.channel === 'atm') return 'Cash withdrawal';
  if (input.channel === 'emi') return 'EMI';
  if (input.direction === 'credit') return /\binterest\b/i.test(input.text) ? 'Interest' : 'Money received';
  switch (input.channel) {
    case 'upi':
      return 'UPI payment';
    case 'card':
      return 'Card payment';
    case 'neft':
    case 'imps':
    case 'rtgs':
      return 'Bank transfer';
    case 'autopay':
      return 'AutoPay';
    default:
      return 'Payment';
  }
}

function confidenceOf(detection: Omit<Detection, 'confidence'>, ambiguous: boolean, sourceKnown: boolean): Confidence {
  if (!MOVED_KINDS.includes(detection.kind)) return detection.kind === 'unknown' ? 'low' : 'medium';
  if (detection.amountMinor === null || detection.direction === null) return 'low';
  if (ambiguous) return 'medium';
  if (detection.currency !== 'INR') return 'medium';
  if (detection.counterparty === null) return 'medium';
  if (!sourceKnown) return 'medium';
  return 'high';
}

export function detect(input: MessageInput, context: DetectContext = {}): Detection {
  const reasons: string[] = [];
  const text = normaliseText(input.body);

  if (isRedacted(text)) {
    return {
      kind: 'unknown',
      direction: null,
      amountMinor: null,
      currency: null,
      amountCandidates: [],
      occurredAt: input.receivedAt,
      dateConfidence: 'fallback_received',
      counterparty: null,
      item: 'Hidden by Android',
      instrumentType: null,
      instrumentTail: null,
      issuer: resolveIssuer({ sender: input.sender, title: input.title, body: '' }),
      reference: null,
      channel: null,
      confidence: 'low',
      reasons: ['redacted'],
    };
  }

  const app = appHint(input.packageName);
  const amounts = readAmounts(text);
  const genericDirection = readDirection(text);
  const instrument = readInstrument(text);
  const channel = readChannel(text, app?.channel ?? null);
  const genericCounterparty = channel === 'atm' ? null : readCounterparty(text, genericDirection);
  const hint = senderHint(input.sender) ?? senderHint(input.title);
  const issuer = resolveIssuer({ sender: input.sender, title: input.title, body: text });
  const bankCharge = isBankCharge(text, genericDirection, genericCounterparty);

  const classification = classify({
    text,
    direction: genericDirection,
    hasAmount: amounts.best !== null,
    channel,
    counterparty: genericCounterparty,
    ownerName: context.ownerName ?? null,
    bankCharge,
  });

  /* D18: a format the user taught, tried only once the classifier has spoken,
     because whether a template may overrule it depends on what it said. */
  const taught =
    context.templates === undefined || context.templates.length === 0
      ? null
      : matchTemplates(context.templates, {
          text,
          binding: {
            senderKey: senderHeader(input.sender) ?? senderHeader(input.title),
            packageName: input.packageName != null && !isSmsApp(input.packageName) ? input.packageName : null,
            issuer,
          },
          classified: classification.kind,
        });

  const kind: DetectionKind =
    taught === null
      ? classification.kind
      : taught.outcome === 'transaction'
        ? 'transaction'
        : taught.outcome === 'transfer'
          ? 'transfer'
          : /* A muted format lands in Filtered as an offer: no new kind, no table rebuild. */ 'promo';
  reasons.push(
    taught === null
      ? classification.reason
      : taught.outcome === 'ignore'
        ? `template:mute:${taught.templateId}`
        : `template:${taught.templateId}`,
  );

  const direction = taught?.direction ?? genericDirection;
  /* The bank is not a payee: "towards SMS Charges" names no one. A taught
     template has the last word, as it does on every field it tags. */
  const isCharge = taught === null && bankCharge;
  const counterparty =
    taught?.counterparty ??
    (isCharge
      ? null
      : direction === genericDirection || channel === 'atm'
        ? genericCounterparty
        : readCounterparty(text, direction));
  const taughtAmount = taught?.amountMinor ?? null;
  const ambiguous = taughtAmount === null && amounts.ambiguous;

  const date = UNDATED_KINDS.includes(kind)
    ? { occurredAt: input.receivedAt, confidence: 'fallback_received' as const, implausible: false }
    : readDate(text, input.receivedAt);

  if (taughtAmount !== null) reasons.push('amount:template');
  else if (amounts.best === null) reasons.push('amount:none');
  else reasons.push(amounts.best.marked ? 'amount:marked' : 'amount:bare');
  if (ambiguous) reasons.push('amount:ambiguous');
  const currency = taughtAmount !== null ? taught!.currency : (amounts.best?.currency ?? null);
  if (currency !== null && currency !== 'INR') reasons.push('amount:foreign');
  if (direction === null) reasons.push('direction:none');
  reasons.push(`date:${date.confidence}`);
  if (date.implausible) reasons.push('date:implausible');
  if (counterparty === null) reasons.push('counterparty:none');
  if (isCharge) reasons.push('item:bank-charge');

  const instrumentTail = taught?.tail ?? instrument.tail;
  /* A taught template is bound to its sender, so a match is itself a known source. */
  const sourceKnown = instrumentTail !== null || issuer !== null || app !== null || taught !== null;
  if (!sourceKnown) reasons.push('source:unknown');
  reasons.push(
    ...doubtsOf({
      kind,
      direction,
      sender: input.sender,
      title: input.title,
      packageName: input.packageName,
      issuer,
      instrumentTail,
      taught: taught !== null,
    }),
  );

  if (
    showsNoMoney({
      kind,
      direction,
      instrumentTail,
      amountMinor: taughtAmount ?? amounts.best?.amountMinor ?? null,
      issuer,
      sender: input.sender,
      title: input.title,
      taught: taught !== null,
    })
  ) {
    reasons.push('file:no-money');
  }

  const instrumentType = instrument.type ?? (hint?.isCard === true && instrumentTail !== null ? 'card' : null);
  const label = counterparty === null ? null : labelOf(counterparty);

  const draft: Omit<Detection, 'confidence'> = {
    kind,
    direction,
    amountMinor: taughtAmount ?? amounts.best?.amountMinor ?? null,
    currency,
    amountCandidates:
      taughtAmount === null
        ? (amounts.candidates as Minor[])
        : [taughtAmount, ...amounts.candidates.filter((candidate) => candidate !== taughtAmount)],
    occurredAt: date.occurredAt,
    dateConfidence: date.confidence,
    counterparty,
    item: label ?? fallbackItem({ kind, direction, channel, text, bankCharge: isCharge }),
    instrumentType,
    instrumentTail,
    issuer,
    reference: taught?.reference ?? readReference(text),
    channel,
    reasons,
  };

  return { ...draft, confidence: confidenceOf(draft, ambiguous, sourceKnown) };
}

export { bodyKeyOf, captureKey, type CaptureSource } from './capture-key';
export { maskMessage } from './mask';
export {
  DUPLICATE_WINDOW_MS,
  looksLikeManual,
  matchAccount,
  sameTransaction,
  tailsMatch,
  type AccountLike,
  type DuplicateFacts,
} from './match';
export { categoryNameFor } from './merchants';
export { messageSpans, type MessageSpan, type SpanFacts, type SpanField } from './spans';
export { suggest, type CategoryLike, type SuggestContext, type Suggestion } from './suggest';
export {
  batchPrompt,
  canAddInBatch,
  canConfirmInOneTap,
  countsTowardBadge,
  DEFAULT_RETENTION_DAYS,
  doubtSentence,
  EPHEMERAL_KINDS,
  INBOX_SECTIONS,
  isDoubted,
  isFiled,
  readyToAdd,
  redactCodes,
  RETENTION_CHOICES,
  sectionOf,
  sourceAppName,
  sourceTextOf,
  splitForAdd,
  type BatchAction,
  type BatchPrompt,
  type InboxSection,
} from './inbox';
