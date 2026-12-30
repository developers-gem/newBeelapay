import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, displayToMinor, minorToDisplay, formatDate } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/States.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useIdempotencyKey } from '../../hooks/useIdempotencyKey.js';
import { fetchWallets } from '../wallet/wallet.api.js';
import { addSavingsMoney, createSavings, fetchSavings, setAutomaticSaving, stopAutomaticSaving, takeOutSavingsMoney } from './savings.api.js';

const EMPTY = { childName: '', goalName: '', currency: 'SSP', target: '', targetDate: '' };

function Field({ label, ...props }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-ink-700">{label}</span>
      <input className="input-field" {...props} />
    </label>
  );
}

/** Anaya: savings an adult keeps for a child. The Anaya Card goes with them. */
export function SavingsPage() {
  const savings = useQuery({ queryKey: ['savings'], queryFn: fetchSavings });
  return (
    <AppShell>
      <PageHeader title="Anaya" description="Put money aside for a child’s future. It earns interest, stays apart from your spending, and can only go back to your own wallet." />
      {savings.isLoading && <LoadingState label="Loading Anaya…" />}
      {savings.error && <div className="mt-6"><ErrorState error={savings.error} onRetry={savings.refetch} /></div>}
      {savings.data?.length === 0 && <div className="card mt-6"><EmptyState title="No Anaya yet" description="Start with a first goal below. School fees, for example." /></div>}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">{savings.data?.map((goal) => <Goal key={goal.id} goal={goal} />)}</div>
      <NewGoal />
    </AppShell>
  );
}

function Goal({ goal }) {
  const [moving, setMoving] = useState(null); // in | out | automatic
  const saved = BigInt(goal.savedMinor);
  const target = goal.targetMinor && BigInt(goal.targetMinor);
  const percent = target ? Math.min(100, Number((saved * 100n) / target)) : null;
  return (
    <article className="card min-w-0">
      <p className="text-sm text-ink-500">{goal.childName}</p>
      <h2 className="text-lg font-semibold text-brand-900">{goal.goalName}</h2>
      <p className="figure mt-3 text-2xl font-semibold text-brand-900">{formatCurrency(goal.savedMinor, goal.currency)}</p>
      {target && (
        <>
          <div className="mt-3 h-2.5 overflow-hidden rounded-pill bg-surface-100" role="progressbar" aria-label={`${goal.goalName} progress`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-pill bg-brand-700" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-sm text-ink-500">{percent}% of {formatCurrency(goal.targetMinor, goal.currency)}{goal.targetDate && `, by ${formatDate(goal.targetDate)}`}</p>
        </>
      )}
      <p className="mt-3 text-sm text-ink-700">
        {goal.interestBps > 0 && `Earns ${goal.interestBps / 100}% a year. `}
        {goal.interestMinor !== '0' && `${formatCurrency(goal.interestMinor, goal.currency)} interest so far.`}
      </p>
      <Automatic goal={goal} />
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setMoving('in')}>Add money</Button>
        <Button size="sm" variant="secondary" disabled={saved === 0n} onClick={() => setMoving('out')}>Take out</Button>
        <Button size="sm" variant="secondary" onClick={() => setMoving('automatic')}>{goal.automatic ? 'Change automatic saving' : 'Save automatically'}</Button>
        <Link className="px-2 text-sm font-medium text-brand-700" to="/cards">{goal.cardId ? 'Anaya Card' : 'Get an Anaya Card'}</Link>
      </div>
      {moving === 'automatic' && <AutomaticForm goal={goal} onDone={() => setMoving(null)} />}
      {['in', 'out'].includes(moving) && <MoveMoney key={moving} goal={goal} way={moving} onDone={() => setMoving(null)} />}
    </article>
  );
}

function Automatic({ goal }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const stop = useMutation({
    mutationFn: () => stopAutomaticSaving(goal.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings'] });
      showToast({ tone: 'success', message: 'Automatic saving stopped. The money already saved stays where it is.' });
    },
  });
  const plan = goal.automatic;
  if (!plan) return null;
  return (
    <div className="mt-4 rounded-md bg-surface-50 p-4 text-sm">
      <p className="text-ink-700">
        <strong className="font-semibold text-brand-900">{formatCurrency(plan.amountMinor, goal.currency)}</strong> every month. Next on {formatDate(plan.nextRunOn)}.
      </p>
      {plan.lastProblem && <p className="mt-1 text-danger">Missed on {formatDate(plan.lastRunOn)}: {plan.lastProblem}</p>}
      <button type="button" className="mt-2 text-ink-500 underline" disabled={stop.isPending} onClick={() => stop.mutate()}>Stop automatic saving</button>
    </div>
  );
}

function AutomaticForm({ goal, onDone }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [amount, setAmount] = useState(goal.automatic ? minorToDisplay(goal.automatic.amountMinor) : '');
  const [day, setDay] = useState(goal.automatic?.dayOfMonth || 1);
  const [source, setSource] = useState(goal.automatic?.sourceWalletId || '');
  const [pin, setPin] = useState('');
  const { data: wallets = [] } = useQuery({ queryKey: ['wallets'], queryFn: fetchWallets });
  // Your own wallets only, not the family's.
  const usable = wallets.filter((w) => w.currency === goal.currency && w.status === 'active' && w.ownerType !== 'family');
  const sourceWalletId = usable.some((w) => w.id === source) ? source : usable[0]?.id;
  const save = useMutation({
    mutationFn: () => setAutomaticSaving(goal.id, { sourceWalletId, amountMinor: displayToMinor(amount), dayOfMonth: Number(day), pin }),
    onSettled: () => setPin(''),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings'] });
      showToast({ tone: 'success', message: 'Automatic saving is on.' });
      onDone();
    },
  });
  if (usable.length === 0) return <p className="mt-4 text-sm text-ink-700">You need an active {goal.currency} wallet first. <Link className="font-medium text-brand-700" to="/wallet">Open wallets</Link></p>;
  return (
    <form className="mt-5 grid gap-4 rounded-md bg-surface-50 p-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <Field label={`Amount each month (${goal.currency})`} type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      <Field label="Day of the month" type="number" min="1" max="31" step="1" required value={day} onChange={(e) => setDay(e.target.value)} />
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-ink-700">From</span>
        <select className="input-field" value={sourceWalletId} onChange={(e) => setSource(e.target.value)}>
          {usable.map((w) => <option key={w.id} value={w.id}>{w.label || `${w.currency} wallet`}</option>)}
        </select>
      </label>
      <Field label="Transaction PIN" type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{4,6}" maxLength={6} required value={pin} onChange={(e) => setPin(e.target.value)} />
      <p className="text-sm text-ink-500 sm:col-span-2">If there isn’t enough money in your wallet that day, we skip the month and tell you. In a shorter month we use its last day.</p>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" loading={save.isPending}>Save every month</Button>
        <button type="button" className="text-sm text-ink-500 underline" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

function MoveMoney({ goal, way, onDone }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { getKey, reset } = useIdempotencyKey();
  const [amount, setAmount] = useState('');
  const [source, setSource] = useState('');
  const [pin, setPin] = useState('');
  const { data: wallets = [] } = useQuery({ queryKey: ['wallets'], queryFn: fetchWallets });
  const usable = wallets.filter((w) => w.currency === goal.currency && w.status === 'active');
  const sourceWalletId = source || usable[0]?.id || '';
  const move = useMutation({
    mutationFn: () => {
      const body = { amountMinor: displayToMinor(amount), pin };
      return way === 'in' ? addSavingsMoney(goal.id, { ...body, sourceWalletId }, getKey()) : takeOutSavingsMoney(goal.id, body, getKey());
    },
    onSettled: () => setPin(''),
    onSuccess: () => {
      for (const key of ['savings', 'wallets', 'wallet-balance']) queryClient.invalidateQueries({ queryKey: [key] });
      showToast({ tone: 'success', message: way === 'in' ? `Added to ${goal.childName}’s Anaya.` : 'Moved to your wallet.' });
      onDone();
    },
  });
  // A different amount or wallet is a different request, so it gets a new key.
  const change = (set) => (e) => { set(e.target.value); reset(); };

  if (usable.length === 0) return <p className="mt-4 text-sm text-ink-700">You need an active {goal.currency} wallet first. <Link className="font-medium text-brand-700" to="/wallet">Open wallets</Link></p>;
  return (
    <form className="mt-5 grid gap-4 rounded-md bg-surface-50 p-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); move.mutate(); }}>
      {way === 'in' ? (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink-700">From</span>
          <select className="input-field" value={sourceWalletId} onChange={change(setSource)}>
            {usable.map((w) => <option key={w.id} value={w.id}>{w.label || `${w.currency} wallet`}</option>)}
          </select>
        </label>
      ) : <p className="self-center text-sm text-ink-700">This goes to your own {goal.currency} wallet.</p>}
      <Field label={`Amount (${goal.currency})`} type="number" min="0.01" step="0.01" required value={amount} onChange={change(setAmount)} />
      <Field label="Transaction PIN" type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{4,6}" maxLength={6} required value={pin} onChange={(e) => setPin(e.target.value)} />
      <div className="flex items-end gap-3">
        <Button type="submit" loading={move.isPending}>{way === 'in' ? 'Add money' : 'Take out'}</Button>
        <button type="button" className="pb-2.5 text-sm text-ink-500 underline" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

function NewGoal() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const create = useMutation({
    mutationFn: () =>
      createSavings({
        childName: form.childName,
        goalName: form.goalName,
        currency: form.currency,
        ...(form.target && { targetMinor: displayToMinor(form.target) }),
        ...(form.targetDate && { targetDate: form.targetDate }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings'] });
      queryClient.invalidateQueries({ queryKey: ['card-products'] });
      showToast({ tone: 'success', message: 'Anaya opened. Add money whenever you like.' });
      setForm(EMPTY);
    },
  });
  return (
    <section className="card mt-8">
      <h2 className="text-lg font-semibold text-brand-900">Start saving</h2>
      <form className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        <Field label="Child’s first name" maxLength={40} required value={form.childName} onChange={set('childName')} />
        <Field label="What is it for?" placeholder="School fees" maxLength={40} required value={form.goalName} onChange={set('goalName')} />
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink-700">Currency</span>
          <select className="input-field" value={form.currency} onChange={set('currency')}><option>SSP</option><option>USD</option></select>
        </label>
        <Field label="Target amount (optional)" type="number" min="0.01" step="0.01" value={form.target} onChange={set('target')} />
        <Field label="Target date (optional)" type="date" value={form.targetDate} onChange={set('targetDate')} />
        <div className="flex items-end"><Button type="submit" loading={create.isPending}>Open Anaya</Button></div>
      </form>
      <p className="mt-4 text-sm text-ink-500">We only need a first name. The money belongs to your account. Interest is worked out every day and added at the start of the next month. The rate can change, from the start of a month.</p>
    </section>
  );
}

export default SavingsPage;
