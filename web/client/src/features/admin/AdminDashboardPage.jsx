import React from 'react';
import { plain } from '../../components/labels.js';
import { useQuery } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { StatCard } from '../../components/StatCard.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { Badge } from '../../components/Badge.jsx';
import { ColumnChart } from '../../components/ColumnChart.jsx';
import { SkeletonCardGrid } from '../../components/Skeleton.jsx';
import { EmptyState } from '../../components/States.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { adminFetchDashboard } from './adminOps.api.js';

const VIEWER_ROLES = ['finance_operator', 'finance_approver', 'compliance', 'admin', 'super_admin', 'support'];


const count = (n) => n.toLocaleString('en');
const shortDay = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const RISK_LABELS = {
  payment_under_review: 'Payment flagged for compliance review',
  merchant_kyb_stale: 'Shop waiting over 7 days',
  wallet_frozen_stale: 'Wallet frozen > 7 days',
};

/**
 * The Admin Operations Platform landing dashboard (Module M10 brief: the 12
 * named metrics). Read-only — every figure here is computed server-side by
 * customerAdminService#getDashboardMetrics.
 */
export function AdminDashboardPage() {
  const { user } = useAuth();
  const canView = (user?.roles || []).some((r) => VIEWER_ROLES.includes(r));

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: adminFetchDashboard,
    enabled: canView,
  });

  if (!canView) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">Overview</h1>
        <p className="mt-2 text-sm text-danger">Your role does not have access to the admin operations dashboard.</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        title="Overview"
        description="Customers, wallets, shops and payments across BeelaPay, and what needs attention."
        actions={
          <button className="btn-ghost" onClick={() => refetch()}>
            Refresh
          </button>
        }
      />

      {isLoading && (
        <div className="mt-6">
          <SkeletonCardGrid count={4} />
        </div>
      )}

      {data && (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Registered customers" value={count(data.customers.total)} />
            <StatCard label="Active customers" value={count(data.customers.active)} />
            <StatCard label="Active wallets" value={count(data.wallets.active)} />
            <StatCard label="Shops (active / total)" value={`${data.merchants.active} / ${data.merchants.total}`} />
            <StatCard label="Identity checks waiting" value={count(data.kyc.pending)} />
            <StatCard label="Identity checks approved" value={count(data.kyc.approved)} />
            <StatCard label="Successful transactions" value={count(data.transactions.successful)} />
            <StatCard label="Failed transactions" value={count(data.transactions.failed)} />
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="card">
              <h2 className="text-lg font-semibold text-brand-900">Total settled volume by currency</h2>
              <table className="mt-4 w-full text-sm">
                <thead className="text-left text-ink-500">
                  <tr>
                    <th className="pb-2">Currency</th>
                    <th className="pb-2 text-right">Volume</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(data.transactions.totalVolumeMinorByCurrency).map(([ccy, minor]) => (
                    <tr key={ccy} className="border-t border-ink-100">
                      <td className="py-2 font-medium">{ccy}</td>
                      <td className="figure py-2 text-right">{formatCurrency(minor, ccy)}</td>
                    </tr>
                  ))}
                  {Object.keys(data.transactions.totalVolumeMinorByCurrency).length === 0 && (
                    <tr>
                      <td colSpan={2} className="py-4 text-center text-ink-500">
                        No settled transactions yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h2 className="text-lg font-semibold text-brand-900">Wallet currency distribution</h2>
              <table className="mt-4 w-full text-sm">
                <thead className="text-left text-ink-500">
                  <tr>
                    <th className="pb-2">Currency</th>
                    <th className="pb-2 text-right">Wallets</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(data.wallets.currencyDistribution).map(([ccy, wallets]) => (
                    <tr key={ccy} className="border-t border-ink-100">
                      <td className="py-2 font-medium">{ccy}</td>
                      <td className="figure py-2 text-right">{count(wallets)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card mt-8">
            <h2 className="mb-3 text-lg font-semibold text-brand-900">Payments each day, last 14 days</h2>
            <ColumnChart label="Payments each day" values={data.transactions.trend.map((d) => d.count)} labels={data.transactions.trend.map((d) => shortDay(d.date))} format={(n) => `${n.toLocaleString('en')} payments`} />
            <details className="mt-5 text-sm">
              <summary className="cursor-pointer font-medium text-brand-700">Show as a table</summary>
              <table className="mt-3 w-full">
                <thead className="text-left text-ink-500">
                  <tr><th className="pb-2">Date</th><th className="pb-2 text-right">Payments</th><th className="pb-2 pl-6">Volume</th></tr>
                </thead>
                <tbody>
                  {data.transactions.trend.map((day) => (
                    <tr key={day.date} className="border-t border-ink-100">
                      <td className="py-2">{day.date}</td>
                      <td className="figure py-2 text-right">{day.count}</td>
                      <td className="figure py-2 pl-6 text-ink-500">{Object.entries(day.volumeMinorByCurrency).map(([ccy, minor]) => formatCurrency(minor, ccy)).join(', ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </div>

          <div className="card mt-8">
            <h2 className="text-lg font-semibold text-brand-900">Risk alerts</h2>
            <p className="mt-1 text-sm text-ink-500">
              Payments to check, shops that have waited too long and wallets frozen for a long time.
            </p>
            <table className="mt-4 w-full text-sm">
              <thead className="text-left text-ink-500">
                <tr>
                  <th className="pb-2">Type</th>
                  <th className="pb-2">Entity</th>
                  <th className="pb-2">Since</th>
                </tr>
              </thead>
              <tbody>
                {data.riskAlerts.map((alert, idx) => (
                  <tr key={`${alert.entityType}-${alert.entityId}-${idx}`} className="border-t border-ink-100">
                    <td className="py-2"><Badge tone="danger">{RISK_LABELS[alert.type] || alert.type}</Badge></td>
                    <td className="py-2">
                      {plain(alert.entityType)} {alert.entityId}
                    </td>
                    <td className="py-2 text-ink-500">{formatDateTime(alert.since)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.riskAlerts.length === 0 && <EmptyState title="No active risk alerts" />}
          </div>
        </>
      )}
    </AppShell>
  );
}

export default AdminDashboardPage;
