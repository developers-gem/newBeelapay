import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { adminFetchEnquiries, adminSetEnquiryStatus } from './adminOps.api.js';

const TOPIC_LABELS = {
  early_access: 'Early access',
  personal: 'Personal account',
  business: 'Business account',
  card: 'BeelaPay Card',
  savings: 'Anaya',
  support: 'Support',
  other: 'Other',
};

/** Messages sent through the public website's contact form. */
export function AdminEnquiriesPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('new');
  const { data: enquiries = [], isLoading, error, refetch } = useQuery({
    queryKey: ['admin-enquiries', status],
    queryFn: () => adminFetchEnquiries({ status: status || undefined }),
  });
  const update = useMutation({
    mutationFn: ({ id, next }) => adminSetEnquiryStatus(id, next),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-enquiries'] }),
  });

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Website enquiries</h1>
      <p className="mt-1 text-sm text-ink-500">Messages sent through the contact form on the BeelaPay website.</p>

      <label className="mt-6 block max-w-xs text-sm font-medium text-ink-700">
        Show
        <select className="input-field mt-1" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="new">New</option>
          <option value="handled">Handled</option>
          <option value="">All</option>
        </select>
      </label>

      <div className="card mt-4">
        <DataTable
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          rows={enquiries}
          getRowKey={(e) => e.id}
          emptyTitle="No enquiries"
          emptyDescription="Messages from the website will appear here."
          columns={[
            { key: 'createdAt', header: 'Received', render: (e) => formatDateTime(e.createdAt) },
            {
              key: 'name',
              header: 'From',
              render: (e) => (
                <>
                  <span className="font-medium text-ink-900">{e.name}</span>
                  <span className="block text-ink-500">{[e.phone, e.email].filter(Boolean).join(' · ')}</span>
                </>
              ),
            },
            { key: 'topic', header: 'Topic', render: (e) => TOPIC_LABELS[e.topic] || e.topic },
            { key: 'message', header: 'Message', render: (e) => <p className="max-w-md whitespace-pre-wrap">{e.message}</p> },
            {
              key: 'action',
              header: 'Action',
              render: (e) => {
                const next = e.status === 'new' ? 'handled' : 'new';
                return (
                  <button
                    type="button"
                    className="font-medium text-mint-ink disabled:opacity-50"
                    disabled={update.isPending}
                    onClick={() => update.mutate({ id: e.id, next })}
                  >
                    {next === 'handled' ? 'Mark handled' : 'Reopen'}
                  </button>
                );
              },
            },
          ]}
        />
      </div>
    </AppShell>
  );
}

export default AdminEnquiriesPage;
