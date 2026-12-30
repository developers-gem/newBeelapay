import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, minorToDisplay, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import {
  adminFetchMerchants,
  adminDecideKyb,
  adminSetMerchantStatus,
  adminFetchRefundRequests,
  adminDecideRefundRequest,
  adminFetchSmsConfig,
  adminSetSmsConfig,
  adminFetchSmsMessages,
  adminFetchUssdSessions,
  adminFetchMerchantTransactions,
  adminFetchMerchantSettlements,
  adminFetchMerchantBalance,
} from './merchants.api.js';

// Module M10 added merchant_operator (merchant review/KYB) and finance_approver
// (a ledger viewer) — these mirror the server's MERCHANT_REVIEWER_ROLES/LEDGER_VIEWER_ROLES exactly.
const MERCHANT_REVIEWER_ROLES = ['compliance', 'merchant_operator', 'admin', 'super_admin'];
const FINANCE_ROLES = ['finance_operator', 'admin', 'super_admin'];
const LEDGER_VIEWER_ROLES = ['finance_operator', 'finance_approver', 'compliance', 'admin', 'super_admin'];
const SMS_MODES = ['success', 'failure', 'delayed', 'outage'];


/**
 * Merchant approval workflow + SMS gateway / USSD session monitoring
 * (Modules M08/M09), mirroring AdminPaymentsPage's dashboard pattern.
 */
export function AdminMerchantsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const canReviewKyb = (user?.roles || []).some((r) => MERCHANT_REVIEWER_ROLES.includes(r));
  const canOperate = (user?.roles || []).some((r) => FINANCE_ROLES.includes(r));
  const canView = (user?.roles || []).some((r) => LEDGER_VIEWER_ROLES.includes(r));

  const [statusFilter, setStatusFilter] = useState('');
  const [noteDrafts, setNoteDrafts] = useState({});
  const [smsModeDraft, setSmsModeDraft] = useState('');
  const [smsDelayDraft, setSmsDelayDraft] = useState('');
  const [expandedMerchantId, setExpandedMerchantId] = useState('');
  const [pendingKyb, setPendingKyb] = useState(null); // { merchantId, decision, businessName }
  const [pendingStatus, setPendingStatus] = useState(null); // { merchantId, status, businessName }
  const [pendingRefund, setPendingRefund] = useState(null); // { requestId, decision }

  const { data: merchants, refetch: refetchMerchants } = useQuery({
    queryKey: ['admin-merchants', statusFilter],
    queryFn: () => adminFetchMerchants({ status: statusFilter || undefined }),
    enabled: canReviewKyb,
  });
  const { data: refundRequests, refetch: refetchRefundRequests } = useQuery({
    queryKey: ['admin-refund-requests'],
    queryFn: () => adminFetchRefundRequests('pending'),
    enabled: canOperate,
  });
  const { data: smsConfig } = useQuery({ queryKey: ['admin-sms-config'], queryFn: adminFetchSmsConfig, enabled: canView });
  const { data: smsMessages } = useQuery({ queryKey: ['admin-sms-messages'], queryFn: () => adminFetchSmsMessages({ limit: 20 }), enabled: canView });
  const { data: ussdSessions } = useQuery({ queryKey: ['admin-ussd-sessions'], queryFn: () => adminFetchUssdSessions({ limit: 20 }), enabled: canView });
  const { data: merchantBalance } = useQuery({
    queryKey: ['admin-merchant-balance', expandedMerchantId],
    queryFn: () => adminFetchMerchantBalance(expandedMerchantId, 'SSP'),
    enabled: canReviewKyb && Boolean(expandedMerchantId),
  });
  const { data: merchantTransactions } = useQuery({
    queryKey: ['admin-merchant-transactions', expandedMerchantId],
    queryFn: () => adminFetchMerchantTransactions(expandedMerchantId),
    enabled: canReviewKyb && Boolean(expandedMerchantId),
  });
  const { data: merchantSettlements } = useQuery({
    queryKey: ['admin-merchant-settlements', expandedMerchantId],
    queryFn: () => adminFetchMerchantSettlements(expandedMerchantId),
    enabled: canReviewKyb && Boolean(expandedMerchantId),
  });

  const decideKyb = useMutation({
    mutationFn: ({ merchantId, decision }) => adminDecideKyb(merchantId, decision, noteDrafts[merchantId]),
    onSuccess: () => {
      refetchMerchants();
      setPendingKyb(null);
      showToast({ tone: 'success', message: 'KYB decision recorded.' });
    },
  });
  const setMerchantStatus = useMutation({
    mutationFn: ({ merchantId, status }) => adminSetMerchantStatus(merchantId, status, noteDrafts[merchantId]),
    onSuccess: () => {
      refetchMerchants();
      setPendingStatus(null);
      showToast({ tone: 'success', message: 'Merchant status updated.' });
    },
  });
  const decideRefund = useMutation({
    mutationFn: ({ requestId, decision }) => adminDecideRefundRequest(requestId, decision, noteDrafts[requestId]),
    onSuccess: () => {
      refetchRefundRequests();
      setPendingRefund(null);
      showToast({ tone: 'success', message: 'Refund decision recorded.' });
    },
  });
  const setSmsConfig = useMutation({
    mutationFn: () => adminSetSmsConfig(smsModeDraft || smsConfig?.mode, smsDelayDraft ? Number(smsDelayDraft) : smsConfig?.delayMs),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-sms-config'] }),
  });

  if (!canView && !canReviewKyb && !canOperate) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">Shops</h1>
        <p className="mt-2 text-sm text-danger">Your role does not have access to this dashboard.</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Shops</h1>
      <p className="mt-1 text-sm text-ink-500">
        Check new shops, decide on refunds and follow SMS and *247# use.
      </p>

      {canReviewKyb && (
        <div className="card mt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-brand-900">All shops</h2>
            <select className="input-field w-48" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {['pending_approval', 'active', 'suspended', 'rejected', 'closed'].map((s) => (
                <option key={s} value={s}>
                  {plain(s)}
                </option>
              ))}
            </select>
          </div>
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-ink-500">
              <tr>
                <th className="pb-2">Business</th>
                <th className="pb-2">Check</th>
                <th className="pb-2">Status</th>
                <th className="pb-2">Note</th>
                <th className="pb-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {(merchants || []).map((m) => (
                <tr key={m.id} className="border-t border-ink-100 align-top">
                  <td className="py-2 font-medium">{m.businessName}</td>
                  <td className="py-2">{plain(m.kybStatus)}</td>
                  <td className="py-2">{plain(m.status)}</td>
                  <td className="py-2">
                    <input
                      className="input-field"
                      placeholder="Note / reason"
                      value={noteDrafts[m.id] || ''}
                      onChange={(e) => setNoteDrafts((d) => ({ ...d, [m.id]: e.target.value }))}
                    />
                  </td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-2">
                      {m.kybStatus === 'under_review' && (
                        <>
                          <button
                            className="text-mint-ink"
                            onClick={() => setPendingKyb({ merchantId: m.id, decision: 'approve', businessName: m.businessName })}
                          >
                            Approve
                          </button>
                          <button
                            className="text-amber-600"
                            onClick={() => setPendingKyb({ merchantId: m.id, decision: 'request_more_info', businessName: m.businessName })}
                          >
                            Request info
                          </button>
                          <button
                            className="text-danger"
                            onClick={() => setPendingKyb({ merchantId: m.id, decision: 'reject', businessName: m.businessName })}
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {canOperate && m.status === 'active' && (
                        <button
                          className="text-danger"
                          onClick={() => setPendingStatus({ merchantId: m.id, status: 'suspended', businessName: m.businessName })}
                        >
                          Suspend
                        </button>
                      )}
                      {canOperate && m.status === 'suspended' && (
                        <button
                          className="text-mint-ink"
                          onClick={() => setPendingStatus({ merchantId: m.id, status: 'active', businessName: m.businessName })}
                        >
                          Reactivate
                        </button>
                      )}
                      <button
                        className="text-ink-700 underline"
                        onClick={() => setExpandedMerchantId(expandedMerchantId === m.id ? '' : m.id)}
                      >
                        {expandedMerchantId === m.id ? 'Hide financials' : 'View financials'}
                      </button>
                    </div>
                    {expandedMerchantId === m.id && (
                      <div className="mt-3 rounded-lg bg-surface-50 p-3 text-xs">
                        <p className="font-medium text-ink-700">
                          Settlement balance (SSP): <span className="figure">{merchantBalance?.ledgerMinor ?? '…'}</span>
                        </p>
                        <p className="mt-2 font-medium text-ink-700">Recent transactions</p>
                        <ul className="mt-1 space-y-1">
                          {(merchantTransactions || []).slice(0, 5).map((t) => (
                            <li key={t.id} className="text-ink-500">
                              {formatDateTime(t.createdAt)}  {plain(t.status).toLowerCase()} {formatCurrency(t.amountMinor, t.currency)}
                            </li>
                          ))}
                          {merchantTransactions && merchantTransactions.length === 0 && <li className="text-ink-500">None yet.</li>}
                        </ul>
                        <p className="mt-2 font-medium text-ink-700">Settlements: {(merchantSettlements || []).length}</p>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {merchants && merchants.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-ink-500">
                    No merchants match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {canOperate && (
        <div className="card mt-8">
          <h2 className="text-lg font-semibold text-brand-900">Pending merchant refund requests</h2>
          <p className="mt-1 text-sm text-ink-500">
            Approving a request only endorses it and files it to the Approvals list — a finance approver
            must still sign off before the refund actually moves money.
          </p>
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-ink-500">
              <tr>
                <th className="pb-2">Amount</th>
                <th className="pb-2">Reason</th>
                <th className="pb-2">Note</th>
                <th className="pb-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {(refundRequests || []).map((r) => (
                <tr key={r.id} className="border-t border-ink-100 align-top">
                  <td className="figure py-2">{minorToDisplay(r.amountMinor)}</td>
                  <td className="py-2 text-ink-500">{r.reason}</td>
                  <td className="py-2">
                    <input
                      className="input-field"
                      placeholder="Decision note"
                      value={noteDrafts[r.id] || ''}
                      onChange={(e) => setNoteDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                    />
                  </td>
                  <td className="py-2">
                    <div className="flex gap-2">
                      <button className="text-brand-700" onClick={() => setPendingRefund({ requestId: r.id, decision: 'approve' })}>
                        Endorse (sends to Approvals list)
                      </button>
                      <button className="text-danger" onClick={() => setPendingRefund({ requestId: r.id, decision: 'reject' })}>
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {refundRequests && refundRequests.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-ink-500">
                    Nothing pending.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {decideRefund.isSuccess && decideRefund.data?.approvalRequestId && (
            <p className="mt-2 text-sm text-mint-ink">
              Filed as approval request {decideRefund.data.approvalRequestId} — see the Approvals list.
            </p>
          )}
        </div>
      )}

      <div className="card mt-8">
        <h2 className="text-lg font-semibold text-brand-900">SMS messages (test version)</h2>
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Simulation mode</span>
            <select className="input-field" value={smsModeDraft || smsConfig?.mode || 'success'} onChange={(e) => setSmsModeDraft(e.target.value)}>
              {SMS_MODES.map((m) => (
                <option key={m} value={m}>
                  {plain(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Delay (ms)</span>
            <input className="input-field w-28" type="number" value={smsDelayDraft || smsConfig?.delayMs || ''} onChange={(e) => setSmsDelayDraft(e.target.value)} />
          </label>
          {canOperate && (
            <Button variant="secondary" loading={setSmsConfig.isPending} onClick={() => setSmsConfig.mutate()}>
              Apply
            </Button>
          )}
        </div>
        <table className="mt-6 w-full text-sm">
          <thead className="text-left text-ink-500">
            <tr>
              <th className="pb-2">To</th>
              <th className="pb-2">Type</th>
              <th className="pb-2">Status</th>
              <th className="pb-2">Queued</th>
              <th className="pb-2">Delivered</th>
            </tr>
          </thead>
          <tbody>
            {(smsMessages || []).map((m) => (
              <tr key={m.id} className="border-t border-ink-100">
                <td className="py-2">{m.to}</td>
                <td className="py-2">{plain(m.type)}</td>
                <td className="py-2 font-medium">{plain(m.status)}</td>
                <td className="py-2 text-ink-500">{formatDateTime(m.queuedAt)}</td>
                <td className="py-2 text-ink-500">{formatDateTime(m.deliveredAt)}</td>
              </tr>
            ))}
            {smsMessages && smsMessages.length === 0 && (
              <tr>
                <td colSpan={5} className="py-4 text-center text-ink-500">
                  No SMS messages sent yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card mt-8">
        <h2 className="text-lg font-semibold text-brand-900">USSD sessions (*247#)</h2>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-ink-500">
            <tr>
              <th className="pb-2">Phone</th>
              <th className="pb-2">Flow / step</th>
              <th className="pb-2">Status</th>
              <th className="pb-2">Retries</th>
              <th className="pb-2">Updated</th>
            </tr>
          </thead>
          <tbody>
            {(ussdSessions || []).map((s) => (
              <tr key={s.id} className="border-t border-ink-100">
                <td className="py-2">{s.phoneNumber}</td>
                <td className="py-2">
                  {s.flow} / {s.step}
                </td>
                <td className="py-2 font-medium">{plain(s.status)}</td>
                <td className="py-2">{s.retryCount}</td>
                <td className="py-2 text-ink-500">{formatDateTime(s.updatedAt)}</td>
              </tr>
            ))}
            {ussdSessions && ussdSessions.length === 0 && (
              <tr>
                <td colSpan={5} className="py-4 text-center text-ink-500">
                  No USSD sessions yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(pendingKyb)}
        title={pendingKyb ? `${pendingKyb.decision === 'approve' ? 'Approve' : pendingKyb.decision === 'reject' ? 'Reject' : 'Request more info for'} the shop "${pendingKyb.businessName}"?` : ''}
        description="This takes effect at once and is shown under Activity."
        confirmLabel="Confirm"
        tone={pendingKyb?.decision === 'reject' ? 'danger' : 'default'}
        loading={decideKyb.isPending}
        onConfirm={() => decideKyb.mutate({ merchantId: pendingKyb.merchantId, decision: pendingKyb.decision })}
        onCancel={() => setPendingKyb(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        title={pendingStatus ? `${pendingStatus.status === 'suspended' ? 'Suspend' : 'Reactivate'} "${pendingStatus.businessName}"?` : ''}
        description={
          pendingStatus?.status === 'suspended'
            ? 'This immediately blocks the merchant from accepting new payments.'
            : 'This immediately restores the merchant to active status.'
        }
        confirmLabel={pendingStatus?.status === 'suspended' ? 'Suspend' : 'Reactivate'}
        tone={pendingStatus?.status === 'suspended' ? 'danger' : 'default'}
        loading={setMerchantStatus.isPending}
        onConfirm={() => setMerchantStatus.mutate({ merchantId: pendingStatus.merchantId, status: pendingStatus.status })}
        onCancel={() => setPendingStatus(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingRefund)}
        title={pendingRefund ? (pendingRefund.decision === 'approve' ? 'Endorse this refund request?' : 'Reject this refund request?') : ''}
        description="Endorsing files it to the Approvals list — a finance approver must still sign off before the refund moves money."
        confirmLabel="Confirm"
        tone={pendingRefund?.decision === 'reject' ? 'danger' : 'default'}
        loading={decideRefund.isPending}
        onConfirm={() => decideRefund.mutate({ requestId: pendingRefund.requestId, decision: pendingRefund.decision })}
        onCancel={() => setPendingRefund(null)}
      />
    </AppShell>
  );
}

export default AdminMerchantsPage;
