import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import {
  adminFetchPayments,
  adminDecideCompliance,
  adminReversePayment,
  adminRefundPayment,
  adminManuallyResolvePayment,
  adminSweepStalePayments,
  adminFetchDeadLetters,
  adminRecoverDeadLetter,
  adminFetchProviderConfigs,
  adminSetProviderConfig,
} from './adminPayments.api.js';

const VIEWER_ROLES = ['finance_operator', 'finance_approver', 'compliance', 'admin', 'super_admin'];
const FINANCE_ROLES = ['finance_operator', 'admin', 'super_admin'];
const COMPLIANCE_ROLES = ['compliance', 'admin', 'super_admin'];

const PROVIDER_MODES = ['success', 'failure', 'timeout', 'delayed', 'duplicate_callback', 'invalid_callback', 'outage'];


/**
 * The payment integration monitoring dashboard (Module M07 brief: "Build an
 * integration monitoring dashboard"). Shows live mock-provider simulation
 * config (toggle without redeploying), the dead-letter / manual-exception
 * queue, and read-only payment inspection plus the controlled operations
 * (compliance decision, reverse, refund, manual resolve, stale sweep).
 */
export function AdminPaymentsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const canView = (user?.roles || []).some((r) => VIEWER_ROLES.includes(r));
  const canOperate = (user?.roles || []).some((r) => FINANCE_ROLES.includes(r));
  const canDecideCompliance = (user?.roles || []).some((r) => COMPLIANCE_ROLES.includes(r));

  const [statusFilter, setStatusFilter] = useState('');
  const [reasonDrafts, setReasonDrafts] = useState({});
  const [configDrafts, setConfigDrafts] = useState({});
  const [pendingAction, setPendingAction] = useState(null); // { paymentId, kind: 'compliance'|'reverse'|'refund'|'resolve', decision?, outcome? }

  const { data: payments, refetch: refetchPayments } = useQuery({
    queryKey: ['admin-payments', statusFilter],
    queryFn: () => adminFetchPayments(statusFilter || undefined),
    enabled: canView,
  });
  const { data: deadLetters, refetch: refetchDeadLetters } = useQuery({
    queryKey: ['admin-dead-letters'],
    queryFn: () => adminFetchDeadLetters('pending'),
    enabled: canOperate,
  });
  const { data: providerConfigs } = useQuery({
    queryKey: ['admin-provider-configs'],
    queryFn: adminFetchProviderConfigs,
    enabled: canView,
  });

  const invalidatePayments = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-payments'] });
    refetchDeadLetters();
  };

  const closeAction = () => setPendingAction(null);

  const decideCompliance = useMutation({
    mutationFn: ({ paymentId, decision }) => adminDecideCompliance(paymentId, decision, reasonDrafts[paymentId]),
    onSuccess: () => {
      invalidatePayments();
      closeAction();
      showToast({ tone: 'success', message: 'Compliance decision recorded.' });
    },
  });
  const reverse = useMutation({
    mutationFn: (paymentId) => adminReversePayment(paymentId, reasonDrafts[paymentId] || 'Reversed via admin console'),
    onSuccess: () => {
      invalidatePayments();
      closeAction();
      showToast({ tone: 'success', message: 'Reversal request filed — another person must approve it.' });
    },
  });
  const refund = useMutation({
    mutationFn: (paymentId) => adminRefundPayment(paymentId, reasonDrafts[paymentId] || 'Refunded via admin console'),
    onSuccess: () => {
      invalidatePayments();
      closeAction();
      showToast({ tone: 'success', message: 'Refund request filed — another person must approve it.' });
    },
  });
  const manualResolve = useMutation({
    mutationFn: ({ paymentId, outcome }) => adminManuallyResolvePayment(paymentId, outcome, reasonDrafts[paymentId]),
    onSuccess: () => {
      invalidatePayments();
      closeAction();
      showToast({ tone: 'success', message: 'Payment manually resolved.' });
    },
  });
  const sweep = useMutation({ mutationFn: adminSweepStalePayments, onSuccess: invalidatePayments });
  const recoverDeadLetter = useMutation({
    mutationFn: ({ dlqId, action }) => adminRecoverDeadLetter(dlqId, action),
    onSuccess: () => refetchDeadLetters(),
  });
  const setProviderConfig = useMutation({
    mutationFn: (provider) => {
      const draft = configDrafts[provider] || {};
      const config = providerConfigs?.find((c) => c.provider === provider);
      return adminSetProviderConfig(provider, draft.mode || config?.mode || 'success', draft.delayMs ? Number(draft.delayMs) : config?.delayMs);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-provider-configs'] }),
  });

  if (!canView) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">Transactions</h1>
        <p className="mt-2 text-sm text-danger">Your role does not have access to the payment monitoring dashboard.</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Transactions</h1>
      <p className="mt-1 text-sm text-ink-500">
        Every payment on BeelaPay, and the ones that need help. A finance approver must agree before money goes back.
      </p>

      <div className="card mt-6">
        <h2 className="text-lg font-semibold text-brand-900">Payment companies (test versions)</h2>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-ink-500">
            <tr>
              <th className="pb-2">Provider</th>
              <th className="pb-2">Mode</th>
              <th className="pb-2">Delay (ms)</th>
              <th className="pb-2">Last updated</th>
              {canOperate && <th className="pb-2">Action</th>}
            </tr>
          </thead>
          <tbody>
            {(providerConfigs || []).map((c) => (
              <tr key={c.provider} className="border-t border-ink-100">
                <td className="py-2 font-medium">{plain(c.provider)}</td>
                <td className="py-2">
                  {canOperate ? (
                    <select
                      className="input-field"
                      value={configDrafts[c.provider]?.mode ?? c.mode}
                      onChange={(e) => setConfigDrafts((d) => ({ ...d, [c.provider]: { ...d[c.provider], mode: e.target.value } }))}
                    >
                      {PROVIDER_MODES.map((m) => (
                        <option key={m} value={m}>
                          {plain(m)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    c.mode
                  )}
                </td>
                <td className="py-2">
                  {canOperate ? (
                    <input
                      className="input-field w-24"
                      type="number"
                      value={configDrafts[c.provider]?.delayMs ?? c.delayMs}
                      onChange={(e) => setConfigDrafts((d) => ({ ...d, [c.provider]: { ...d[c.provider], delayMs: e.target.value } }))}
                    />
                  ) : (
                    c.delayMs
                  )}
                </td>
                <td className="py-2 text-ink-500">{formatDateTime(c.updatedAt)}</td>
                {canOperate && (
                  <td className="py-2">
                    <Button variant="secondary" loading={setProviderConfig.isPending} onClick={() => setProviderConfig.mutate(c.provider)}>
                      Apply
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canOperate && (
        <div className="card mt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-brand-900">Needs a person</h2>
            <Button variant="secondary" loading={sweep.isPending} onClick={() => sweep.mutate()}>
              Check waiting payments
            </Button>
          </div>
          {sweep.data && (
            <p className="mt-2 text-sm text-ink-500">
              Flagged {sweep.data.flaggedPaymentIds.length} stale payment(s).
            </p>
          )}
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-ink-500">
              <tr>
                <th className="pb-2">Date</th>
                <th className="pb-2">Kind</th>
                <th className="pb-2">Provider</th>
                <th className="pb-2">Error</th>
                <th className="pb-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {(deadLetters || []).map((d) => (
                <tr key={d.id} className="border-t border-ink-100 align-top">
                  <td className="py-2">{formatDateTime(d.createdAt)}</td>
                  <td className="py-2">{plain(d.kind)}</td>
                  <td className="py-2">{d.provider || '—'}</td>
                  <td className="py-2 text-ink-500">{d.error}</td>
                  <td className="py-2">
                    <div className="flex gap-2">
                      <button className="text-brand-700" onClick={() => recoverDeadLetter.mutate({ dlqId: d.id, action: 'retry' })}>
                        Retry
                      </button>
                      <button className="text-brand-700" onClick={() => recoverDeadLetter.mutate({ dlqId: d.id, action: 'resolve' })}>
                        Resolve
                      </button>
                      <button className="text-danger" onClick={() => recoverDeadLetter.mutate({ dlqId: d.id, action: 'discard' })}>
                        Discard
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {deadLetters && deadLetters.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-ink-500">
                    Nothing pending.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="card mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand-900">Payments</h2>
          <select className="input-field w-48" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            {['initiated', 'validated', 'authorized', 'processing', 'posted', 'settled', 'pending', 'failed', 'reversed', 'refunded', 'rejected', 'under_review'].map(
              (s) => (
                <option key={s} value={s}>
                  {plain(s)}
                </option>
              ),
            )}
          </select>
        </div>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-ink-500">
            <tr>
              <th className="pb-2">Date</th>
              <th className="pb-2">What</th>
              <th className="pb-2 pr-4 text-right">Amount</th>
              <th className="pb-2">Status</th>
              <th className="pb-2">Reason / note</th>
              <th className="pb-2">Action</th>
            </tr>
          </thead>
          <tbody>
            {(payments || []).map((p) => (
              <tr key={p.id} className="border-t border-ink-100 align-top">
                <td className="py-2">{formatDateTime(p.createdAt)}</td>
                <td className="py-2">
                  {plain(p.type)}<span className="block text-xs text-ink-500">{plain(p.rail)}</span>
                </td>
                <td className="figure py-2 pr-4 text-right">
                  {formatCurrency(p.amountMinor, p.currency)}
                </td>
                <td className="py-2 font-medium">{plain(p.status)}</td>
                <td className="py-2">
                  <input
                    className="input-field"
                    placeholder="Reason / note"
                    value={reasonDrafts[p.id] || ''}
                    onChange={(e) => setReasonDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                  />
                </td>
                <td className="py-2">
                  <div className="flex flex-wrap gap-2">
                    {p.status === 'under_review' && canDecideCompliance && (
                      <>
                        <button className="text-brand-700" onClick={() => setPendingAction({ paymentId: p.id, kind: 'compliance', decision: 'approve' })}>
                          Approve
                        </button>
                        <button className="text-danger" onClick={() => setPendingAction({ paymentId: p.id, kind: 'compliance', decision: 'reject' })}>
                          Reject
                        </button>
                      </>
                    )}
                    {p.status === 'settled' && canOperate && (
                      <>
                        <button className="text-ink-700" onClick={() => setPendingAction({ paymentId: p.id, kind: 'reverse' })}>
                          Request reversal
                        </button>
                        <button className="text-ink-700" onClick={() => setPendingAction({ paymentId: p.id, kind: 'refund' })}>
                          Request refund
                        </button>
                      </>
                    )}
                    {(p.status === 'processing' || p.status === 'pending') && canOperate && (
                      <>
                        <button className="text-brand-700" onClick={() => setPendingAction({ paymentId: p.id, kind: 'resolve', outcome: 'success' })}>
                          Resolve: success
                        </button>
                        <button className="text-danger" onClick={() => setPendingAction({ paymentId: p.id, kind: 'resolve', outcome: 'failure' })}>
                          Resolve: failure
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {payments && payments.length === 0 && (
              <tr>
                <td colSpan={6} className="py-4 text-center text-ink-500">
                  No payments match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {(reverse.isSuccess || refund.isSuccess) && (
          <p className="mt-2 text-sm text-mint-ink">
            Asked ({(reverse.data || refund.data)?.id}). A finance approver now decides it
            in the Approvals list.
          </p>
        )}
        {(decideCompliance.isError || reverse.isError || refund.isError || manualResolve.isError) && (
          <p className="mt-2 text-sm text-danger">
            {decideCompliance.error?.friendlyMessage ||
              reverse.error?.friendlyMessage ||
              refund.error?.friendlyMessage ||
              manualResolve.error?.friendlyMessage ||
              'Action failed'}
          </p>
        )}
        <div className="mt-3">
          <Button variant="secondary" onClick={() => refetchPayments()}>
            Refresh
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={(() => {
          if (!pendingAction) return '';
          if (pendingAction.kind === 'compliance') return pendingAction.decision === 'approve' ? 'Approve this payment?' : 'Reject this payment?';
          if (pendingAction.kind === 'reverse') return 'Request a reversal?';
          if (pendingAction.kind === 'refund') return 'Request a refund?';
          return pendingAction.outcome === 'success' ? 'Resolve this payment as successful?' : 'Resolve this payment as failed?';
        })()}
        description={
          pendingAction?.kind === 'compliance'
            ? 'This takes effect immediately.'
            : 'This files a request that a finance approver must still decide in the Approvals list.'
        }
        confirmLabel="Confirm"
        tone={pendingAction?.decision === 'reject' || pendingAction?.outcome === 'failure' ? 'danger' : 'default'}
        loading={decideCompliance.isPending || reverse.isPending || refund.isPending || manualResolve.isPending}
        onConfirm={() => {
          if (!pendingAction) return;
          if (pendingAction.kind === 'compliance') decideCompliance.mutate({ paymentId: pendingAction.paymentId, decision: pendingAction.decision });
          else if (pendingAction.kind === 'reverse') reverse.mutate(pendingAction.paymentId);
          else if (pendingAction.kind === 'refund') refund.mutate(pendingAction.paymentId);
          else manualResolve.mutate({ paymentId: pendingAction.paymentId, outcome: pendingAction.outcome });
        }}
        onCancel={closeAction}
      />
    </AppShell>
  );
}

export default AdminPaymentsPage;
