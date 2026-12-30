import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useIdempotencyKey } from '../../hooks/useIdempotencyKey.js';
import { fetchWallets } from '../wallet/wallet.api.js';
import { resolvePaymentRequest } from '../merchants/merchants.api.js';
import { PaymentCostNote } from './PaymentCostNote.jsx';
import { initiatePayment, confirmPayment } from './payments.api.js';

/**
 * QR payments (Phase I brief: customer-facing "QR payments" screen). A
 * browser has no reliable, permission-free camera-scanning API, so — same
 * as the existing "pay by code" fallback merchants.api.js already
 * documents — this reads the short reference/request id a customer would
 * get from a merchant's QR code or typed share, resolves it, and completes
 * the same `merchant_payment` flow the backend already exposes (Module
 * M08) rather than inventing a second payment path.
 */
export function QrPaymentsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { getKey, reset: resetIdempotencyKey } = useIdempotencyKey();

  const [code, setCode] = useState('');
  const [resolved, setResolved] = useState(null);
  const [sourceWalletId, setSourceWalletId] = useState('');
  const [openAmount, setOpenAmount] = useState('');
  const [activePayment, setActivePayment] = useState(null);
  const [pin, setPin] = useState('');

  const { data: wallets } = useQuery({ queryKey: ['wallets'], queryFn: fetchWallets });

  const resolve = useMutation({
    mutationFn: () => resolvePaymentRequest({ reference: code.trim() }),
    onSuccess: (data) => setResolved(data),
    meta: { suppressErrorToast: true },
  });

  const pay = useMutation({
    mutationFn: () => {
      const amountMinor = resolved.amountMinor || String(Math.round(parseFloat(openAmount || '0') * 100));
      return initiatePayment(
        {
          type: 'merchant_payment',
          sourceWalletId,
          merchantPaymentRequestId: resolved.id,
          amountMinor: resolved.amountMinor ? undefined : amountMinor,
          currency: resolved.amountMinor ? undefined : resolved.currency,
        },
        getKey(),
      );
    },
    onSuccess: (payment) => {
      setActivePayment(payment);
      showToast({ tone: 'info', title: 'Payment awaiting confirmation', message: 'Enter your transaction PIN to complete it.' });
    },
  });

  const confirm = useMutation({
    mutationFn: () => confirmPayment(activePayment.id, pin),
    onSuccess: (payment) => {
      queryClient.invalidateQueries({ queryKey: ['wallets'] });
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      setPin('');
      setActivePayment(null);
      setResolved(null);
      setCode('');
      resetIdempotencyKey();
      showToast({
        tone: payment.status === 'settled' ? 'success' : 'info',
        title: payment.status === 'settled' ? 'Payment sent' : 'Payment submitted',
        message: payment.status === 'settled' ? `${formatCurrency(payment.amountMinor, payment.currency)} paid.` : 'It is now under review.',
      });
    },
  });

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">QR payments</h1>
      <p className="mt-1 text-sm text-ink-500">Pay a merchant by entering the payment reference from their QR code or sales counter.</p>

      {!activePayment && (
        <div className="card mt-6 max-w-lg">
          <h2 className="text-lg font-semibold text-brand-900">Enter a payment reference</h2>
          <form
            className="mt-4 flex gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              resolve.mutate();
            }}
          >
            <input
              className="input-field flex-1"
              placeholder="e.g. BPQ-A1B2C3D4E5F6"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setResolved(null);
              }}
              required
            />
            <Button type="submit" loading={resolve.isPending}>
              Look up
            </Button>
          </form>
          {resolve.isError && <p className="mt-2 text-sm text-danger">{resolve.error?.friendlyMessage || 'Could not find that payment request.'}</p>}

          {resolved && (
            <div className="mt-5 rounded-card border border-ink-100 bg-surface-50 p-4">
              <p className="font-semibold text-ink-900">{resolved.merchantName}</p>
              {resolved.amountMinor ? (
                <p className="mt-1 text-2xl font-semibold text-brand-900">{formatCurrency(resolved.amountMinor, resolved.currency)}</p>
              ) : (
                <p className="mt-1 text-sm text-ink-500">Open amount — you choose how much to pay.</p>
              )}
              {resolved.memo && <p className="mt-1 text-sm text-ink-500">{resolved.memo}</p>}

              {!resolved.payable ? (
                <p className="mt-3 text-sm text-danger">
                  This payment request is {resolved.status} and can no longer be paid.
                </p>
              ) : (
                <form
                  className="mt-4 grid grid-cols-1 gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    pay.mutate();
                  }}
                >
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="font-medium text-ink-700">Pay from wallet</span>
                    <select className="input-field" value={sourceWalletId} onChange={(e) => setSourceWalletId(e.target.value)} required>
                      <option value="" disabled>
                        Select wallet
                      </option>
                      {(wallets || [])
                        .filter((w) => !resolved.currency || w.currency === resolved.currency)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.currency} {w.visibility === 'shared' ? '(family shared)' : '(private)'}
                          </option>
                        ))}
                    </select>
                  </label>
                  {!resolved.amountMinor && (
                    <label className="flex flex-col gap-1 text-sm">
                      <span className="font-medium text-ink-700">Amount ({resolved.currency})</span>
                      <input className="input-field" type="number" step="0.01" min="0" value={openAmount} onChange={(e) => setOpenAmount(e.target.value)} required />
                    </label>
                  )}
                  <Button type="submit" loading={pay.isPending}>
                    Pay {resolved.merchantName}
                  </Button>
                  {pay.isError && <p className="text-sm text-danger">{pay.error?.friendlyMessage || 'Could not start payment'}</p>}
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {activePayment && (
        <div className="card mt-6 max-w-lg border border-amber-200 bg-amber-50">
          <p className="text-sm font-semibold text-ink-900">
            Confirm {formatCurrency(activePayment.amountMinor, activePayment.currency)} to {resolved?.merchantName} with your transaction PIN
          </p>
          <PaymentCostNote payment={activePayment} />
          <form
            className="mt-3 flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              confirm.mutate();
            }}
          >
            <input
              className="input-field w-32"
              type="password"
              inputMode="numeric"
              placeholder="PIN"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              required
              autoFocus
            />
            <Button type="submit" loading={confirm.isPending}>
              Confirm payment
            </Button>
          </form>
          {confirm.isError && <p className="mt-2 text-sm text-danger">{confirm.error?.friendlyMessage || 'Confirmation failed'}</p>}
        </div>
      )}
    </AppShell>
  );
}

export default QrPaymentsPage;
