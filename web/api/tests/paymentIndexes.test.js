import { describe, it, expect } from 'vitest';
import { Payment } from '../src/models/payment.model.js';

// The in-memory fakes used elsewhere do not enforce unique indexes, so the
// definitions themselves are checked here.
describe('Payment indexes', () => {
  const unique = Payment.schema.indexes().filter(([, options]) => options.unique);

  it('scope idempotency keys to the customer', () => {
    expect(unique.map(([key]) => key)).toContainEqual({ initiatedByUserId: 1, idempotencyKey: 1 });
    expect(unique.map(([key]) => key)).not.toContainEqual({ idempotencyKey: 1 });
  });

  it('only enforce receipt-number uniqueness on issued receipts, so many unsettled payments can coexist', () => {
    const [, options] = unique.find(([key]) => key.receiptNumber);
    expect(options.partialFilterExpression).toEqual({ receiptNumber: { $type: 'string' } });
  });
});
