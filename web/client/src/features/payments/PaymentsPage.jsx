import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { Badge } from '../../components/Badge.jsx';
import { SuccessState } from '../../components/States.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useIdempotencyKey } from '../../hooks/useIdempotencyKey.js';
import { fetchWallets } from '../wallet/wallet.api.js';
import { PaymentCostNote, receiptCosts } from './PaymentCostNote.jsx';
import { fetchBeneficiaries, fetchPayments, initiatePayment, confirmPayment, fetchReceipt } from './payments.api.js';

const BENEFICIARY_TYPES = {
  internal: 'Another BeelaPay customer',
  bank_ssipss: 'Bank / SSIPSS',
  mobile_money_momo: 'MoMo mobile money',
  mobile_money_mgurush: 'mGurush mobile money',
};

const PAYMENT_TYPES = [
  { value: 'wallet_transfer', label: 'Between my own wallets' },
  { value: 'p2p_transfer', label: 'To another BeelaPay customer' },
  { value: 'external_payout', label: 'External payout (bank / mobile money)' },
];

const EMPTY_FORM = { type: 'wallet_transfer', sourceWalletId: '', destinationWalletId: '', beneficiaryId: '', amount: '', currency: 'SSP', memo: '' };

/**
 * "Transfers" (Phase I brief): send money between wallets, to another
 * customer, or out to a bank/mobile-money beneficiary. Beneficiary
 * management, the full transaction list and notifications now have their
 * own dedicated screens (BeneficiariesPage, TransactionHistoryPage,
 * NotificationsPage) — this page used to combine all four, which made the
 * brief's named "Beneficiaries"/"Transaction history"/"Notifications"
 * screens unreachable as distinct destinations.
 */
export function PaymentsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { getKey, reset: resetIdempotencyKey } = useIdempotencyKey();

  const { data: wallets } = useQuery({ queryKey: ['wallets'], queryFn: fetchWallets });
  const { data: beneficiaries } = useQuery({ queryKey: ['beneficiaries'], queryFn: fetchBeneficiaries });
  const { data: payments } = useQuery({ queryKey: ['payments'], queryFn: fetchPayments, refetchInterval: 5000 });

  const [paymentForm, setPaymentForm] = useState(EMPTY_FORM);
  const [activePaymentId, setActivePaymentId] = useState(null);
  const [pin, setPin] = useState('');
  const [justSettled, setJustSettled] = useState(null);

  const sendPayment = useMutation({
    mutationFn: () =>
      initiatePayment(
        {
          type: paymentForm.type,
          sourceWalletId: paymentForm.sourceWalletId,
          destinationWalletId: paymentForm.type !== 'external_payout' && paymentForm.destinationWalletId ? paymentForm.destinationWalletId : undefined,
          beneficiaryId: paymentForm.type !== 'wallet_transfer' && paymentForm.beneficiaryId ? paymentForm.beneficiaryId : undefined,
          amountMinor: String(Math.round(parseFloat(paymentForm.amount || '0') * 100)),
          currency: paymentForm.currency,
          memo: paymentForm.memo || undefined,
        },
        getKey(),
      ),
    onSuccess: (payment) => {
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      setActivePaymentId(payment.id);
      // The payment is "validated", never "settled", at this point — the
      // brief: "Never optimistically display a successful payment before
      // the backend confirms its financial status." The PIN-confirm step
      // below is what actually moves money; this toast only confirms the
      // request was accepted for processing, not that it succeeded.
      showToast({ tone: 'info', title: 'Payment awaiting confirmation', message: 'Enter your transaction PIN to complete it.' });
    },
    meta: { suppressErrorToast: false },
  });

  const confirm = useMutation({
    mutationFn: () => confirmPayment(activePaymentId, pin),
    onSuccess: (payment) => {
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['wallets'] });
      setPin('');
      setActivePaymentId(null);
      setPaymentForm(EMPTY_FORM);
      resetIdempotencyKey();
      // Confirmation screen (redesign brief), shown only once the backend
      // has actually returned the settled payment — never shown
      // optimistically before this callback fires.
      if (payment.status === 'settled') setJustSettled(payment);
      showToast({
        tone: payment.status === 'settled' ? 'success' : 'info',
        title: payment.status === 'settled' ? 'Payment sent' : 'Payment submitted',
        message: payment.status === 'settled' ? `${formatCurrency(payment.amountMinor, payment.currency)} sent.` : 'It is now under review.',
      });
    },
  });

  const viewReceipt = useMutation({ mutationFn: (paymentId) => fetchReceipt(paymentId), meta: { suppressErrorToast: true } });

  const sourceWallets = wallets || [];
  const internalBeneficiaries = (beneficiaries || []).filter((b) => b.type === 'internal');
  const externalBeneficiaries = (beneficiaries || []).filter((b) => b.type !== 'internal');
  const recentPayments = (payments || []).slice(0, 5);
  const activePayment = (payments || []).find((p) => p.id === activePaymentId);

  return (
    <AppShell>
      <PageHeader
        title="Transfers"
        description="Send money between your own wallets, to another BeelaPay customer, or out to a bank/mobile-money account."
      />

      {justSettled && (
        <div className="section-card mt-6">
          <SuccessState
            title="Payment sent"
            description={`${formatCurrency(justSettled.amountMinor, justSettled.currency)} was sent successfully.`}
            details={
              <dl className="grid grid-cols-2 gap-2">
                <dt className="text-ink-500">Reference</dt>
                <dd className="text-right font-medium">{justSettled.id}</dd>
                <dt className="text-ink-500">Type</dt>
                <dd className="text-right font-medium capitalize">{plain(justSettled.type)}</dd>
              </dl>
            }
            primaryAction={
              <Button onClick={() => setJustSettled(null)}>Send another transfer</Button>
            }
            secondaryAction={
              <Link to="/transactions" className="btn-secondary">
                View transaction history
              </Link>
            }
          />
        </div>
      )}

      <div className="section-card mt-6" hidden={Boolean(justSettled)}>
        <h2 className="text-lg font-semibold text-brand-900">Send a payment</h2>
        <form
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            sendPayment.mutate();
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Payment type</span>
            <select
              className="input-field"
              value={paymentForm.type}
              onChange={(e) => setPaymentForm((f) => ({ ...f, type: e.target.value, destinationWalletId: '', beneficiaryId: '' }))}
            >
              {PAYMENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">From wallet</span>
            <select
              className="input-field"
              value={paymentForm.sourceWalletId}
              onChange={(e) => {
                const wallet = sourceWallets.find((w) => w.id === e.target.value);
                setPaymentForm((f) => ({ ...f, sourceWalletId: e.target.value, currency: wallet?.currency || f.currency }));
              }}
              required
            >
              <option value="" disabled>
                Select wallet
              </option>
              {sourceWallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.currency} {w.visibility === 'shared' ? '(family shared)' : '(private)'}
                </option>
              ))}
            </select>
          </label>

          {paymentForm.type === 'wallet_transfer' && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">To wallet ID (your own, or family shared)</span>
              <input
                className="input-field"
                value={paymentForm.destinationWalletId}
                onChange={(e) => setPaymentForm((f) => ({ ...f, destinationWalletId: e.target.value }))}
                required
              />
            </label>
          )}

          {paymentForm.type === 'p2p_transfer' && (
            <>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium text-ink-700">Saved beneficiary (optional)</span>
                <select
                  className="input-field"
                  value={paymentForm.beneficiaryId}
                  onChange={(e) => setPaymentForm((f) => ({ ...f, beneficiaryId: e.target.value, destinationWalletId: '' }))}
                >
                  <option value="">— choose a destination wallet ID instead —</option>
                  {internalBeneficiaries.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </label>
              {!paymentForm.beneficiaryId && (
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium text-ink-700">Destination wallet ID</span>
                  <input
                    className="input-field"
                    value={paymentForm.destinationWalletId}
                    onChange={(e) => setPaymentForm((f) => ({ ...f, destinationWalletId: e.target.value }))}
                  />
                </label>
              )}
            </>
          )}

          {paymentForm.type === 'external_payout' && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Beneficiary</span>
              <select
                className="input-field"
                value={paymentForm.beneficiaryId}
                onChange={(e) => setPaymentForm((f) => ({ ...f, beneficiaryId: e.target.value }))}
                required
              >
                <option value="" disabled>
                  Select a saved beneficiary
                </option>
                {externalBeneficiaries.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label} ({BENEFICIARY_TYPES[b.type] || b.type})
                  </option>
                ))}
              </select>
              {externalBeneficiaries.length === 0 && (
                <span className="text-xs text-ink-500">No external beneficiaries saved yet — add one on the Beneficiaries page.</span>
              )}
            </label>
          )}

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Amount ({paymentForm.currency})</span>
            <input
              className="input-field"
              type="number"
              step="0.01"
              min="0"
              value={paymentForm.amount}
              onChange={(e) => setPaymentForm((f) => ({ ...f, amount: e.target.value }))}
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Memo (optional)</span>
            <input className="input-field" value={paymentForm.memo} onChange={(e) => setPaymentForm((f) => ({ ...f, memo: e.target.value }))} />
          </label>

          <div className="sm:col-span-2">
            <Button type="submit" loading={sendPayment.isPending} disabled={Boolean(activePaymentId)}>
              Initiate payment
            </Button>
            {sendPayment.isError && (
              <span className="ml-3 text-sm text-danger">{sendPayment.error?.friendlyMessage || 'Could not initiate payment'}</span>
            )}
          </div>
        </form>

        {activePaymentId && activePayment && (
          <div className="mt-6 rounded-card border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-ink-900">
              Confirm {formatCurrency(activePayment.amountMinor, activePayment.currency)} with your transaction PIN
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
              <button
                type="button"
                className="text-sm text-ink-500 underline"
                onClick={() => {
                  setActivePaymentId(null);
                  setPin('');
                }}
              >
                Do this later
              </button>
            </form>
            {confirm.isError && <p className="mt-2 text-sm text-danger">{confirm.error?.friendlyMessage || 'Confirmation failed'}</p>}
          </div>
        )}
      </div>

      <div className="section-card mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand-900">Recent payments</h2>
          <Link to="/transactions" className="text-sm font-medium text-brand-700">
            View full history →
          </Link>
        </div>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-ink-500">
            <tr>
              <th className="pb-2">Date</th>
              <th className="pb-2">What</th>
              <th className="pb-2 text-right">Amount</th>
              <th className="pb-2">Status</th>
              <th className="pb-2">Receipt</th>
            </tr>
          </thead>
          <tbody>
            {recentPayments.map((p) => (
              <tr key={p.id} className="border-t border-ink-100 align-top">
                <td className="py-2">{formatDateTime(p.createdAt)}</td>
                <td className="py-2">
                  {plain(p.type)}
                </td>
                <td className="figure py-2 text-right">{formatCurrency(p.amountMinor, p.currency)}</td>
                <td className="py-2"><Badge status={p.status} /></td>
                <td className="py-2">
                  {p.status === 'settled' ? (
                    <button className="text-brand-700" onClick={() => viewReceipt.mutate(p.id)}>
                      View receipt
                    </button>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
            {payments && recentPayments.length === 0 && (
              <tr>
                <td colSpan={5} className="py-4 text-center text-ink-500">
                  No payments yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {viewReceipt.data && (
          <div className="mt-4 rounded-card border border-ink-100 bg-surface-50 p-4 text-sm">
            <p className="font-semibold text-ink-900">Receipt {viewReceipt.data.receiptNumber}</p>
            <p className="mt-1 text-ink-500">
              {formatCurrency(viewReceipt.data.amountMinor, viewReceipt.data.currency)} (fee{' '}
              {formatCurrency(receiptCosts(viewReceipt.data), viewReceipt.data.currency)}) by {plain(viewReceipt.data.rail).toLowerCase()}
            </p>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default PaymentsPage;
