import React from 'react';
import { formatCurrency } from '@beelapay/shared/format';

const isCharged = (minor) => BigInt(minor || '0') > 0n;

/** Everything added on top of the amount, shown before the PIN: a bank's or provider's own charge, and the one-time fee on a first payment. */
export function PaymentCostNote({ payment }) {
  const { currency, providerChargeMinor, oneTimeFeeMinor, totalMinor } = payment;
  if (!isCharged(providerChargeMinor) && !isCharged(oneTimeFeeMinor)) return null;
  return (
    <div className="mt-1 space-y-1 text-sm text-ink-700">
      {isCharged(providerChargeMinor) && (
        <p>The bank or mobile-money provider charges {formatCurrency(providerChargeMinor, currency)} for this. It is their charge, not BeelaPay’s.</p>
      )}
      {isCharged(oneTimeFeeMinor) && (
        <p>This is your first payment, so a one-time fee of {formatCurrency(oneTimeFeeMinor, currency)} is added. You won’t pay this fee again.</p>
      )}
      <p>Total from your wallet: <strong>{formatCurrency(totalMinor, currency)}</strong></p>
    </div>
  );
}

/** What a finished payment cost on top of the amount, for receipts. */
export const receiptCosts = (r) => (BigInt(r.feeMinor) + BigInt(r.providerChargeMinor || '0') + BigInt(r.oneTimeFeeMinor || '0')).toString();
