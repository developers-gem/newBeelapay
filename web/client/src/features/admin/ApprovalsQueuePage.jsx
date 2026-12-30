import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { adminFetchApprovals, adminDecideApproval, adminCancelApproval } from './adminOps.api.js';

const VIEWER_ROLES = ['finance_operator', 'finance_approver', 'compliance', 'admin', 'super_admin'];
const APPROVER_ROLES = ['finance_approver', 'admin', 'super_admin'];
const MAKER_ROLES = ['finance_operator', 'finance_approver', 'admin', 'super_admin'];

const TYPE_LABELS = {
  ledger_transaction_reversal: 'Ledger transaction reversal',
  payment_reversal: 'Payment reversal',
  payment_refund: 'Payment refund',
  wallet_freeze: 'Wallet freeze',
  wallet_unfreeze: 'Wallet unfreeze',
  merchant_refund_request_approval: 'Merchant refund request',
};

/**
 * Maker-checker approvals queue (Module M10 brief: "Implement maker-checker
 * approval for sensitive financial operations. No administrator should be
 * able to silently alter posted ledger records."). A finance_operator
 * files a request elsewhere (ledger/wallet/payment admin screens, or a
 * merchant refund-request decision); a *different* finance_approver (or
 * admin/super_admin acting as checker) decides it here. The server itself
 * enforces that the maker and the checker can never be the same person,
 * regardless of what this UI shows or hides.
 */
export function ApprovalsQueuePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const canView = (user?.roles || []).some((r) => VIEWER_ROLES.includes(r));
  const canDecide = (user?.roles || []).some((r) => APPROVER_ROLES.includes(r));
  const canCancel = (user?.roles || []).some((r) => MAKER_ROLES.includes(r));

  const [statusFilter, setStatusFilter] = useState('pending');
  const [reasonDrafts, setReasonDrafts] = useState({});
  const [pendingDecision, setPendingDecision] = useState(null); // { id, decision, type, entityType, entityId }
  const [pendingCancelId, setPendingCancelId] = useState(null);

  const { data: requests, refetch } = useQuery({
    queryKey: ['admin-approvals', statusFilter],
    queryFn: () => adminFetchApprovals({ status: statusFilter || undefined }),
    enabled: canView,
  });

  const decide = useMutation({
    mutationFn: ({ id, decision }) => adminDecideApproval(id, decision, reasonDrafts[id]),
    onSuccess: (_, { decision }) => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      setPendingDecision(null);
      showToast({ tone: decision === 'approve' ? 'success' : 'info', message: `Request ${decision === 'approve' ? 'approved' : 'rejected'}.` });
    },
  });
  const cancel = useMutation({
    mutationFn: (id) => adminCancelApproval(id),
    onSuccess: () => {
      refetch();
      setPendingCancelId(null);
      showToast({ tone: 'success', message: 'Request cancelled.' });
    },
  });

  if (!canView) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">Approvals</h1>
        <p className="mt-2 text-sm text-danger">Your role does not have access to the approvals queue.</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Approvals</h1>
      <p className="mt-1 text-sm text-ink-500">
        Maker-checker (four-eyes) review for reversals, refunds and wallet freeze/unfreeze. The person who requests an
        operation can never also be the one who approves or rejects it.
      </p>

      <div className="card mt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand-900">Requests</h2>
          <select className="input-field w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            {['pending', 'approved', 'rejected', 'cancelled'].map((s) => (
              <option key={s} value={s}>
                {plain(s)}
              </option>
            ))}
          </select>
        </div>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-ink-500">
            <tr>
              <th className="pb-2">Filed</th>
              <th className="pb-2">Type</th>
              <th className="pb-2">Entity</th>
              <th className="pb-2">Reason</th>
              <th className="pb-2">Status</th>
              <th className="pb-2">Decision</th>
              <th className="pb-2">Action</th>
            </tr>
          </thead>
          <tbody>
            {(requests || []).map((r) => {
              const isOwnRequest = String(r.requestedByUserId) === String(user?.id);
              return (
                <tr key={r.id} className="border-t border-ink-100 align-top">
                  <td className="py-2 text-ink-500">{formatDateTime(r.createdAt)}</td>
                  <td className="py-2 font-medium">{TYPE_LABELS[r.type] || r.type}</td>
                  <td className="py-2">
                    {plain(r.entityType)} {r.entityId}
                  </td>
                  <td className="py-2 text-ink-500">{r.reason}</td>
                  <td className="py-2 font-medium">{plain(r.status)}</td>
                  <td className="py-2 text-ink-500">
                    {r.decidedAt ? (
                      <>
                        {r.decisionReason && <span className="block">{r.decisionReason}</span>}
                        {r.lastExecutionError && <span className="block text-danger">Error: {r.lastExecutionError}</span>}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2">
                    {r.status === 'pending' && (
                      <div className="flex flex-col gap-2">
                        {isOwnRequest && (
                          <span className="text-xs text-ink-400">You asked for this, so someone else must decide.</span>
                        )}
                        {canDecide && !isOwnRequest && (
                          <>
                            <input
                              className="input-field"
                              placeholder="Decision note (optional)"
                              value={reasonDrafts[r.id] || ''}
                              onChange={(e) => setReasonDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                            />
                            <div className="flex gap-2">
                              <button
                                className="text-mint-ink"
                                onClick={() => setPendingDecision({ id: r.id, decision: 'approve', type: r.type, entityType: r.entityType, entityId: r.entityId })}
                              >
                                Approve
                              </button>
                              <button
                                className="text-danger"
                                onClick={() => setPendingDecision({ id: r.id, decision: 'reject', type: r.type, entityType: r.entityType, entityId: r.entityId })}
                              >
                                Reject
                              </button>
                            </div>
                          </>
                        )}
                        {canCancel && (
                          <button className="text-ink-500 underline" onClick={() => setPendingCancelId(r.id)}>
                            Cancel request
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {requests && requests.length === 0 && (
              <tr>
                <td colSpan={7} className="py-4 text-center text-ink-500">
                  Nothing matches this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {(decide.isError || cancel.isError) && (
          <p className="mt-2 text-sm text-danger">
            {decide.error?.friendlyMessage || cancel.error?.friendlyMessage || 'Action failed'}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDecision)}
        title={pendingDecision ? `${pendingDecision.decision === 'approve' ? 'Approve' : 'Reject'} this ${TYPE_LABELS[pendingDecision.type] || pendingDecision.type}?` : ''}
        description={
          pendingDecision
            ? `${pendingDecision.entityType} ${pendingDecision.entityId}. ${
                pendingDecision.decision === 'approve' ? 'Approving this moves money or changes an account immediately.' : 'This request will be closed and not applied.'
              }`
            : ''
        }
        confirmLabel={pendingDecision?.decision === 'approve' ? 'Approve' : 'Reject'}
        tone={pendingDecision?.decision === 'approve' ? 'default' : 'danger'}
        loading={decide.isPending}
        onConfirm={() => decide.mutate({ id: pendingDecision.id, decision: pendingDecision.decision })}
        onCancel={() => setPendingDecision(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingCancelId)}
        title="Cancel this request?"
        description="The pending operation will not be applied."
        confirmLabel="Cancel request"
        tone="danger"
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate(pendingCancelId)}
        onCancel={() => setPendingCancelId(null)}
      />
    </AppShell>
  );
}

export default ApprovalsQueuePage;
