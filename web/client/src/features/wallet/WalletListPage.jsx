import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient, useQueries } from '@tanstack/react-query';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { WalletCard } from '../../components/WalletCard.jsx';
import { SkeletonCardGrid } from '../../components/Skeleton.jsx';
import { EmptyState } from '../../components/States.jsx';
import { fetchWallets, createWallet, activateWallet, fetchWalletBalance } from './wallet.api.js';

const ACTIVE_CURRENCIES = ['SSP', 'USD'];

export function WalletListPage() {
  const queryClient = useQueryClient();
  const [currency, setCurrency] = useState(ACTIVE_CURRENCIES[0]);

  const { data: wallets, isLoading } = useQuery({ queryKey: ['wallets'], queryFn: fetchWallets });
  const balanceQueries = useQueries({
    queries: (wallets || []).map((wallet) => ({
      queryKey: ['wallet-balance', wallet.id],
      queryFn: () => fetchWalletBalance(wallet.id),
      enabled: Boolean(wallets),
    })),
  });

  const create = useMutation({
    mutationFn: createWallet,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wallets'] }),
  });

  const activate = useMutation({
    mutationFn: activateWallet,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wallets'] }),
  });

  return (
    <AppShell>
      <PageHeader
        title="Your wallets"
        description="Hold South Sudanese pounds and US dollars side by side."
      />

      <form
        className="card mt-6 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ currency });
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink-700">Currency</span>
          <select
            className="input-field"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {ACTIVE_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" loading={create.isPending}>
          Create wallet
        </Button>
        {create.isError && (
          <span className="text-sm text-danger">
            {create.error?.response?.data?.error?.message || 'Could not create wallet'}
          </span>
        )}
      </form>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading && <SkeletonCardGrid count={3} variant="wallet" />}
        {wallets?.map((wallet, i) => (
          <WalletCard
            key={wallet.id}
            wallet={wallet}
            balanceMinor={balanceQueries[i]?.data?.availableMinor}
            footer={
              <div className="flex gap-2">
                <Link className="rounded-md bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25" to={`/wallet/${wallet.id}`}>
                  View details
                </Link>
                {wallet.status === 'pending' && (
                  <button
                    type="button"
                    className="rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-brand-900 transition hover:bg-surface-50"
                    onClick={() => activate.mutate(wallet.id)}
                    disabled={activate.isPending}
                  >
                    {activate.isPending ? 'Activating…' : 'Activate'}
                  </button>
                )}
              </div>
            }
          />
        ))}
        {wallets && wallets.length === 0 && (
          <div className="card sm:col-span-2 lg:col-span-3">
            <EmptyState title="No wallets yet" description="Create one above to get started." />
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default WalletListPage;
