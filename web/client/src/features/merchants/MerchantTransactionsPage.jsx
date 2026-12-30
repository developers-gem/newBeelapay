import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { plain } from '../../components/labels.js';
import { AppShell } from '../../components/AppShell.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { useMerchant } from './useMerchant.js';
import { MerchantNavTabs } from './MerchantNavTabs.jsx';
import { NoMerchantYet } from './NoMerchantYet.jsx';
import { fetchMerchantTransactions } from './merchants.api.js';

/** Transactions (Phase I brief): the merchant's own received-payment history. */
export function MerchantTransactionsPage() {
  const { merchant, merchantId } = useMerchant();
  const { data: transactions, isLoading, error, refetch } = useQuery({
    queryKey: ['merchant-transactions', merchantId],
    queryFn: () => fetchMerchantTransactions(merchantId),
    enabled: Boolean(merchantId),
  });

  if (!merchant) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">Transactions</h1>
        <MerchantNavTabs />
        <NoMerchantYet />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Transactions</h1>
      <MerchantNavTabs />
      <div className="card mt-6">
        <DataTable
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          rows={transactions || []}
          pageSize={15}
          emptyTitle="No transactions yet"
          searchPlaceholder="Search by receipt number"
          searchableText={(t) => t.receiptNumber || ''}
          columns={[
            { key: 'createdAt', header: 'Date', render: (t) => formatDateTime(t.createdAt) },
            { key: 'gross', header: 'Gross', align: 'right', render: (t) => <span className="figure">{formatCurrency(t.amountMinor, t.currency)}</span> },
            { key: 'fee', header: 'Fee', align: 'right', render: (t) => <span className="figure">{formatCurrency(t.feeMinor, t.currency)}</span> },
            { key: 'net', header: 'Net', align: 'right', render: (t) => <span className="figure">{formatCurrency(t.netMinor, t.currency)}</span> },
            { key: 'status', header: 'Status', render: (r) => plain(r.status) },
            { key: 'receiptNumber', header: 'Receipt', render: (t) => t.receiptNumber || '—' },
          ]}
        />
      </div>
    </AppShell>
  );
}

export default MerchantTransactionsPage;
