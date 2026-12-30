import React from 'react';
import { plain } from '../../components/labels.js';
import { useQuery } from '@tanstack/react-query';
import { formatDate } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { useMerchant } from './useMerchant.js';
import { MerchantNavTabs } from './MerchantNavTabs.jsx';
import { NoMerchantYet } from './NoMerchantYet.jsx';
import { fetchDocuments } from '../kyc/kyc.api.js';
import { ACCOUNT_STATUS_COPY, KYB_STATUS_COPY } from './merchantStatusCopy.js';

/**
 * Merchant settings (Phase I brief). Business-identity fields (name,
 * category, contact details) are edited on the Business profile page;
 * this screen is the read-only account summary a merchant needs for their
 * own records or a support ticket, plus their document checklist — the
 * API exposes no self-service settlement-currency change or account
 * closure endpoint yet, so this page does not pretend to offer either
 * (brief: "Do not leave fake buttons or decorative screens that appear
 * functional but have no implementation").
 */
export function MerchantSettingsPage() {
  const { merchant, merchantId } = useMerchant();
  const { data: documents } = useQuery({ queryKey: ['kyc-documents'], queryFn: fetchDocuments, enabled: Boolean(merchantId) });

  if (!merchant) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">Merchant settings</h1>
        <MerchantNavTabs />
        <NoMerchantYet />
      </AppShell>
    );
  }

  const statusCopy = ACCOUNT_STATUS_COPY[merchant.status] || ACCOUNT_STATUS_COPY.pending_approval;
  const kybCopy = KYB_STATUS_COPY[merchant.kybStatus] || KYB_STATUS_COPY.not_submitted;

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Merchant settings</h1>
      <MerchantNavTabs />

      <div className="card mt-6 max-w-2xl">
        <h2 className="text-lg font-semibold text-brand-900">Account summary</h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <dt className="text-ink-500">Merchant ID</dt>
          <dd className="figure font-medium text-brand-900">{merchant.id}</dd>
          <dt className="text-ink-500">Business type</dt>
          <dd className="font-medium text-brand-900">{plain(merchant.businessType)}</dd>
          <dt className="text-ink-500">Account status</dt>
          <dd className={`font-semibold ${statusCopy.tone}`}>{statusCopy.label}</dd>
          <dt className="text-ink-500">Business check</dt>
          <dd className={`font-semibold ${kybCopy.tone}`}>{kybCopy.label}</dd>
          <dt className="text-ink-500">Settlement currencies</dt>
          <dd className="font-medium text-brand-900">{(merchant.settlementCurrencies || []).join(', ') || 'None yet (pending activation)'}</dd>
          <dt className="text-ink-500">Registered</dt>
          <dd className="font-medium text-brand-900">{formatDate(merchant.createdAt)}</dd>
        </dl>
        <p className="mt-4 text-xs text-ink-400">
          To change your business details, use the Business profile page. For an account closure or an additional
          settlement currency, contact BeelaPay support with your merchant ID above.
        </p>
      </div>

      <div className="card mt-6 max-w-2xl">
        <h2 className="text-lg font-semibold text-brand-900">Document checklist</h2>
        <ul className="mt-4 divide-y divide-ink-100">
          {(documents || []).map((d) => (
            <li key={d.id} className="flex items-center justify-between py-2 text-sm">
              <span>{d.docType}</span>
              <span className="text-ink-500">{d.originalFilename}</span>
            </li>
          ))}
          {documents && documents.length === 0 && <li className="py-2 text-sm text-ink-500">No documents uploaded yet.</li>}
        </ul>
      </div>
    </AppShell>
  );
}

export default MerchantSettingsPage;
