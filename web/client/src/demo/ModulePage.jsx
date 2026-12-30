import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client.js';
import { AppShell } from '../components/AppShell.jsx';
import { Badge } from '../components/Badge.jsx';
import { Button } from '../components/Button.jsx';
import { ColumnChart } from '../components/ColumnChart.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { DataTable } from '../components/DataTable.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { BarChart } from '../components/Sparkline.jsx';
import { useToast } from '../components/Toast.jsx';

const TONES = {
  success: ['Live', 'Active', 'Paid', 'Approved', 'Arrived', 'Done', 'Ready', 'Running', 'Open now', 'Matches', 'Delivered', 'Set', 'In stock', 'Regular', 'Cleared', 'Finished', 'Paid back', 'Super agent', 'Owner', 'Sent', 'Refunded', 'Published'],
  warning: ['Waiting', 'Testing', 'Due', 'Late', 'Low float', 'Nearly gone', 'Being checked', 'Being paid', 'Being made', 'Slow', 'Papers needed', 'To do', 'To confirm', 'Waiting for approval', 'Waiting for second person', 'New', 'Reminded', 'Open'],
  danger: ['Blocked', 'Turned down', 'Failed', 'Off', 'Cancelled'],
  info: ['Automatic', 'Scheduled', 'Preparing', 'Being built', 'Ordered', 'Seen', 'Offered', 'Invited', 'New plan', 'Business'],
};
const toneOf = (status) => Object.keys(TONES).find((tone) => TONES[tone].includes(status)) || 'neutral';

/** Changes stay while the page is open, also when moving to another screen and back. */
const kept = new Map();
function useRows(key, tab) {
  if (!kept.has(key)) kept.set(key, tab.rows.map((cells, i) => ({ id: `${key}${i}`, cells })));
  const [, redraw] = useState(0);
  return [kept.get(key), (next) => { kept.set(key, next); redraw((n) => n + 1); }];
}

function AddForm({ add, onAdd, onCancel }) {
  const [values, setValues] = useState(() => add.fields.map(([, start]) => (Array.isArray(start) ? start[0] : start)));
  const set = (i, value) => setValues(values.map((v, n) => (n === i ? value : v)));
  return (
    <form className="mb-5 rounded-lg bg-surface-100 p-4" onSubmit={(e) => { e.preventDefault(); onAdd([...values, add.status]); }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {add.fields.map(([label, start], i) => (
          <label key={label} className="text-sm font-medium text-ink-700">
            {label}
            {Array.isArray(start) ? (
              <select className="input-field mt-1.5" value={values[i]} onChange={(e) => set(i, e.target.value)}>{start.map((o) => <option key={o}>{o}</option>)}</select>
            ) : (
              <input className="input-field mt-1.5" required value={values[i]} onChange={(e) => set(i, e.target.value)} />
            )}
          </label>
        ))}
      </div>
      <div className="mt-4 flex gap-3">
        <Button type="submit">{add.label}</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function Table({ id, tab }) {
  const { showToast } = useToast();
  const [rows, setRows] = useRows(id, tab);
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState(null); // { row, action } waiting for a yes
  const status = tab.columns.indexOf('Status');
  const run = (row, action) => {
    if (action.to) setRows(rows.map((r) => (r.id === row.id ? { ...r, cells: r.cells.map((c, i) => (i === status ? action.to : c)) } : r)));
    showToast({ tone: 'success', message: `${row.cells[0]}: ${action.to ? action.to.toLowerCase() : action.label.toLowerCase()}.` });
    setAsking(null);
  };
  const columns = tab.columns.map((header, i) => ({
    key: header, header, className: i === 0 ? 'font-medium text-brand-900' : '',
    render: ({ cells }) => (i === status ? <Badge tone={toneOf(cells[i])}><span className="normal-case">{cells[i]}</span></Badge> : cells[i] || '—'),
  }));
  if (tab.actions) {
    columns.push({
      key: 'do', header: <span className="sr-only">Actions</span>, align: 'right',
      render: (row) => (
        <span className="flex justify-end gap-4 whitespace-nowrap">
          {tab.actions.filter((a) => !a.when || a.when.includes(row.cells[status])).map((a) => (
            <button key={a.label} type="button" className={`font-medium ${a.danger ? 'text-danger' : 'text-brand-700'}`} onClick={() => (a.danger ? setAsking({ row, action: a }) : run(row, a))}>{a.label}</button>
          ))}
        </span>
      ),
    });
  }
  return (
    <>
      {tab.add && !adding && <Button className="mb-4" onClick={() => setAdding(true)}>{tab.add.label}</Button>}
      {adding && <AddForm add={tab.add} onCancel={() => setAdding(false)} onAdd={(cells) => { setRows([{ id: `${id}${Date.now()}`, cells }, ...rows]); setAdding(false); showToast({ tone: 'success', message: `${cells[0]} added.` }); }} />}
      <DataTable rows={rows} columns={columns} pageSize={10} caption={tab.name} searchPlaceholder={rows.length > 5 ? 'Search' : undefined} searchableText={(r) => r.cells.join(' ')} />
      <ConfirmDialog open={Boolean(asking)} title={asking && `${asking.action.label}: ${asking.row.cells[0]}?`} confirmLabel={asking?.action.label} tone="danger" onConfirm={() => run(asking.row, asking.action)} onCancel={() => setAsking(null)} />
    </>
  );
}

function Offer({ offer, page }) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [done, setDone] = useState(false);
  const take = useMutation({
    mutationFn: () => (offer.amountMinor > 0 ? apiClient.post('/demo/service', { amountMinor: String(offer.amountMinor), type: 'service_payment', memo: `${page}: ${offer.title}` }) : Promise.resolve()),
    onSuccess: () => { setDone(true); queryClient.invalidateQueries(); showToast({ tone: 'success', message: offer.done }); },
  });
  return (
    <div className="card flex flex-col">
      <h3 className="font-semibold text-brand-900">{offer.title}</h3>
      {offer.price && <p className="figure mt-1 text-xl font-semibold text-brand-700">{offer.price}</p>}
      <p className="mb-4 mt-1 text-sm text-ink-500">{offer.text}</p>
      {done ? <p className="mt-auto rounded-md bg-mint-100 px-3 py-2.5 text-sm font-medium text-mint-ink">{offer.done}</p> : <Button className="mt-auto self-start" loading={take.isPending} onClick={() => take.mutate()}>{offer.button}</Button>}
    </div>
  );
}

/** One screen from its description in customerModules, merchantModules or adminModules: figures, charts, offers and tables that react. */
export function ModulePage({ id, config }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState(0);
  const { stats, chart, bars, offers, tabs } = config;
  const unit = chart?.format;
  return (
    <AppShell>
      <PageHeader title={config.title} description={config.description} actions={config.back && <Button variant="secondary" onClick={() => navigate(config.back)}>Back</Button>} />
      {stats && (
        <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(190px,1fr))]">
          {stats.map(([label, value, note]) => (
            <div key={label} className="card !p-5">
              <dt className="text-sm text-ink-500">{label}</dt>
              <dd className="figure mt-1 text-2xl font-semibold text-brand-900">{value}</dd>
              {note && <dd className="mt-1 text-sm text-ink-500">{note}</dd>}
            </div>
          ))}
        </dl>
      )}
      {(chart || bars) && (
        <div className={`mt-6 grid gap-6 ${chart && bars ? 'lg:grid-cols-2' : ''}`}>
          {chart && <div className="card"><h2 className="mb-3 text-lg font-semibold text-brand-900">{chart.title}</h2><ColumnChart label={chart.title} labels={chart.labels} values={chart.values} format={(v) => `${v.toLocaleString('en')}${unit ? ` ${unit}` : ''}`} /></div>}
          {bars && <div className="card"><h2 className="mb-5 text-lg font-semibold text-brand-900">{bars.title}</h2><BarChart data={bars.rows.map(([label, value]) => ({ label, value, displayValue: value.toLocaleString('en') }))} /><p className="mt-4 text-xs text-ink-500">In {bars.unit}</p></div>}
        </div>
      )}
      {offers && <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{offers.map((o) => <Offer key={o.title + o.price} offer={o} page={config.title} />)}</div>}
      {tabs && (
        <div className="card mt-6">
          {tabs.length > 1 ? (
            <div role="tablist" aria-label={config.title} className="mb-5 flex gap-5 overflow-x-auto border-b border-ink-100 text-sm">
              {tabs.map((t, i) => <button key={t.name} type="button" role="tab" aria-selected={i === tab} className={`-mb-px whitespace-nowrap border-b-2 pb-2.5 font-medium ${i === tab ? 'border-brand-700 text-brand-700' : 'border-transparent text-ink-500 hover:text-ink-900'}`} onClick={() => setTab(i)}>{t.name}</button>)}
            </div>
          ) : (
            <h2 className="mb-4 text-lg font-semibold text-brand-900">{tabs[0].name}</h2>
          )}
          <Table key={tabs[tab].name} id={`${id}/${tab}`} tab={tabs[tab]} />
        </div>
      )}
      {config.note && <p className="mt-4 text-sm text-ink-500">{config.note}</p>}
    </AppShell>
  );
}
