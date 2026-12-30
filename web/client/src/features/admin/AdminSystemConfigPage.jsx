import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { displayToMinor, formatDateTime, minorToDisplay } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { PlatformSettings } from './PlatformSettings.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { useToast } from '../../components/Toast.jsx';
import { adminFetchProviderConfigs, adminSetProviderConfig } from '../payments/adminPayments.api.js';
import { adminFetchSmsConfig, adminSetSmsConfig } from '../merchants/merchants.api.js';

const FINANCE_OPERATOR_ROLES = ['finance_operator', 'admin', 'super_admin'];
const LEDGER_VIEWER_ROLES = ['finance_operator', 'finance_approver', 'compliance', 'admin', 'super_admin'];
const PROVIDER_MODES = ['success', 'failure', 'timeout', 'delayed', 'duplicate_callback', 'invalid_callback', 'outage'];
const SMS_MODES = ['success', 'failure', 'delayed', 'outage'];

/**
 * System configuration (Phase I brief): a single destination for the
 * platform's live, admin-adjustable settings — payment-provider
 * simulation mode and the SMS mode. Both already had
 * working endpoints (surfaced individually on the Payment integration
 * monitoring and Merchant & channel monitoring screens); this page is a
 * unified "system configuration" home for them rather than a third
 * reimplementation of the same calls.
 */
export function AdminSystemConfigPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const canView = (user?.roles || []).some((r) => LEDGER_VIEWER_ROLES.includes(r));
  const canOperate = (user?.roles || []).some((r) => FINANCE_OPERATOR_ROLES.includes(r));

  const [providerDrafts, setProviderDrafts] = useState({});
  const [smsModeDraft, setSmsModeDraft] = useState('');
  const [smsDelayDraft, setSmsDelayDraft] = useState('');

  const { data: providerConfigs } = useQuery({ queryKey: ['admin-provider-configs'], queryFn: adminFetchProviderConfigs, enabled: canView });
  const { data: smsConfig } = useQuery({ queryKey: ['admin-sms-config'], queryFn: adminFetchSmsConfig, enabled: canView });

  const setProviderConfig = useMutation({
    mutationFn: (provider) => {
      const draft = providerDrafts[provider] || {};
      const config = providerConfigs?.find((c) => c.provider === provider);
      return adminSetProviderConfig(provider, draft.mode || config?.mode || 'success', draft.delayMs ? Number(draft.delayMs) : config?.delayMs, {
        // Only what was typed, so a sample charge isn't saved as if it were a real one.
        ...(draft.SSP !== undefined && { SSP: displayToMinor(draft.SSP) }),
        ...(draft.USD !== undefined && { USD: displayToMinor(draft.USD) }),
      });
    },
    onSuccess: (_data, provider) => {
      setProviderDrafts((d) => ({ ...d, [provider]: undefined }));
      queryClient.invalidateQueries({ queryKey: ['admin-provider-configs'] });
      showToast({ tone: 'success', message: 'Provider configuration updated.' });
    },
  });

  const setSmsConfigMutation = useMutation({
    mutationFn: () => adminSetSmsConfig(smsModeDraft || smsConfig?.mode, smsDelayDraft ? Number(smsDelayDraft) : smsConfig?.delayMs),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-sms-config'] });
      showToast({ tone: 'success', message: 'SMS gateway configuration updated.' });
    },
  });

  if (!canView) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">Prices and settings</h1>
        <p className="mt-2 text-sm text-danger">Your role does not have access to system configuration.</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Prices and settings</h1>
      <p className="mt-1 text-sm text-ink-500">Prices, interest, banks, and the test controls for payment providers and SMS.</p>

      <PlatformSettings canOperate={canOperate} />

      <div className="card mt-6">
        <h2 className="text-lg font-semibold text-brand-900">Payment providers</h2>
        <p className="mt-1 text-sm text-ink-500">
          The charge is what the bank or provider itself takes for each payout. The customer pays it on top of the amount sent, and sees it before entering their PIN. A charge marked “Sample” is made up: replace it with the provider’s real price.
        </p>
        <div className="overflow-x-auto">
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-ink-500">
            <tr>
              <th className="pb-2">Provider</th>
              <th className="pb-2">Mode</th>
              <th className="pb-2">Delay (ms)</th>
              <th className="pb-2">Charge (SSP)</th>
              <th className="pb-2">Charge (USD)</th>
              <th className="pb-2">Last updated</th>
              {canOperate && <th className="pb-2">Action</th>}
            </tr>
          </thead>
          <tbody>
            {(providerConfigs || []).map((c) => (
              <tr key={c.provider} className="border-t border-ink-100">
                <td className="py-2 font-medium">{plain(c.provider)}</td>
                <td className="py-2">
                  {canOperate ? (
                    <select
                      className="input-field"
                      value={providerDrafts[c.provider]?.mode ?? c.mode}
                      onChange={(e) => setProviderDrafts((d) => ({ ...d, [c.provider]: { ...d[c.provider], mode: e.target.value } }))}
                    >
                      {PROVIDER_MODES.map((m) => (
                        <option key={m} value={m}>
                          {plain(m)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    c.mode
                  )}
                </td>
                <td className="py-2">
                  {canOperate ? (
                    <input
                      className="input-field w-24"
                      type="number"
                      value={providerDrafts[c.provider]?.delayMs ?? c.delayMs}
                      onChange={(e) => setProviderDrafts((d) => ({ ...d, [c.provider]: { ...d[c.provider], delayMs: e.target.value } }))}
                    />
                  ) : (
                    c.delayMs
                  )}
                </td>
                {['SSP', 'USD'].map((currency) => (
                  <td key={currency} className="py-2">
                    {c.chargeIsSample?.[currency] && <span className="block text-xs text-ink-500">Sample</span>}
                    {canOperate ? (
                      <input
                        className="input-field w-28"
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`${c.provider} charge in ${currency}`}
                        value={providerDrafts[c.provider]?.[currency] ?? minorToDisplay(c.chargeMinor?.[currency])}
                        onChange={(e) => setProviderDrafts((d) => ({ ...d, [c.provider]: { ...d[c.provider], [currency]: e.target.value } }))}
                      />
                    ) : (
                      minorToDisplay(c.chargeMinor?.[currency])
                    )}
                  </td>
                ))}
                <td className="py-2 text-ink-500">{formatDateTime(c.updatedAt)}</td>
                {canOperate && (
                  <td className="py-2">
                    <Button variant="secondary" loading={setProviderConfig.isPending} onClick={() => setProviderConfig.mutate(c.provider)}>
                      Apply
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      <div className="card mt-6">
        <h2 className="text-lg font-semibold text-brand-900">SMS</h2>
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Simulation mode</span>
            <select className="input-field" value={smsModeDraft || smsConfig?.mode || 'success'} onChange={(e) => setSmsModeDraft(e.target.value)}>
              {SMS_MODES.map((m) => (
                <option key={m} value={m}>
                  {plain(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Delay (ms)</span>
            <input className="input-field w-28" type="number" value={smsDelayDraft || smsConfig?.delayMs || ''} onChange={(e) => setSmsDelayDraft(e.target.value)} />
          </label>
          {canOperate && (
            <Button variant="secondary" loading={setSmsConfigMutation.isPending} onClick={() => setSmsConfigMutation.mutate()}>
              Apply
            </Button>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default AdminSystemConfigPage;
