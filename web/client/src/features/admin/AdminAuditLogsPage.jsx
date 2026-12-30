import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { ErrorState, LoadingState } from '../../components/States.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { ActivityTable } from './ActivityTable.jsx';
import { hasRole } from './staffRoles.js';
import { adminFetchActivity, adminFetchCustomer } from './adminOps.api.js';

const CATEGORIES = [
  ['', 'All activity'],
  ['staff', 'Done by staff'],
  ['sign_in', 'Sign-ins and passwords'],
  ['money', 'Money'],
  ['identity', 'Identity checks'],
];

const startOfDay = (date, plusDays = 0) => {
  if (!date) return undefined;
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d + plusDays).toISOString();
};

/** Everything recorded on the platform, or about one person (?user=<id>), newest first. */
export function AdminAuditLogsPage() {
  const { user } = useAuth();
  const canView = hasRole(user, ['compliance', 'admin', 'super_admin']);
  const [params, setParams] = useSearchParams();
  const userId = params.get('user') || undefined;
  const [filters, setFilters] = useState({ category: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const set = (change) => {
    setFilters((f) => ({ ...f, ...change }));
    setPage(1);
  };

  const { data: person } = useQuery({ queryKey: ['admin-customer', userId], queryFn: () => adminFetchCustomer(userId), enabled: canView && Boolean(userId) });
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-activity', userId, filters, page],
    queryFn: () =>
      adminFetchActivity({ userId, category: filters.category || undefined, from: startOfDay(filters.from), to: startOfDay(filters.to, 1), page, limit: 50 }),
    enabled: canView,
    placeholderData: keepPreviousData,
  });

  return (
    <AppShell>
      <PageHeader title="Activity" description="Who did what, when, and from which address. Nothing here can be changed or deleted." />
      {!canView && <p className="text-sm text-danger">Your role does not have access to the activity log.</p>}
      {canView && (
        <div className="card mt-6">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium text-ink-700">
              Show
              <select className="input-field mt-1.5 w-56" value={filters.category} onChange={(e) => set({ category: e.target.value })}>
                {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {[['from', 'From'], ['to', 'To']].map(([key, label]) => (
              <label key={key} className="text-sm font-medium text-ink-700">
                {label}
                <input type="date" className="input-field mt-1.5" value={filters[key]} onChange={(e) => set({ [key]: e.target.value })} />
              </label>
            ))}
            {userId && (
              <p className="flex items-center gap-3 rounded-md bg-surface-100 px-3 py-2.5 text-sm text-ink-900">
                Only {person?.legalName || 'this person'}
                <button
                  type="button"
                  className="font-medium text-mint-ink"
                  onClick={() => {
                    setParams({});
                    setPage(1);
                  }}
                >
                  Show everyone
                </button>
              </p>
            )}
          </div>
          <div className="mt-5">
            {isLoading && <LoadingState />}
            {error && <ErrorState error={error} onRetry={refetch} />}
            {!error && data && <ActivityTable events={data.events} />}
          </div>
          {data && (page > 1 || data.hasMore) && (
            <div className="mt-4 flex items-center justify-between text-sm text-ink-500">
              <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Newer</Button>
              <span>Page {page}</span>
              <Button variant="secondary" size="sm" disabled={!data.hasMore} onClick={() => setPage(page + 1)}>Older</Button>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

export default AdminAuditLogsPage;
