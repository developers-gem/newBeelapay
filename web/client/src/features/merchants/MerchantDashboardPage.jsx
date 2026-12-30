import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { Badge } from '../../components/Badge.jsx';
import { ColumnChart } from '../../components/ColumnChart.jsx';
import { StatCard } from '../../components/StatCard.jsx';
import { SkeletonCardGrid } from '../../components/Skeleton.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useMerchant } from './useMerchant.js';
import { MerchantNavTabs } from './MerchantNavTabs.jsx';
import { registerMerchant, fetchSettlementBalance, fetchMerchantTransactions } from './merchants.api.js';

const BUSINESS_TYPES = [
  { value: 'sole_proprietor', label: 'Sole proprietor' },
  { value: 'partnership', label: 'Partnership' },
  { value: 'limited_company', label: 'Limited company' },
  { value: 'ngo', label: 'NGO' },
  { value: 'other', label: 'Other' },
];

const BUSINESS_CATEGORIES = ['retail', 'hospitality', 'transport', 'utilities', 'agriculture', 'services', 'other'];

/** Settled sales in pounds for today and the six days before it. */
function lastSevenDays(transactions) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - (6 - i));
    const sales = transactions.filter((t) => t.status === 'settled' && t.currency === 'SSP' && new Date(t.createdAt).toDateString() === day.toDateString());
    return { label: i === 6 ? 'Today' : day.toLocaleDateString('en-GB', { weekday: 'short' }), minor: String(sales.reduce((sum, t) => sum + BigInt(t.amountMinor), 0n)) };
  });
}

/**
 * Merchant dashboard (Phase I brief). Offers registration when the
 * customer has no merchant record yet (the entry point into the whole
 * merchant section), otherwise an at-a-glance overview: account/KYB
 * status, settlement balance, and recent transaction count — with the
 * other 6 merchant screens (profile, QR requests, transactions,
 * settlement, reports, settings) reachable via the tab strip.
 */
export function MerchantDashboardPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { merchant, merchantId, isLoading } = useMerchant();
  const [registerForm, setRegisterForm] = useState({
    businessName: '',
    businessType: 'sole_proprietor',
    businessCategory: 'retail',
    contactPhone: '',
    contactEmail: '',
    address: '',
  });
  const [balanceCurrency, setBalanceCurrency] = useState('SSP');

  const register = useMutation({
    mutationFn: () => registerMerchant(registerForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchants'] });
      showToast({ tone: 'success', message: 'Merchant account created — submit your business documents to activate it.' });
    },
  });

  const { data: balance } = useQuery({
    queryKey: ['merchant-balance', merchantId, balanceCurrency],
    queryFn: () => fetchSettlementBalance(merchantId, balanceCurrency),
    enabled: Boolean(merchantId) && merchant?.status === 'active',
  });
  const { data: transactions } = useQuery({
    queryKey: ['merchant-transactions', merchantId],
    queryFn: () => fetchMerchantTransactions(merchantId),
    enabled: Boolean(merchantId),
  });

  const days = lastSevenDays(transactions || []);

  if (isLoading) {
    return (
      <AppShell>
        <PageHeader title="Merchant dashboard" />
        <div className="mt-6">
          <SkeletonCardGrid count={2} />
        </div>
      </AppShell>
    );
  }

  if (!merchant) {
    return (
      <AppShell>
        <PageHeader
          title="Merchant portal"
          description="Register your business to accept BeelaPay payments, generate QR payment requests, and track settlements."
        />
        <div className="section-card mt-6 max-w-xl">
          <h2 className="text-lg font-semibold text-brand-900">Register as a merchant</h2>
          <form
            className="mt-4 grid grid-cols-1 gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              register.mutate();
            }}
          >
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Business name</span>
              <input className="input-field" value={registerForm.businessName} onChange={(e) => setRegisterForm((f) => ({ ...f, businessName: e.target.value }))} required />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Business type</span>
              <select className="input-field" value={registerForm.businessType} onChange={(e) => setRegisterForm((f) => ({ ...f, businessType: e.target.value }))}>
                {BUSINESS_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Business category</span>
              <select className="input-field" value={registerForm.businessCategory} onChange={(e) => setRegisterForm((f) => ({ ...f, businessCategory: e.target.value }))}>
                {BUSINESS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {plain(c)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Business contact phone</span>
              <input className="input-field" value={registerForm.contactPhone} onChange={(e) => setRegisterForm((f) => ({ ...f, contactPhone: e.target.value }))} required />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Business contact email (optional)</span>
              <input className="input-field" type="email" value={registerForm.contactEmail} onChange={(e) => setRegisterForm((f) => ({ ...f, contactEmail: e.target.value }))} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Business address (optional)</span>
              <input className="input-field" value={registerForm.address} onChange={(e) => setRegisterForm((f) => ({ ...f, address: e.target.value }))} />
            </label>
            {register.isError && <p className="text-sm text-danger">{register.error?.friendlyMessage || 'Registration failed.'}</p>}
            <Button type="submit" loading={register.isPending}>
              Register merchant account
            </Button>
          </form>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        title={merchant.businessName}
        description={merchant.kybReason}
        actions={
          <>
            <Badge status={merchant.status} />
            <Badge status={merchant.kybStatus} />
          </>
        }
      />
      <MerchantNavTabs />

      {merchant.status !== 'active' && (merchant.kybStatus === 'not_submitted' || merchant.kybStatus === 'additional_info_required') && (
        <div className="card mt-6 border border-amber-200 bg-amber-50">
          <p className="text-sm font-semibold text-ink-900">Finish setting up your merchant account</p>
          <p className="mt-1 text-sm text-ink-700">Submit your business documents on the Business profile page to activate payments.</p>
        </div>
      )}

      {merchant.status === 'active' && (
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div className="wallet-card bg-wallet-bright">
            <div className="relative z-10 flex items-center justify-between">
              <h2 className="text-sm font-medium uppercase tracking-wider text-white/70">Settlement balance</h2>
              <select
                className="rounded-md border-0 bg-white/15 px-2 py-1 text-xs font-semibold text-white"
                value={balanceCurrency}
                onChange={(e) => setBalanceCurrency(e.target.value)}
              >
                {merchant.settlementCurrencies.map((c) => (
                  <option key={c} value={c} className="text-brand-900">
                    {plain(c)}
                  </option>
                ))}
              </select>
            </div>
            <p className="figure relative z-10 mt-4 text-3xl font-semibold sm:text-4xl">{formatCurrency(balance?.ledgerMinor, balanceCurrency)}</p>
          </div>
          <StatCard label="Sold today" value={formatCurrency(days.at(-1).minor, 'SSP')} />
        </div>
      )}
      {merchant.status === 'active' && transactions && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="card">
            <h2 className="mb-3 text-lg font-semibold text-brand-900">Sales, last 7 days</h2>
            <ColumnChart label="Sales, last 7 days" values={days.map((d) => Number(d.minor) / 100)} labels={days.map((d) => d.label)} format={(v) => `${v.toLocaleString('en')} SSP`} />
          </div>
          <div className="card">
            <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-brand-900">Latest sales</h2><Link to="/merchant/transactions" className="text-sm font-medium text-brand-700">See all</Link></div>
            <ul className="mt-3 divide-y divide-ink-100">
              {transactions.slice(0, 5).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span><span className="block font-medium text-ink-900">{t.receiptNumber}</span><span className="text-ink-500">{formatDateTime(t.createdAt)}</span></span>
                  <span className="figure font-semibold text-ink-900">{formatCurrency(t.amountMinor, t.currency)}</span>
                </li>
              ))}
              {!transactions.length && <li className="py-3 text-sm text-ink-500">Your sales will show here.</li>}
            </ul>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default MerchantDashboardPage;
