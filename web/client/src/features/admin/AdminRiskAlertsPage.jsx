import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { adminFetchDashboard } from './adminOps.api.js';

const ALERT_LABELS = {
  payment_under_review: 'Payment under compliance review',
  merchant_kyb_stale: 'Merchant KYB review overdue (7+ days)',
  wallet_frozen_stale: 'Wallet frozen for 7+ days without resolution',
};

const ALERT_DESTINATION = {
  payment_under_review: '/admin/payments',
  merchant_kyb_stale: '/admin/merchants',
  wallet_frozen_stale: '/admin/customers',
};

/**
 * Risk alerts (Phase I brief): its own admin screen for the same
 * riskAlerts signal the Admin dashboard already surfaces inline (Module
 * M10's getDashboardMetrics) — a dedicated, filterable destination rather
 * than a card buried on the dashboard, since the brief names it as its
 * own navigation item.
 */
export function AdminRiskAlertsPage() {
  const { data: dashboard, isLoading, error, refetch } = useQuery({ queryKey: ['admin-dashboard'], queryFn: adminFetchDashboard });

  const alerts = dashboard?.riskAlerts || [];

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Risk alerts</h1>
      <p className="mt-1 text-sm text-ink-500">
        Payments awaiting compliance review, merchant KYB reviews overdue by more than 7 days, and wallets frozen for
        more than 7 days without a resolution.
      </p>

      <div className="card mt-6">
        <DataTable
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          rows={alerts}
          getRowKey={(a) => `${a.type}-${a.entityId}`}
          emptyTitle="No active risk alerts"
          emptyDescription="Nothing needs attention right now."
          columns={[
            { key: 'type', header: 'Alert', render: (a) => ALERT_LABELS[a.type] || a.type },
            { key: 'entityType', header: 'Entity' },
            { key: 'entityId', header: 'Entity ID', className: 'figure' },
            { key: 'since', header: 'Since', render: (a) => formatDateTime(a.since) },
            {
              key: 'action',
              header: 'Action',
              render: (a) => (
                <Link to={ALERT_DESTINATION[a.type] || '/admin/dashboard'} className="text-brand-700">
                  Review →
                </Link>
              ),
            },
          ]}
        />
      </div>
    </AppShell>
  );
}

export default AdminRiskAlertsPage;
