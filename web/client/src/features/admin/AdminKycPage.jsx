import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateTime } from '@beelapay/shared/format';
import { plain } from '../../components/labels.js';
import { AppShell } from '../../components/AppShell.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { useToast } from '../../components/Toast.jsx';
import { adminFetchKycCases, adminDecideKycCase } from './adminOps.api.js';

const STATUS_FILTERS = ['', 'submitted', 'under_review', 'additional_info_required', 'approved', 'rejected'];
const DECISIONS = [
  { value: 'approved', label: 'Approve', tone: 'default' },
  { value: 'additional_info_required', label: 'Request more info', tone: 'default' },
  { value: 'rejected', label: 'Reject', tone: 'danger' },
];

/**
 * KYC management (Phase I brief): the compliance review queue for
 * customer identity verification — reuses the existing admin KYC-case
 * endpoints (GET/POST /admin/kyc/cases) that previously had no dedicated
 * web screen of their own.
 */
export function AdminKycPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState('under_review');
  const [noteDrafts, setNoteDrafts] = useState({});
  const [pendingDecision, setPendingDecision] = useState(null); // { userId, status, label }

  const { data: cases, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-kyc-cases', statusFilter],
    queryFn: () => adminFetchKycCases(statusFilter || undefined),
  });

  const decide = useMutation({
    mutationFn: ({ userId, status, note }) => adminDecideKycCase(userId, status, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-kyc-cases'] });
      setPendingDecision(null);
      showToast({ tone: 'success', message: 'KYC decision recorded.' });
    },
  });

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Identity checks</h1>
      <p className="mt-1 text-sm text-ink-500">Review submitted identity verification cases and record a compliance decision.</p>

      <div className="card mt-6">
        <DataTable
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          rows={cases || []}
          getRowKey={(c) => c.userId}
          emptyTitle="No cases match this filter"
          filters={
            <select className="input-field w-56" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {STATUS_FILTERS.map((s) => (
                <option key={s} value={s}>
                  {s || 'All statuses'}
                </option>
              ))}
            </select>
          }
          columns={[
            { key: 'userId', header: 'Customer', render: (c) => <Link className="font-medium text-brand-700" to={`/admin/customers?user=${c.userId}`}>{c.customerName || c.userId}</Link> },
            { key: 'status', header: 'Status', render: (r) => plain(r.status) },
            { key: 'providerRef', header: 'Provider ref', render: (c) => c.providerRef || '—' },
            { key: 'submittedAt', header: 'Submitted', render: (c) => formatDateTime(c.submittedAt) },
            {
              key: 'note',
              header: 'Note',
              render: (c) => (
                <input
                  className="input-field"
                  placeholder="Decision note (optional)"
                  value={noteDrafts[c.userId] || ''}
                  onChange={(e) => setNoteDrafts((d) => ({ ...d, [c.userId]: e.target.value }))}
                />
              ),
            },
            {
              key: 'action',
              header: 'Action',
              render: (c) => (
                <div className="flex flex-wrap gap-2">
                  {DECISIONS.map((d) => (
                    <button
                      key={d.value}
                      className={d.tone === 'danger' ? 'text-danger' : 'text-mint-ink'}
                      onClick={() => setPendingDecision({ userId: c.userId, status: d.value, label: d.label, name: c.customerName || c.userId })}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              ),
            },
          ]}
        />
      </div>

      <ConfirmDialog
        open={Boolean(pendingDecision)}
        title={pendingDecision ? `${pendingDecision.label} ${pendingDecision.name}'s identity check?` : ''}
        description="This takes effect at once and is shown under Activity."
        confirmLabel={pendingDecision?.label}
        tone={pendingDecision?.status === 'rejected' ? 'danger' : 'default'}
        loading={decide.isPending}
        onConfirm={() => decide.mutate({ ...pendingDecision, note: noteDrafts[pendingDecision.userId] })}
        onCancel={() => setPendingDecision(null)}
      />
    </AppShell>
  );
}

export default AdminKycPage;
