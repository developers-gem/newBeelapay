import React from 'react';
import { plain } from '../../components/labels.js';
import { Link } from 'react-router-dom';
import { useQuery, useQueries } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { fetchMe } from '../auth/auth.api.js';
import { fetchWallets, fetchWalletBalance } from '../wallet/wallet.api.js';
import { fetchMyFamily } from '../family/family.api.js';
import { fetchPayments } from '../payments/payments.api.js';
import { AppShell } from '../../components/AppShell.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { WalletCard } from '../../components/WalletCard.jsx';
import { Badge } from '../../components/Badge.jsx';
import { SkeletonCardGrid, SkeletonTable } from '../../components/Skeleton.jsx';
import { EmptyState } from '../../components/States.jsx';

const QUICK_ACTIONS = [
  { to: '/payments', label: 'Send money', icon: 'send' },
  { to: '/fx', label: 'Exchange', icon: 'exchange' },
  { to: '/pay', label: 'Scan & pay', icon: 'qr' },
  { to: '/beneficiaries', label: 'Beneficiaries', icon: 'users' },
];

const QUICK_ACTION_ICONS = {
  send: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 12h14M12 6l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  exchange: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 7h12l-3.5-3.5M17 17H5l3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  qr: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="3.5" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <rect x="14.5" y="3.5" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <rect x="3.5" y="14.5" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <path d="M14.5 14.5h2.5v2.5M20.5 14.5v2.5h-2.5M14.5 20.5h2.5M20.5 17.5v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
  users: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M16 9a2.5 2.5 0 1 0 0-5M18.5 19a4.5 4.5 0 0 0-3.3-6.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
};

/**
 * Customer wallet dashboard (Module M04, redesigned this phase). Same data
 * sources and queries as before — the premium wallet-card grid, quick
 * actions row and recent-activity preview are presentational, not new
 * business logic: every figure shown still comes straight from
 * fetchWalletBalance/fetchPayments, never recomputed client-side.
 */
export function DashboardPage() {
  const { data: profile, isLoading: profileLoading } = useQuery({ queryKey: ['me'], queryFn: fetchMe });
  const { data: wallets, isLoading: walletsLoading } = useQuery({ queryKey: ['wallets'], queryFn: fetchWallets });
  const { data: myFamily } = useQuery({ queryKey: ['my-family'], queryFn: fetchMyFamily });
  const { data: payments } = useQuery({ queryKey: ['payments'], queryFn: fetchPayments });

  const balanceQueries = useQueries({
    queries: (wallets || []).map((wallet) => ({
      queryKey: ['wallet-balance', wallet.id],
      queryFn: () => fetchWalletBalance(wallet.id),
      enabled: Boolean(wallets),
    })),
  });

  const recentActivity = (payments || []).slice(0, 4);
  const firstName = profile?.legalName?.split(' ')[0];

  return (
    <AppShell>
      <PageHeader
        eyebrow="Overview"
        title={profileLoading ? 'Welcome back' : `Welcome back${firstName ? `, ${firstName}` : ''}`}
        description="Here's an overview of your wallets and recent activity."
      />

      <div className="mt-6 flex gap-3 overflow-x-auto pb-1 lg:grid lg:grid-cols-4 lg:overflow-visible">
        {QUICK_ACTIONS.map((action) => (
          <Link
            key={action.to}
            to={action.to}
            className="card-interactive flex shrink-0 flex-col items-center gap-2 px-5 py-4 text-center lg:shrink"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-pill bg-brand-100 text-brand-700">
              {QUICK_ACTION_ICONS[action.icon]}
            </span>
            <span className="whitespace-nowrap text-xs font-semibold text-ink-700">{action.label}</span>
          </Link>
        ))}
      </div>

      <h2 className="mt-8 text-sm font-semibold uppercase tracking-wide text-ink-500">Your wallets</h2>
      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {walletsLoading && <SkeletonCardGrid count={3} variant="wallet" />}
        {wallets?.map((wallet, i) => (
          <Link key={wallet.id} to={`/wallet/${wallet.id}`} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-xl">
            <WalletCard wallet={wallet} balanceMinor={balanceQueries[i]?.data?.availableMinor} />
          </Link>
        ))}
        {wallets && wallets.length === 0 && (
          <div className="card sm:col-span-2 lg:col-span-3">
            <EmptyState
              title="No wallets yet"
              description="Create your first wallet to start sending, receiving and holding money with BeelaPay."
              action={
                <Link to="/wallet" className="btn-primary">
                  Create a wallet
                </Link>
              }
            />
          </div>
        )}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="section-card lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-brand-900">Recent activity</h2>
            <Link to="/transactions" className="text-sm font-medium text-brand-700 hover:text-brand-500">
              View all →
            </Link>
          </div>
          {!payments ? (
            <div className="mt-4" role="status" aria-live="polite">
              <span className="sr-only">Loading recent activity…</span>
              <SkeletonTable rows={4} columns={3} />
            </div>
          ) : recentActivity.length === 0 ? (
            <EmptyState
              title="No activity yet"
              description="Your sent and received payments will show up here."
            />
          ) : (
            <ul className="mt-4 divide-y divide-ink-100">
              {recentActivity.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-ink-900">{plain(p.type)}</p>
                    <p className="text-xs text-ink-500">{formatDateTime(p.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="figure text-sm font-semibold text-ink-900">{formatCurrency(p.amountMinor, p.currency)}</span>
                    <Badge status={p.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="section-card">
          <h2 className="text-lg font-semibold text-brand-900">Account status</h2>
          <dl className="mt-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <dt className="text-sm text-ink-500">KYC tier</dt>
              <dd className="font-semibold text-ink-900">{profile?.kycTier ?? '—'}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-sm text-ink-500">Status</dt>
              <dd>{profile?.status ? <Badge status={profile.status} /> : '—'}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-sm text-ink-500">Family</dt>
              <dd className="font-semibold capitalize text-ink-900">{myFamily ? myFamily.myMembership.role : '—'}</dd>
            </div>
          </dl>
          {profile?.kycTier === 'tier0' && (
            <Link to="/kyc" className="mt-5 block rounded-md bg-amber-50 p-3 text-sm font-medium text-amber-700 hover:bg-amber-100">
              Verify your identity to unlock higher limits →
            </Link>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default DashboardPage;
