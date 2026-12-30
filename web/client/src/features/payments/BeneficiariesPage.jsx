import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { useToast } from '../../components/Toast.jsx';
import { fetchBanks, fetchBeneficiaries, createBeneficiary, removeBeneficiary } from './payments.api.js';

const BENEFICIARY_TYPES = [
  { value: 'internal', label: 'Another BeelaPay customer' },
  { value: 'bank_ssipss', label: 'Bank / SSIPSS' },
  { value: 'mobile_money_momo', label: 'MoMo mobile money' },
  { value: 'mobile_money_mgurush', label: 'mGurush mobile money' },
];

const TYPE_LABEL = Object.fromEntries(BENEFICIARY_TYPES.map((t) => [t.value, t.label]));

const EMPTY_FORM = { type: 'internal', label: '', phone: '', accountRef: '', bankCode: '', currency: 'SSP' };

/** Beneficiaries (Phase I brief): saved payees for transfers, split out of the old combined PaymentsPage into its own screen. */
export function BeneficiariesPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);

  const { data: beneficiaries, isLoading, error, refetch } = useQuery({ queryKey: ['beneficiaries'], queryFn: fetchBeneficiaries });
  const { data: banks = [] } = useQuery({ queryKey: ['banks'], queryFn: fetchBanks, enabled: form.type === 'bank_ssipss' });

  const addBeneficiary = useMutation({
    mutationFn: () =>
      createBeneficiary({
        type: form.type,
        label: form.label,
        phone: form.type === 'internal' ? form.phone : undefined,
        accountRef: form.type === 'internal' ? undefined : form.accountRef,
        bankCode: form.type === 'bank_ssipss' ? form.bankCode : undefined,
        currency: form.currency,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['beneficiaries'] });
      setForm(EMPTY_FORM);
      showToast({ tone: 'success', message: 'Beneficiary saved.' });
    },
  });

  const deleteBeneficiary = useMutation({
    mutationFn: (beneficiaryId) => removeBeneficiary(beneficiaryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['beneficiaries'] });
      setPendingDeleteId(null);
      showToast({ tone: 'success', message: 'Beneficiary removed.' });
    },
  });

  const pendingDelete = (beneficiaries || []).find((b) => b.id === pendingDeleteId);

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Beneficiaries</h1>
      <p className="mt-1 text-sm text-ink-500">Saved payees for transfers — other BeelaPay customers, banks and mobile-money accounts.</p>

      <div className="card mt-6">
        <h2 className="text-lg font-semibold text-brand-900">Saved beneficiaries</h2>
        <div className="mt-4">
          <DataTable
            isLoading={isLoading}
            error={error}
            onRetry={refetch}
            rows={beneficiaries || []}
            emptyTitle="No saved beneficiaries yet"
            emptyDescription="Add one below to make future transfers faster."
            searchPlaceholder="Search by label"
            searchableText={(b) => b.label}
            columns={[
              { key: 'label', header: 'Label' },
              { key: 'type', header: 'Type', render: (b) => TYPE_LABEL[b.type] || b.type },
              { key: 'currency', header: 'Currency' },
              {
                key: 'action',
                header: 'Action',
                render: (b) => (
                  <button className="text-danger" onClick={() => setPendingDeleteId(b.id)}>
                    Remove
                  </button>
                ),
              },
            ]}
          />
        </div>
      </div>

      <div className="card mt-6 max-w-2xl">
        <h2 className="text-lg font-semibold text-brand-900">Add a beneficiary</h2>
        <form
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            addBeneficiary.mutate();
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Type</span>
            <select className="input-field" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
              {BENEFICIARY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Label</span>
            <input className="input-field" value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} required />
          </label>
          {form.type === 'internal' ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Their phone number</span>
              <input className="input-field" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} required />
            </label>
          ) : (
            <>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium text-ink-700">{form.type === 'bank_ssipss' ? 'Bank account number' : 'Mobile money number'}</span>
                <input className="input-field" value={form.accountRef} onChange={(e) => setForm((f) => ({ ...f, accountRef: e.target.value }))} required />
              </label>
              {form.type === 'bank_ssipss' && (
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium text-ink-700">Bank</span>
                  <select className="input-field" value={form.bankCode} onChange={(e) => setForm((f) => ({ ...f, bankCode: e.target.value }))} required>
                    <option value="">Choose a bank</option>
                    {banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                  </select>
                </label>
              )}
            </>
          )}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Currency</span>
            <input className="input-field" value={form.currency} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))} required />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" variant="secondary" loading={addBeneficiary.isPending}>
              Save beneficiary
            </Button>
            {addBeneficiary.isError && (
              <span className="ml-3 text-sm text-danger">{addBeneficiary.error?.friendlyMessage || 'Could not save beneficiary'}</span>
            )}
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteId)}
        title="Remove this beneficiary?"
        description={pendingDelete ? `"${pendingDelete.label}" will no longer be available to select when sending a transfer.` : undefined}
        confirmLabel="Remove"
        tone="danger"
        loading={deleteBeneficiary.isPending}
        onConfirm={() => deleteBeneficiary.mutate(pendingDeleteId)}
        onCancel={() => setPendingDeleteId(null)}
      />
    </AppShell>
  );
}

export default BeneficiariesPage;
