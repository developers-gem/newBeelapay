import React, { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client.js';
import { AppShell } from '../components/AppShell.jsx';
import { Button } from '../components/Button.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { flows, groups } from './services.js';

/** Every service on one page, with a search box. */
export function ServicesPage() {
  const [query, setQuery] = useState('');
  const entries = groups.map(([title, items]) => [title, items.map(([a, b]) => (b.startsWith('/') ? [a, b] : [b, `/services/${a}`])).filter(([name]) => name.toLowerCase().includes(query.trim().toLowerCase()))]).filter(([, items]) => items.length);
  return (
    <AppShell>
      <PageHeader title="All services" description="Pay, travel, save and borrow from one wallet." />
      <input type="search" className="input-field mt-6 max-w-md" aria-label="Search services" placeholder="Search, for example “school”" value={query} onChange={(e) => setQuery(e.target.value)} />
      {entries.map(([title, items]) => (
        <section key={title} className="mt-8">
          <h2 className="text-lg font-semibold text-brand-900">{title}</h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {items.map(([name, to]) => <li key={name}><Link to={to} className="card-interactive block !p-4 font-medium text-brand-700">{name}</Link></li>)}
          </ul>
        </section>
      ))}
      {!entries.length && <p className="mt-8 text-ink-500">Nothing matches that. Try a shorter word.</p>}
      <p className="mt-8 text-sm text-ink-500">Company names are samples.</p>
    </AppShell>
  );
}

const show = (amount, currency) => `${amount.toLocaleString('en')} ${currency}`;

/** Paying for one service: who, what, how much, PIN, receipt. */
export function ServicePage() {
  const { flow: id } = useParams();
  return flows[id] ? <Flow key={id} flow={flows[id]} /> : <Navigate to="/services" replace />;
}

function Flow({ flow }) {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState(flow.provider[1][0]);
  const [values, setValues] = useState(flow.fields.map(([, start]) => (Array.isArray(start) ? start[0] : start)));
  const [chosen, setChosen] = useState(0);
  const [pin, setPin] = useState('');
  const option = flow.options[chosen];
  const [name, amount] = Array.isArray(option) ? [option[0], option[2]] : ['', option];
  const pay = useMutation({
    mutationFn: () => {
      if (pin.length !== 4) return Promise.reject(Object.assign(new Error(), { friendlyMessage: 'Enter four digits.' }));
      return flow.free ? Promise.resolve({ receiptNumber: null }) : apiClient.post('/demo/service', { amountMinor: String(amount * 100), currency: flow.currency, type: 'service_payment', memo: `${flow.title}, ${provider}` }).then((r) => r.data);
    },
    onSuccess: () => queryClient.invalidateQueries(),
    meta: { suppressErrorToast: true },
  });

  if (pay.isSuccess) {
    return (
      <AppShell>
        <div className="card mx-auto mt-4 max-w-md text-center" role="status">
          <h1 className="text-2xl font-semibold text-brand-900">{flow.free ? 'Sent' : 'Paid'}</h1>
          <p className="figure mt-2 text-3xl font-semibold text-brand-700">{show(amount, flow.currency)}</p>
          <p className="mt-2 text-ink-500">{flow.free || `${flow.title}, ${provider}`}</p>
          {flow.code && <div className="mt-5 rounded-lg bg-mint-100 p-4 text-mint-ink"><p className="text-sm">{flow.code[0]}</p><p className="figure mt-1 select-all text-xl font-semibold">{flow.code[1]}</p></div>}
          {pay.data.receiptNumber && <p className="mt-4 text-sm text-ink-500">Receipt {pay.data.receiptNumber}</p>}
          <div className="mt-6 flex justify-center gap-3"><Link to="/services" className="btn-secondary">All services</Link><Link to="/" className="btn-primary">Done</Link></div>
        </div>
      </AppShell>
    );
  }
  return (
    <AppShell>
      <PageHeader title={flow.title} />
      <form className="card mt-6 grid max-w-xl gap-5" onSubmit={(e) => { e.preventDefault(); pay.mutate(); }}>
        <label className="text-sm font-medium text-ink-700">{flow.provider[0]}
          <select className="input-field mt-1.5" value={provider} onChange={(e) => setProvider(e.target.value)}>{flow.provider[1].map((p) => <option key={p}>{p}</option>)}</select>
        </label>
        {flow.fields.map(([label, start], i) => {
          const set = (e) => setValues(values.map((v, n) => (n === i ? e.target.value : v)));
          return (
            <label key={label} className="text-sm font-medium text-ink-700">{label}
              {Array.isArray(start) ? <select className="input-field mt-1.5" value={values[i]} onChange={set}>{start.map((o) => <option key={o}>{o}</option>)}</select> : <input className="input-field mt-1.5" required value={values[i]} onChange={set} />}
            </label>
          );
        })}
        {flow.found && <p className="rounded-md bg-mint-100 px-3 py-2.5 text-sm font-medium text-mint-ink">Found: {flow.found}</p>}
        <fieldset>
          <legend className="text-sm font-medium text-ink-700">{Array.isArray(flow.options[0]) ? 'What to pay' : 'Amount'}</legend>
          <div className={`mt-1.5 grid gap-2 ${Array.isArray(flow.options[0]) ? '' : 'grid-cols-2'}`}>
            {flow.options.map((o, i) => {
              const [title, detail, price] = Array.isArray(o) ? o : [show(o, flow.currency)];
              return (
                <label key={title} className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-sm has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-500 ${i === chosen ? 'border-brand-700 bg-brand-100' : 'border-ink-300'}`}>
                  <input type="radio" name="option" className="sr-only" checked={i === chosen} onChange={() => setChosen(i)} />
                  <span><span className="font-semibold text-brand-900">{title}</span>{detail && <span className="block text-ink-500">{detail}</span>}</span>
                  {price && <span className="figure font-semibold text-brand-900">{show(price, flow.currency)}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="text-sm font-medium text-ink-700">PIN
          <input className="input-field mt-1.5 max-w-[9rem]" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          <span className="mt-1 block font-normal text-ink-500">Any four digits in the demo.</span>
        </label>
        {pay.isError && <p role="alert" className="text-sm text-danger">{pay.error.friendlyMessage}</p>}
        <Button type="submit" loading={pay.isPending}>{flow.button}: {name ? `${name}, ` : ''}{show(amount, flow.currency)}</Button>
        {flow.note && <p className="text-sm text-ink-500">{flow.note}</p>}
      </form>
    </AppShell>
  );
}
