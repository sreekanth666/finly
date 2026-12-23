import { parseMinor, rupees } from '@/domain/money';
import { canAddInBatch, detect, messageSpans, readyToAdd, splitForAdd } from '@/domain/txn-detect';

import { ALL_MESSAGES } from '../fixtures/messages';

const slices = (body: string) => {
  const detection = detect({ body, receivedAt: new Date(2026, 11, 22, 9).getTime() });
  return Object.fromEntries(
    messageSpans(body, detection).map((span) => [span.field, body.slice(span.start, span.end)]),
  );
};

describe('messageSpans', () => {
  it('finds the four values as the bank wrote them', () => {
    expect(
      slices('Sent Rs.2900.00\nfrom HDFC Bank A/C *6630\nto ATHUL S NAIR\non 21/12/26\nRef 123456789012'),
    ).toEqual({ amount: 'Rs.2900.00', account: '*6630', merchant: 'ATHUL S NAIR', date: '21/12/26' });
  });

  it('takes the payment rather than a matching balance', () => {
    const body = 'INR 500.00 debited from A/c XX1234 on 21-12-26. Avl Bal INR 500.00';
    const amount = messageSpans(body, detect({ body, receivedAt: Date.now() })).find(
      (span) => span.field === 'amount',
    );
    expect(amount?.start).toBe(0);
  });

  it('says nothing when a value cannot be found', () => {
    expect(
      messageSpans('hello', {
        amountMinor: rupees(5),
        counterparty: 'Nobody',
        instrumentTail: '9999',
        occurredAt: 0,
        dateConfidence: 'day_only',
      }),
    ).toEqual([]);
  });

  /* Across every format the detector is held to: never out of order, never
     overlapping, and every highlight really is the value. */
  it('never highlights the wrong thing on the fixtures', () => {
    let amounts = 0;
    let found = 0;
    for (const fixture of ALL_MESSAGES) {
      const { body } = fixture.input;
      const detection = detect(fixture.input);
      const spans = messageSpans(body, detection);
      let end = 0;
      for (const span of spans) {
        expect(span.start).toBeGreaterThanOrEqual(end);
        expect(span.end).toBeGreaterThan(span.start);
        expect(span.end).toBeLessThanOrEqual(body.length);
        end = span.end;
        const text = body.slice(span.start, span.end);
        if (span.field === 'amount') {
          const figure = /\d[\d,]*(?:\.\d+)?$/.exec(text)?.[0] ?? '';
          expect([fixture.name, parseMinor(figure)]).toEqual([fixture.name, detection.amountMinor]);
        }
        if (span.field === 'account') expect(text.endsWith(detection.instrumentTail!)).toBe(true);
      }
      if (detection.amountMinor !== null) {
        amounts += 1;
        if (spans.some((span) => span.field === 'amount')) found += 1;
      }
    }
    expect(found / amounts).toBeGreaterThan(0.9);
  });
});

describe('readyToAdd', () => {
  const candidate = (amount: number, extra: object = {}) => ({
    kind: 'transaction' as const,
    direction: 'debit' as const,
    confidence: 'high' as const,
    amountMinor: rupees(amount),
    currency: 'INR',
    ...extra,
  });

  it('counts and totals only what one tap can add', () => {
    const rows = [
      candidate(100),
      candidate(50),
      candidate(9, { confidence: 'medium' }),
      candidate(7, { currency: 'USD' }),
      candidate(3, { sameAs: { id: 'e1' } }),
    ];
    expect(readyToAdd(rows)).toEqual({ count: 2, totalMinor: rupees(150) });
    expect(splitForAdd(rows).skipped).toHaveLength(3);
    expect(canAddInBatch(candidate(1))).toBe(true);
  });
});
