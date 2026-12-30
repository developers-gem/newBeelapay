import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useMerchant } from './useMerchant.js';
import { MerchantNavTabs } from './MerchantNavTabs.jsx';
import { NoMerchantYet } from './NoMerchantYet.jsx';
import { createPaymentRequest, fetchPaymentRequests, fetchPaymentRequestQr, cancelPaymentRequest } from './merchants.api.js';

/** QR payment requests (Phase I brief): generate and manage dynamic QR payment requests. */
export function MerchantPaymentRequestsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { merchant, merchantId } = useMerchant();
  const [requestForm, setRequestForm] = useState({ currency: 'SSP', amount: '', memo: '', open: false });
  const [openQrRequestId, setOpenQrRequestId] = useState(null);
  const [pendingCancelId, setPendingCancelId] = useState(null);

  const { data: paymentRequests, isLoading, error, refetch } = useQuery({
    queryKey: ['merchant-payment-requests', merchantId],
    queryFn: () => fetchPaymentRequests(merchantId),
    enabled: Boolean(merchantId),
  });
  const { data: qrImage } = useQuery({
    queryKey: ['merchant-payment-request-qr', openQrRequestId],
    queryFn: () => fetchPaymentRequestQr(openQrRequestId),
    enabled: Boolean(openQrRequestId),
  });

  const createRequest = useMutation({
    mutationFn: () =>
      createPaymentRequest(merchantId, {
        currency: requestForm.currency,
        amountMinor: requestForm.open ? undefined : String(Math.round(parseFloat(requestForm.amount || '0') * 100)),
        memo: requestForm.memo || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchant-payment-requests', merchantId] });
      setRequestForm({ currency: 'SSP', amount: '', memo: '', open: false });
      showToast({ tone: 'success', message: 'Payment request created.' });
    },
  });

  const cancelRequest = useMutation({
    mutationFn: (requestId) => cancelPaymentRequest(requestId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchant-payment-requests', merchantId] });
      setPendingCancelId(null);
      showToast({ tone: 'success', message: 'Payment request cancelled.' });
    },
  });

  if (!merchant) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">QR payment requests</h1>
        <MerchantNavTabs />
        <NoMerchantYet />
      </AppShell>
    );
  }

  if (merchant.status !== 'active') {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">QR payment requests</h1>
        <MerchantNavTabs />
        <p className="mt-6 text-sm text-ink-500">Payment requests are available once your merchant account is active.</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">QR payment requests</h1>
      <MerchantNavTabs />

      <div className="card mt-6">
        <h2 className="text-lg font-semibold text-brand-900">Generate a new request</h2>
        <form
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            createRequest.mutate();
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Currency</span>
            <select className="input-field" value={requestForm.currency} onChange={(e) => setRequestForm((f) => ({ ...f, currency: e.target.value }))}>
              {merchant.settlementCurrencies.map((c) => (
                <option key={c} value={c}>
                  {plain(c)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={requestForm.open} onChange={(e) => setRequestForm((f) => ({ ...f, open: e.target.checked }))} />
            <span className="font-medium text-ink-700">Open amount (customer enters it)</span>
          </label>
          {!requestForm.open && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Amount ({requestForm.currency})</span>
              <input className="input-field" type="number" step="0.01" min="0" value={requestForm.amount} onChange={(e) => setRequestForm((f) => ({ ...f, amount: e.target.value }))} required={!requestForm.open} />
            </label>
          )}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Memo (optional)</span>
            <input className="input-field" value={requestForm.memo} onChange={(e) => setRequestForm((f) => ({ ...f, memo: e.target.value }))} />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" loading={createRequest.isPending}>
              Generate QR payment request
            </Button>
            {createRequest.isError && <span className="ml-3 text-sm text-danger">{createRequest.error?.friendlyMessage || 'Could not create request'}</span>}
          </div>
        </form>
      </div>

      <div className="card mt-6">
        <DataTable
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          rows={paymentRequests || []}
          emptyTitle="No payment requests yet"
          searchPlaceholder="Search by reference"
          searchableText={(r) => r.reference}
          columns={[
            { key: 'reference', header: 'Reference', className: 'figure' },
            { key: 'amount', header: 'Amount', align: 'right', render: (r) => (r.amountMinor ? formatCurrency(r.amountMinor, r.currency) : 'Open') },
            { key: 'status', header: 'Status', render: (r) => plain(r.status) },
            { key: 'expiresAt', header: 'Expires', render: (r) => formatDateTime(r.expiresAt) },
            {
              key: 'action',
              header: 'Action',
              render: (r) => (
                <div>
                  <div className="flex gap-3">
                    <button className="text-brand-700" onClick={() => setOpenQrRequestId(openQrRequestId === r.id ? null : r.id)}>
                      {openQrRequestId === r.id ? 'Hide QR' : 'Show QR'}
                    </button>
                    {r.status === 'active' && (
                      <button className="text-danger" onClick={() => setPendingCancelId(r.id)}>
                        Cancel
                      </button>
                    )}
                  </div>
                  {openQrRequestId === r.id && qrImage && (
                    <img src={qrImage.qrImageDataUrl} alt={`QR code for payment request ${r.reference}`} className="mt-2 h-40 w-40" />
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>

      <ConfirmDialog
        open={Boolean(pendingCancelId)}
        title="Cancel this payment request?"
        description="Customers will no longer be able to pay it once cancelled."
        confirmLabel="Cancel request"
        tone="danger"
        loading={cancelRequest.isPending}
        onConfirm={() => cancelRequest.mutate(pendingCancelId)}
        onCancel={() => setPendingCancelId(null)}
      />
    </AppShell>
  );
}

export default MerchantPaymentRequestsPage;
