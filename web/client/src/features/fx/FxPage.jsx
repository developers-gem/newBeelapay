import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { Badge } from '../../components/Badge.jsx';
import { SuccessState } from '../../components/States.jsx';
import { fetchWallets } from '../wallet/wallet.api.js';
import { createQuote, lockQuote, convertQuote } from './fx.api.js';

const ACTIVE_CURRENCIES = ['SSP', 'USD'];

export function FxPage() {
  const queryClient = useQueryClient();
  const { data: wallets } = useQuery({ queryKey: ['wallets'], queryFn: fetchWallets });

  const [sourceCurrency, setSourceCurrency] = useState('SSP');
  const [targetCurrency, setTargetCurrency] = useState('USD');
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState(null);
  const [sourceWalletId, setSourceWalletId] = useState('');
  const [targetWalletId, setTargetWalletId] = useState('');

  const createQuoteMutation = useMutation({
    mutationFn: () => {
      const sourceAmountMinor = String(Math.round(parseFloat(amount || '0') * 100));
      return createQuote({ sourceCurrency, targetCurrency, sourceAmountMinor });
    },
    onSuccess: setQuote,
  });

  const lockMutation = useMutation({
    mutationFn: () => lockQuote(quote.id),
    onSuccess: setQuote,
  });

  const convertMutation = useMutation({
    mutationFn: () => convertQuote(quote.id, { sourceWalletId, targetWalletId }),
    onSuccess: (result) => {
      setQuote(result.quote);
      queryClient.invalidateQueries({ queryKey: ['wallets'] });
      queryClient.invalidateQueries({ queryKey: ['wallet-balance'] });
    },
  });

  return (
    <AppShell>
      <PageHeader
        title="Currency exchange"
        description="Get a guaranteed recipient amount, lock it in, then convert at your pace."
      />

      <div className="section-card mt-6">
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            createQuoteMutation.mutate();
          }}
        >
          <div className="flex items-end gap-2 sm:col-span-2">
            <label className="flex flex-1 flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">From</span>
              <select className="input-field" value={sourceCurrency} onChange={(e) => setSourceCurrency(e.target.value)}>
                {ACTIVE_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-label="Swap currencies"
              className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-pill border border-ink-300 bg-white text-ink-500 transition hover:bg-surface-100 hover:text-brand-500"
              onClick={() => {
                setSourceCurrency(targetCurrency);
                setTargetCurrency(sourceCurrency);
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M7 7h12l-3.5-3.5M17 17H5l3.5 3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <label className="flex flex-1 flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">To</span>
              <select className="input-field" value={targetCurrency} onChange={(e) => setTargetCurrency(e.target.value)}>
                {ACTIVE_CURRENCIES.filter((c) => c !== sourceCurrency).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Amount ({sourceCurrency})</span>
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
          <div className="flex items-end">
            <Button type="submit" loading={createQuoteMutation.isPending}>
              Get quote
            </Button>
          </div>
        </form>
        {createQuoteMutation.isError && (
          <p className="mt-2 text-sm text-danger">
            {createQuoteMutation.error?.response?.data?.error?.message || 'Could not get a quote'}
          </p>
        )}
      </div>

      {quote && (
        <div className="section-card mt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-brand-900">Quote</h2>
            <Badge status={quote.status} />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-ink-500">Rate (incl. spread)</dt>
              <dd className="figure font-medium">{quote.effectiveRate}</dd>
            </div>
            <div>
              <dt className="text-ink-500">Fee</dt>
              <dd className="figure font-medium">{formatCurrency(quote.feeMinor, quote.sourceCurrency)}</dd>
            </div>
            <div>
              <dt className="text-ink-500">You&apos;ll receive</dt>
              <dd className="figure font-medium text-mint-ink">{quote.targetAmountMinor} ({quote.targetCurrency} minor units)</dd>
            </div>
            <div>
              <dt className="text-ink-500">Status</dt>
              <dd className="font-medium capitalize">{quote.status}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-ink-500">Expires: {new Date(quote.expiresAt).toLocaleTimeString()}</p>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            {quote.status === 'active' && (
              <Button variant="secondary" onClick={() => lockMutation.mutate()} loading={lockMutation.isPending}>
                Lock quote
              </Button>
            )}
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Source wallet ID ({quote.sourceCurrency})</span>
              <select className="input-field" value={sourceWalletId} onChange={(e) => setSourceWalletId(e.target.value)}>
                <option value="">Select…</option>
                {wallets?.filter((w) => w.currency === quote.sourceCurrency).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Target wallet ID ({quote.targetCurrency})</span>
              <select className="input-field" value={targetWalletId} onChange={(e) => setTargetWalletId(e.target.value)}>
                <option value="">Select…</option>
                {wallets?.filter((w) => w.currency === quote.targetCurrency).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.id}
                  </option>
                ))}
              </select>
            </label>
            <Button
              onClick={() => convertMutation.mutate()}
              loading={convertMutation.isPending}
              disabled={!sourceWalletId || !targetWalletId || quote.status === 'consumed'}
            >
              Convert now
            </Button>
          </div>
          {convertMutation.isError && (
            <p className="mt-2 text-sm text-danger">
              {convertMutation.error?.response?.data?.error?.message || 'Conversion failed'}
            </p>
          )}
          {convertMutation.isSuccess && (
            <SuccessState
              title="Conversion complete"
              description={`Your ${quote.sourceCurrency} was converted to ${quote.targetCurrency} at the locked rate.`}
            />
          )}
        </div>
      )}
    </AppShell>
  );
}

export default FxPage;
