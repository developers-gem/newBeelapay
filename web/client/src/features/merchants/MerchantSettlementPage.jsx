import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useMerchant } from './useMerchant.js';
import { MerchantNavTabs } from './MerchantNavTabs.jsx';
import { NoMerchantYet } from './NoMerchantYet.jsx';
import { fetchSettlementBalance, fetchMerchantSettlements, fetchMerchantTransactions, requestRefund, fetchRefundRequests } from './merchants.api.js';

/** Settlement (Phase I brief): settlement balance, settled-payment history, and filing a refund request against a settled payment. */
export function MerchantSettlementPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { merchant, merchantId } = useMerchant();
  const [balanceCurrency, setBalanceCurrency] = useState('SSP');
  const [refundForm, setRefundForm] = useState({ paymentId: '', amount: '', reason: '' });

  const { data: balance } = useQuery({
    queryKey: ['merchant-balance', merchantId, balanceCurrency],
    queryFn: () => fetchSettlementBalance(merchantId, balanceCurrency),
    enabled: Boolean(merchantId) && merchant?.status === 'active',
  });
  const { data: settlements, isLoading, error, refetch } = useQuery({
    queryKey: ['merchant-settlements', merchantId],
    queryFn: () => fetchMerchantSettlements(merchantId),
    enabled: Boolean(merchantId),
  });
  const { data: transactions } = useQuery({
    queryKey: ['merchant-transactions', merchantId],
    queryFn: () => fetchMerchantTransactions(merchantId),
    enabled: Boolean(merchantId),
  });
  const { data: refundRequests } = useQuery({
    queryKey: ['merchant-refund-requests', merchantId],
    queryFn: () => fetchRefundRequests(merchantId),
    enabled: Boolean(merchantId),
  });

  const fileRefund = useMutation({
    mutationFn: () =>
      requestRefund(merchantId, {
        paymentId: refundForm.paymentId,
        amountMinor: String(Math.round(parseFloat(refundForm.amount || '0') * 100)),
        reason: refundForm.reason,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchant-refund-requests', merchantId] });
      setRefundForm({ paymentId: '', amount: '', reason: '' });
      showToast({ tone: 'success', message: 'Refund request filed — finance/compliance will decide it.' });
    },
  });

  if (!merchant) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">Settlement</h1>
        <MerchantNavTabs />
        <NoMerchantYet />
      </AppShell>
    );
  }

  const settledTransactions = (transactions || []).filter((p) => p.status === 'settled');

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Settlement</h1>
      <MerchantNavTabs />

      {merchant.status === 'active' && (
        <div className="card mt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-brand-900">Settlement balance</h2>
            <select className="input-field w-28" value={balanceCurrency} onChange={(e) => setBalanceCurrency(e.target.value)}>
              {merchant.settlementCurrencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-3 text-3xl font-semibold text-brand-900">{formatCurrency(balance?.ledgerMinor, balanceCurrency)}</p>
        </div>
      )}

      <div className="card mt-6">
        <h2 className="text-lg font-semibold text-brand-900">Settlement history</h2>
        <p className="mt-1 text-sm text-ink-500">{(settlements || []).length} settled payment(s) in the current window.</p>
        <DataTable
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          rows={settlements || []}
          pageSize={10}
          emptyTitle="No settlements yet"
          columns={[
            { key: 'createdAt', header: 'Date', render: (s) => formatDateTime(s.createdAt || s.updatedAt) },
            { key: 'amount', header: 'Amount', align: 'right', render: (s) => formatCurrency(s.netMinor ?? s.amountMinor, s.currency) },
            { key: 'status', header: 'Status', render: (s) => plain(s.status || 'settled') },
          ]}
        />
      </div>

      <div className="card mt-6">
        <h2 className="text-lg font-semibold text-brand-900">Refund requests</h2>
        <p className="mt-1 text-sm text-ink-500">Ask here and our finance team decides, usually the same day.</p>
        <form
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            fileRefund.mutate();
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Payment</span>
            <select className="input-field" value={refundForm.paymentId} onChange={(e) => setRefundForm((f) => ({ ...f, paymentId: e.target.value }))} required>
              <option value="" disabled>
                Select a settled payment
              </option>
              {settledTransactions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.receiptNumber} — {formatCurrency(t.amountMinor, t.currency)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Amount to refund</span>
            <input className="input-field" type="number" step="0.01" min="0" value={refundForm.amount} onChange={(e) => setRefundForm((f) => ({ ...f, amount: e.target.value }))} required />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-medium text-ink-700">Reason</span>
            <input className="input-field" value={refundForm.reason} onChange={(e) => setRefundForm((f) => ({ ...f, reason: e.target.value }))} required />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" variant="secondary" loading={fileRefund.isPending}>
              File refund request
            </Button>
            {fileRefund.isError && <span className="ml-3 text-sm text-danger">{fileRefund.error?.friendlyMessage || 'Could not file request'}</span>}
          </div>
        </form>

        <ul className="mt-4 divide-y divide-ink-100">
          {(refundRequests || []).map((r) => (
            <li key={r.id} className="py-2 text-sm">
              <span className="font-medium text-ink-900">{formatCurrency(r.amountMinor, merchant.settlementCurrencies[0])}</span> — {r.reason} —{' '}
              <span className="font-medium">{plain(r.status).toLowerCase()}</span>
            </li>
          ))}
          {refundRequests && refundRequests.length === 0 && <li className="py-2 text-sm text-ink-500">No refund requests filed yet.</li>}
        </ul>
      </div>
    </AppShell>
  );
}

export default MerchantSettlementPage;
