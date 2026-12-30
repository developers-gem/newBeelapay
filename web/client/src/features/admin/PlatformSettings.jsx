import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { displayToMinor, minorToDisplay } from '@beelapay/shared/format';
import { apiClient } from '../../api/client.js';
import { Button } from '../../components/Button.jsx';
import { ErrorState, LoadingState } from '../../components/States.jsx';
import { useToast } from '../../components/Toast.jsx';

const CURRENCIES = ['SSP', 'USD'];
const percent = (bps) => `${bps / 100}%`;

/** Card price, savings interest and the bank list: what staff set themselves. */
export function PlatformSettings({ canOperate }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data, error, refetch } = useQuery({ queryKey: ['platform-settings'], queryFn: () => apiClient.get('/admin/settings').then((r) => r.data) });
  const save = useMutation({
    mutationFn: (changes) => apiClient.patch('/admin/settings', changes).then((r) => r.data),
    onSuccess: (settings) => {
      queryClient.setQueryData(['platform-settings'], settings);
      showToast({ tone: 'success', message: 'Settings saved.' });
    },
  });
  if (error) return <div className="mt-6"><ErrorState error={error} onRetry={refetch} /></div>;
  if (!data) return <LoadingState label="Loading settings…" />;
  const shared = { canOperate, save };
  return (
    <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <AmountsForm
        {...shared}
        key={`price-${data.updatedAt}`}
        title="Price of a card"
        note="Paid once, when a customer orders any of the four cards."
        label={(c) => `Card price (${c})`}
        initial={Object.fromEntries(CURRENCIES.map((c) => [c, minorToDisplay(data.cardPriceMinor[c])]))}
        toChanges={(form) => ({ cardPriceMinor: Object.fromEntries(CURRENCIES.map((c) => [c, displayToMinor(form[c])])) })}
      />
      <AmountsForm
        {...shared}
        key={`interest-${data.updatedAt}`}
        title="Interest on Anaya"
        note={`This month: ${CURRENCIES.map((c) => `${percent(data.savingsInterestBps[c])} on ${c}`).join(', ')}. A change starts on the 1st of next month.`}
        label={(c) => `Next month’s yearly rate, % (${c})`}
        max="20"
        initial={Object.fromEntries(CURRENCIES.map((c) => [c, String(data.nextMonthSavingsInterestBps[c] / 100)]))}
        toChanges={(form) => ({ savingsInterestBps: Object.fromEntries(CURRENCIES.map((c) => [c, Math.round(Number(form[c]) * 100)])) })}
      />
      <Banks {...shared} key={`banks-${data.updatedAt}`} banks={data.banks} areSamples={data.banksAreSamples} />
    </div>
  );
}

function AmountsForm({ title, note, label, initial, toChanges, max, canOperate, save }) {
  const [form, setForm] = useState(initial);
  return (
    <form className="card min-w-0" onSubmit={(e) => { e.preventDefault(); save.mutate(toChanges(form)); }}>
      <h2 className="text-lg font-semibold text-brand-900">{title}</h2>
      <p className="mt-1 text-sm text-ink-500">{note}</p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        {CURRENCIES.map((c) => (
          <label key={c} className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">{label(c)}</span>
            <input className="input-field w-40" type="number" min="0" max={max} step="0.01" required disabled={!canOperate} value={form[c]} onChange={(e) => setForm({ ...form, [c]: e.target.value })} />
          </label>
        ))}
        {canOperate && <Button type="submit" variant="secondary" loading={save.isPending}>Save</Button>}
      </div>
    </form>
  );
}

function Banks({ banks, areSamples, canOperate, save }) {
  const [list, setList] = useState(banks);
  const edit = (index, change) => setList(list.map((b, i) => (i === index ? { ...b, ...change } : b)));
  return (
    <form className="card min-w-0 lg:col-span-2" onSubmit={(e) => { e.preventDefault(); save.mutate({ banks: list }); }}>
      <h2 className="text-lg font-semibold text-brand-900">Banks customers can send money to</h2>
      {areSamples && (
        <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink-700">
          Sample list. BeelaPay has no agreement with these banks, and the codes are made up. Replace it before opening.
        </p>
      )}
      <ul className="mt-4 divide-y divide-ink-100 text-sm">
        {list.map((bank, i) => (
          <li key={i} className="flex flex-wrap items-center gap-3 py-2">
            <input className="input-field min-w-0 flex-1 basis-48" aria-label={`Bank ${i + 1} name`} required minLength={2} maxLength={80} disabled={!canOperate} value={bank.name} onChange={(e) => edit(i, { name: e.target.value })} />
            <input className="input-field w-32" aria-label={`Bank ${i + 1} code`} required pattern="[A-Z0-9_\-]{2,20}" title="2 to 20 capital letters or numbers" disabled={!canOperate} value={bank.code} onChange={(e) => edit(i, { code: e.target.value.toUpperCase() })} />
            <label className="flex items-center gap-2"><input type="checkbox" disabled={!canOperate} checked={bank.active} onChange={(e) => edit(i, { active: e.target.checked })} /> On</label>
            {canOperate && <button type="button" className="text-ink-500 underline" disabled={list.length === 1} aria-label={`Remove bank ${i + 1}`} onClick={() => setList(list.filter((_, j) => j !== i))}>Remove</button>}
          </li>
        ))}
      </ul>
      {canOperate && (
        <div className="mt-4 flex gap-3">
          <Button type="button" variant="secondary" onClick={() => setList([...list, { code: '', name: '', active: true }])}>Add a bank</Button>
          <Button type="submit" loading={save.isPending}>Save banks</Button>
        </div>
      )}
    </form>
  );
}
