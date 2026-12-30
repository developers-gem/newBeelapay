import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { PageHeader } from '../../components/PageHeader.jsx';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { StatCard } from '../../components/StatCard.jsx';
import { WalletCard } from '../../components/WalletCard.jsx';
import { SkeletonCardGrid, SkeletonTable, SkeletonWalletCard } from '../../components/Skeleton.jsx';
import { EmptyState } from '../../components/States.jsx';
import {
  fetchWallet,
  fetchWalletBalance,
  fetchWalletHistory,
  activateWallet,
  freezeWallet,
  unfreezeWallet,
  transferFromWallet,
} from './wallet.api.js';


export function WalletDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [destinationWalletId, setDestinationWalletId] = useState('');
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [pin, setPin] = useState('');
  const [freezeReason, setFreezeReason] = useState('');

  const { data: wallet } = useQuery({ queryKey: ['wallet', id], queryFn: () => fetchWallet(id) });
  const { data: balance } = useQuery({ queryKey: ['wallet-balance', id], queryFn: () => fetchWalletBalance(id) });
  const { data: history } = useQuery({ queryKey: ['wallet-history', id], queryFn: () => fetchWalletHistory(id) });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['wallet', id] });
    queryClient.invalidateQueries({ queryKey: ['wallet-balance', id] });
    queryClient.invalidateQueries({ queryKey: ['wallet-history', id] });
  };

  const activate = useMutation({ mutationFn: () => activateWallet(id), onSuccess: invalidate });
  const freeze = useMutation({ mutationFn: () => freezeWallet(id, freezeReason), onSuccess: invalidate });
  const unfreeze = useMutation({ mutationFn: () => unfreezeWallet(id), onSuccess: invalidate });

  const transfer = useMutation({
    mutationFn: () => {
      const amountMinor = String(Math.round(parseFloat(amount || '0') * 100));
      return transferFromWallet(id, { destinationWalletId, amountMinor, memo: memo || undefined, pin });
    },
    onSettled: () => setPin(''),
    onSuccess: () => {
      invalidate();
      setDestinationWalletId('');
      setAmount('');
      setMemo('');
    },
  });

  if (!wallet) {
    return (
      <AppShell>
        <div className="max-w-sm">
          <SkeletonWalletCard />
        </div>
        <div className="mt-6">
          <SkeletonCardGrid count={4} />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader title={wallet.displayName || wallet.name || `${wallet.currency} wallet`} />
      <div className="mt-6 max-w-sm">
        <WalletCard wallet={wallet} balanceMinor={balance?.availableMinor} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Available" value={balance && formatCurrency(balance.availableMinor)} currency={wallet.currency} loading={!balance} />
        <StatCard label="Ledger" value={balance && formatCurrency(balance.ledgerMinor)} currency={wallet.currency} loading={!balance} />
        <StatCard label="Held" value={balance && formatCurrency(balance.heldMinor)} currency={wallet.currency} loading={!balance} />
        <StatCard label="Pending" value={balance && formatCurrency(balance.pendingMinor)} currency={wallet.currency} loading={!balance} />
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        {wallet.status === 'pending' && (
          <Button onClick={() => activate.mutate()} loading={activate.isPending}>
            Activate wallet
          </Button>
        )}
        {wallet.status === 'active' && (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              freeze.mutate();
            }}
          >
            <input
              className="input-field"
              placeholder="Reason to freeze"
              value={freezeReason}
              onChange={(e) => setFreezeReason(e.target.value)}
            />
            <Button variant="danger" type="submit" loading={freeze.isPending}>
              Freeze
            </Button>
          </form>
        )}
        {wallet.status === 'frozen' && wallet.frozenBy !== 'customer' && (
          <p className="text-sm text-ink-500">This wallet was frozen by BeelaPay. Please contact support.</p>
        )}
        {wallet.status === 'frozen' && wallet.frozenBy === 'customer' && (
          <Button variant="secondary" onClick={() => unfreeze.mutate()} loading={unfreeze.isPending}>
            Unfreeze
          </Button>
        )}
      </div>

      <div className="section-card mt-8">
        <h2 className="text-lg font-semibold text-brand-900">Send a transfer</h2>
        <p className="mt-1 text-sm text-ink-500">
          Same-currency transfer to another BeelaPay wallet. Cross-currency conversions use the FX page.
        </p>
        <form
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            transfer.mutate();
          }}
        >
          <label className="flex flex-col gap-1 text-sm sm:col-span-1">
            <span className="font-medium text-ink-700">Destination wallet ID</span>
            <input
              className="input-field"
              value={destinationWalletId}
              onChange={(e) => setDestinationWalletId(e.target.value)}
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Amount ({wallet.currency})</span>
            <input
              className="input-field"
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Memo (optional)</span>
            <input className="input-field" value={memo} onChange={(e) => setMemo(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Transaction PIN</span>
            <input
              className="input-field"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]{4,6}"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              required
            />
          </label>
          <div className="sm:col-span-3">
            <Button type="submit" loading={transfer.isPending} disabled={wallet.status !== 'active'}>
              Send
            </Button>
            {transfer.isError && (
              <span className="ml-3 text-sm text-danger">
                {transfer.error?.response?.data?.error?.message || 'Transfer failed'}
              </span>
            )}
          </div>
        </form>
      </div>

      <div className="section-card mt-8">
        <h2 className="text-lg font-semibold text-brand-900">Transaction history</h2>
        {!history ? (
          <div className="mt-4" role="status" aria-live="polite">
            <span className="sr-only">Loading transaction history…</span>
            <SkeletonTable rows={5} columns={4} />
          </div>
        ) : history.length === 0 ? (
          <EmptyState title="No transactions yet" description="Activity on this wallet will appear here." />
        ) : (
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-ink-500">
              <tr>
                <th className="pb-2">Date</th>
                <th className="pb-2">Type</th>
                <th className="pb-2">Direction</th>
                <th className="pb-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {history.map((entry) => (
                <tr key={entry.id} className="border-t border-ink-100">
                  <td className="py-2">{formatDateTime(entry.createdAt)}</td>
                  <td className="py-2">{entry.description || entry.transactionType}</td>
                  <td className="py-2 capitalize">{entry.direction}</td>
                  <td className={`figure py-2 text-right font-medium ${entry.direction === 'debit' ? 'text-ink-900' : 'text-mint-ink'}`}>
                    {entry.direction === 'debit' ? '-' : '+'}
                    {entry.amount} {entry.currency}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AppShell>
  );
}

export default WalletDetailPage;
