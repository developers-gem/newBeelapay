import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { Badge } from '../../components/Badge.jsx';
import { useToast } from '../../components/Toast.jsx';
import { fetchPayments, confirmPayment, fetchReceipt } from './payments.api.js';
import { receiptCosts } from './PaymentCostNote.jsx';

const STATUSES = ['validated', 'processing', 'settled', 'under_review', 'failed', 'rejected', 'reversed', 'pending'];

/**
 * Transaction history (Phase I brief): the full, filterable list of the
 * customer's own payments, split out of the old combined PaymentsPage so
 * it is its own reachable screen rather than bundled with the send-money
 * form. Still lets a "validated" payment be confirmed with a PIN here too
 * — a person may navigate away from Transfers before confirming and come
 * back to finish it from here.
 */
export function TransactionHistoryPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState('');
  const [pinDrafts, setPinDrafts] = useState({});
  const [receipts, setReceipts] = useState({});

  const { data: payments, isLoading, error, refetch } = useQuery({ queryKey: ['payments'], queryFn: fetchPayments, refetchInterval: 10000 });

  const confirm = useMutation({
    mutationFn: ({ paymentId, pin }) => confirmPayment(paymentId, pin),
    onSuccess: (payment, { paymentId }) => {
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['wallets'] });
      setPinDrafts((d) => ({ ...d, [paymentId]: '' }));
      showToast({
        tone: payment.status === 'settled' ? 'success' : 'info',
        message: payment.status === 'settled' ? 'Payment confirmed and settled.' : 'Payment submitted for review.',
      });
    },
  });

  const viewReceipt = useMutation({
    mutationFn: (paymentId) => fetchReceipt(paymentId),
    onSuccess: (receipt, paymentId) => setReceipts((r) => ({ ...r, [paymentId]: receipt })),
    meta: { suppressErrorToast: true },
  });

  const filtered = (payments || []).filter((p) => !statusFilter || p.status === statusFilter);

  return (
    <AppShell>
      <PageHeader
        title="Transaction history"
        description="Every payment you have sent or received, with status, receipts, and any pending PIN confirmation."
      />

      <div className="section-card mt-6">
        <DataTable
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          rows={filtered}
          pageSize={15}
          emptyTitle="No payments match this filter"
          searchPlaceholder="Search by memo or rail"
          searchableText={(p) => `${p.memo || ''} ${plain(p.rail)} ${plain(p.type)}`}
          filters={
            <select className="input-field w-48" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {plain(s)}
                </option>
              ))}
            </select>
          }
          columns={[
            { key: 'createdAt', header: 'Date', render: (p) => formatDateTime(p.createdAt) },
            { key: 'type', header: 'What', render: (p) => <>{plain(p.type)}<span className="block text-xs text-ink-500">{p.memo || plain(p.rail)}</span></> },
            { key: 'amount', header: 'Amount', align: 'right', render: (p) => <span className="figure">{formatCurrency(p.amountMinor, p.currency)}</span> },
            { key: 'status', header: 'Status', render: (p) => <Badge status={p.status} /> },
            {
              key: 'action',
              header: 'Action',
              render: (p) => (
                <div>
                  {p.status === 'validated' && (
                    <form
                      className="flex items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        confirm.mutate({ paymentId: p.id, pin: pinDrafts[p.id] || '' });
                      }}
                    >
                      <input
                        className="input-field w-24"
                        type="password"
                        inputMode="numeric"
                        placeholder="PIN"
                        value={pinDrafts[p.id] || ''}
                        onChange={(e) => setPinDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                        required
                      />
                      <Button type="submit" variant="secondary" loading={confirm.isPending}>
                        Confirm
                      </Button>
                    </form>
                  )}
                  {p.status === 'settled' &&
                    (receipts[p.id] ? (
                      <span className="text-xs text-ink-500">
                        Receipt {receipts[p.id].receiptNumber} — fee {formatCurrency(receiptCosts(receipts[p.id]), receipts[p.id].currency)}
                      </span>
                    ) : (
                      <button className="text-brand-700" onClick={() => viewReceipt.mutate(p.id)}>
                        View receipt
                      </button>
                    ))}
                  {p.status === 'under_review' && <span className="text-ink-500">Awaiting compliance review</span>}
                  {!['validated', 'settled', 'under_review'].includes(p.status) && '—'}
                </div>
              ),
            },
          ]}
        />
        {confirm.isError && <p className="mt-2 text-sm text-danger">{confirm.error?.friendlyMessage || 'Confirmation failed'}</p>}
      </div>
    </AppShell>
  );
}

export default TransactionHistoryPage;
