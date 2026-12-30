import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatCurrency } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { Sparkline } from '../../components/Sparkline.jsx';
import { useMerchant } from './useMerchant.js';
import { MerchantNavTabs } from './MerchantNavTabs.jsx';
import { NoMerchantYet } from './NoMerchantYet.jsx';
import { fetchMerchantReport } from './merchants.api.js';

/** Reports (Phase I brief): daily/monthly settled-activity reporting. */
export function MerchantReportsPage() {
  const { merchant, merchantId } = useMerchant();
  const [granularity, setGranularity] = useState('day');

  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ['merchant-report', merchantId, granularity],
    queryFn: () => fetchMerchantReport(merchantId, { granularity }),
    enabled: Boolean(merchantId),
  });

  if (!merchant) {
    return (
      <AppShell>
        <PageHeader title="Reports" />
        <MerchantNavTabs />
        <NoMerchantYet />
      </AppShell>
    );
  }

  const netSeries = (report || []).map((r) => Number(r.netMinor || 0));

  return (
    <AppShell>
      <PageHeader title="Reports" description="Daily or monthly settled-activity reporting for your business." />
      <MerchantNavTabs />
      <div className="section-card mt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand-900">Settled activity</h2>
          <select className="input-field w-32" value={granularity} onChange={(e) => setGranularity(e.target.value)}>
            <option value="day">Daily</option>
            <option value="month">Monthly</option>
          </select>
        </div>
        {netSeries.length > 1 && (
          <div className="mt-4 rounded-md bg-surface-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Net settlement trend</p>
            <Sparkline values={netSeries} width={320} height={64} className="mt-2 w-full" />
          </div>
        )}
        <div className="mt-4">
          <DataTable
            isLoading={isLoading}
            error={error}
            onRetry={refetch}
            rows={report || []}
            getRowKey={(row) => row.period}
            pageSize={20}
            emptyTitle="No settled activity in this period yet"
            columns={[
              { key: 'period', header: 'Period' },
              { key: 'count', header: 'Count', align: 'right' },
              { key: 'gross', header: 'Gross', align: 'right', render: (r) => formatCurrency(r.grossMinor, r.currency) },
              { key: 'fee', header: 'Fee', align: 'right', render: (r) => formatCurrency(r.feeMinor, r.currency) },
              { key: 'net', header: 'Net', align: 'right', render: (r) => formatCurrency(r.netMinor, r.currency) },
            ]}
          />
        </div>
      </div>
    </AppShell>
  );
}

export default MerchantReportsPage;
