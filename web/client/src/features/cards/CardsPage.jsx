import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BankCard } from '@beelapay/shared/bank-card';
import { formatCurrency, minorToDisplay, displayToMinor, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Badge } from '../../components/Badge.jsx';
import { Button } from '../../components/Button.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { ErrorState, LoadingState } from '../../components/States.jsx';
import { useToast } from '../../components/Toast.jsx';
import { activateCard, closeCard, fetchCardPayments, fetchCardProducts, fetchCards, freezeCard, orderCard, setCardLimits, unfreezeCard } from './cards.api.js';

/** The four cards: the customer's own, their family's, and the ones they can order. */
export function CardsPage() {
  const cards = useQuery({ queryKey: ['cards'], queryFn: fetchCards });
  const products = useQuery({ queryKey: ['card-products'], queryFn: fetchCardProducts });
  const open = (cards.data || []).filter((c) => c.status !== 'closed');
  const closed = (cards.data || []).filter((c) => c.status === 'closed');

  return (
    <AppShell>
      <PageHeader title="Cards" description="Four cards, each spending from its own place: a child’s savings, your wallet, your business or your family wallet." />
      {products.data?.sandbox && (
        <p className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink-700">
          Test cards only. They work inside BeelaPay’s sandbox and can’t be used in shops until a card issuer is connected.
        </p>
      )}

      {cards.isLoading && <LoadingState label="Loading your cards…" />}
      {cards.error && <div className="mt-6"><ErrorState error={cards.error} onRetry={cards.refetch} /></div>}
      {open.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-brand-900">Your cards</h2>
          <div className="mt-4 grid grid-cols-1 items-start gap-6 xl:grid-cols-2">{open.map((card) => <CardPanel key={card.id} card={card} />)}</div>
        </section>
      )}

      {products.error && <div className="mt-6"><ErrorState error={products.error} onRetry={products.refetch} /></div>}
      {products.data && <OrderSection {...products.data} />}

      {closed.length > 0 && (
        <details className="mt-10 text-sm text-ink-500">
          <summary className="cursor-pointer font-medium">Closed cards ({closed.length})</summary>
          <ul className="mt-2 space-y-1">{closed.map((c) => <li key={c.id}>{c.productName} ending {c.last4}, closed {formatDateTime(c.closedAt)}</li>)}</ul>
        </details>
      )}
    </AppShell>
  );
}

/** Runs a card action, refreshes the lists and says what happened. Errors are shown by the app's global toast. */
function useCardAction(mutationFn, message, onDone) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn,
    // The price may have changed since the page was opened.
    onError: () => queryClient.invalidateQueries({ queryKey: ['card-products'] }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cards'] });
      queryClient.invalidateQueries({ queryKey: ['card-products'] });
      queryClient.invalidateQueries({ queryKey: ['savings'] });
      queryClient.invalidateQueries({ queryKey: ['wallet-balance'] });
      showToast({ tone: 'success', message });
      onDone?.();
    },
  });
}

function CardPanel({ card }) {
  const [panel, setPanel] = useState(null); // activate | limits | payments | close
  const done = () => setPanel(null);
  const activate = useCardAction((pin) => activateCard(card.id, pin), 'Your card is on.', done);
  const freeze = useCardAction(() => freezeCard(card.id), 'The card is frozen.');
  const unfreeze = useCardAction(() => unfreezeCard(card.id), 'The card can be used again.');
  const close = useCardAction((reason) => closeCard(card.id, reason), 'The card is closed.', done);
  const frozenByOther = card.status === 'frozen' && card.isHolder && ['admin', 'family_master'].includes(card.frozenBy);
  const toggle = (name) => setPanel((p) => (p === name ? null : name));

  return (
    <article className="card min-w-0">
      <div className="flex flex-wrap items-start gap-5">
        <BankCard kind={card.type} holder={card.nameOnCard} businessName={card.businessName} last4={card.last4} className={`h-auto w-full max-w-[220px] rounded-lg ${card.status === 'active' ? '' : 'opacity-60'}`} />
        <div className="min-w-44 flex-1 text-sm">
          <h3 className="font-semibold text-brand-900">{card.productName}</h3>
          <p className="mt-1"><Badge status={card.status === 'issued' ? 'pending' : card.status}>{card.status === 'issued' ? 'Not activated' : card.status}</Badge></p>
          {!card.isHolder && <p className="mt-2 text-ink-500">Held by {card.nameOnCard}</p>}
          {card.monthlyLimitMinor === '0' ? (
            <p className="mt-2 text-ink-700">Spending is off. {card.isHolder && 'Set limits to turn it on.'}</p>
          ) : (
            <p className="mt-2 text-ink-500">Up to {formatCurrency(card.dailyLimitMinor, card.currency)} a day and {formatCurrency(card.monthlyLimitMinor, card.currency)} a month</p>
          )}
          {frozenByOther && <p className="mt-2 text-ink-700">{card.frozenBy === 'admin' ? 'Frozen by BeelaPay. Please contact support.' : 'Frozen by your family’s master account holder.'}</p>}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {card.status === 'issued' && card.isHolder && <Button size="sm" onClick={() => toggle('activate')}>Activate</Button>}
        {card.status === 'active' && <Button size="sm" variant="secondary" loading={freeze.isPending} onClick={() => freeze.mutate()}>Freeze</Button>}
        {card.status === 'frozen' && !frozenByOther && <Button size="sm" loading={unfreeze.isPending} onClick={() => unfreeze.mutate()}>Unfreeze</Button>}
        {card.isHolder && <Button size="sm" variant="secondary" onClick={() => toggle('limits')}>Limits</Button>}
        <Button size="sm" variant="secondary" onClick={() => toggle('payments')}>Payments</Button>
        <Button size="sm" variant="secondary" onClick={() => toggle('close')}>Lost or close</Button>
      </div>

      {panel === 'activate' && <PinForm label="Enter your transaction PIN to turn this card on" action="Activate card" mutation={activate} onSubmit={(pin) => activate.mutate(pin)} />}
      {panel === 'limits' && <LimitsForm card={card} onDone={done} />}
      {panel === 'payments' && <CardPayments card={card} />}
      {panel === 'close' && (
        <div className="mt-4 rounded-md bg-surface-50 p-4 text-sm">
          <p className="text-ink-700">A closed card can’t be opened again. If you might find it, freeze it instead.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[['lost', 'It is lost'], ['stolen', 'It was stolen'], ['not_needed', 'I don’t need it']].map(([reason, label]) => (
              <Button key={reason} size="sm" variant="danger" disabled={close.isPending} onClick={() => close.mutate(reason)}>{label}</Button>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

function PinField({ value, onChange }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-ink-700">Transaction PIN</span>
      <input className="input-field w-32" type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{4,6}" maxLength={6} required value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function PinForm({ label, action, mutation, onSubmit }) {
  const [pin, setPin] = useState('');
  return (
    <form className="mt-4 rounded-md bg-surface-50 p-4" onSubmit={(e) => { e.preventDefault(); onSubmit(pin); setPin(''); }}>
      <p className="text-sm text-ink-700">{label}</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <PinField value={pin} onChange={setPin} />
        <Button type="submit" loading={mutation.isPending}>{action}</Button>
      </div>
    </form>
  );
}

function LimitsForm({ card, onDone }) {
  const [daily, setDaily] = useState(minorToDisplay(card.dailyLimitMinor));
  const [monthly, setMonthly] = useState(minorToDisplay(card.monthlyLimitMinor));
  const [pin, setPin] = useState('');
  const save = useCardAction(
    () => setCardLimits(card.id, { dailyLimitMinor: displayToMinor(daily), monthlyLimitMinor: displayToMinor(monthly), pin }),
    'Limits saved. They apply from the next payment.',
    onDone,
  );
  const field = (label, value, set) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-ink-700">{label} ({card.currency})</span>
      <input className="input-field w-40" type="number" min="0" step="0.01" required value={value} onChange={(e) => set(e.target.value)} />
    </label>
  );
  return (
    <form className="mt-4 rounded-md bg-surface-50 p-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSettled: () => setPin('') }); }}>
      <div className="flex flex-wrap items-end gap-3">
        {field('Each day', daily, setDaily)}
        {field('Each month', monthly, setMonthly)}
        <PinField value={pin} onChange={setPin} />
        <Button type="submit" loading={save.isPending}>Save limits</Button>
      </div>
      {card.type !== 'entrepreneurs' && <p className="mt-3 text-sm text-ink-500">The limits on the wallet itself still apply as well.</p>}
    </form>
  );
}

function CardPayments({ card }) {
  const { data: payments, isLoading } = useQuery({ queryKey: ['card-payments', card.id], queryFn: () => fetchCardPayments(card.id) });
  if (isLoading) return <LoadingState label="Loading payments…" />;
  if (!payments?.length) return <p className="mt-4 text-sm text-ink-500">This card has not been used yet.</p>;
  return (
    <ul className="mt-4 divide-y divide-ink-100 text-sm">
      {payments.map((p) => (
        <li key={p.id} className="flex justify-between gap-4 py-2">
          <span className="min-w-0">
            <span className="font-medium text-ink-900">{p.memo}</span>
            <span className="block text-ink-500">{p.status === 'failed' ? `Declined: ${p.failureReason}` : formatDateTime(p.createdAt)}</span>
          </span>
          <span className="figure shrink-0 text-right">
            {formatCurrency(p.amountMinor, p.currency)}
            {p.status !== 'settled' && <span className="block"><Badge status={p.status}>{p.status === 'failed' ? 'declined' : p.status}</Badge></span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

const WHAT_IS_MISSING = {
  anaya: <>Open <Link className="font-medium text-brand-700" to="/anaya">Anaya</Link> first.</>,
  personal: <>You need an active <Link className="font-medium text-brand-700" to="/wallet">wallet</Link> without a card.</>,
  entrepreneurs: <>You need an approved <Link className="font-medium text-brand-700" to="/merchant">business account</Link>.</>,
  family: <>You need a <Link className="font-medium text-brand-700" to="/family">family wallet</Link> you are allowed to spend from.</>,
};

function OrderSection({ products, identityVerified, oneTimeFeeMinor, priceMinor }) {
  const [ordering, setOrdering] = useState(null);
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-brand-900">Order a card</h2>
      {!identityVerified && (
        <p className="mt-2 text-sm text-ink-700">
          <Link className="font-medium text-brand-700" to="/kyc">Verify your identity</Link> first. You can order as soon as it is approved.
        </p>
      )}
      <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {products.map((product) => (
          <article key={product.type} className="min-w-0 text-sm">
            <BankCard kind={product.type} className="h-auto w-full max-w-[320px] rounded-lg shadow-card" />
            <h3 className="mt-4 font-semibold text-brand-900">{product.name}</h3>
            <p className="mt-1 text-ink-500">{product.description}</p>
            {product.sources.length === 0 ? (
              <p className="mt-3 text-ink-700">{WHAT_IS_MISSING[product.type]}</p>
            ) : (
              <Button size="sm" className="mt-3" disabled={!identityVerified} onClick={() => setOrdering(product)}>Order {product.name}</Button>
            )}
          </article>
        ))}
      </div>
      {ordering && <OrderForm key={ordering.type} product={ordering} oneTimeFeeMinor={oneTimeFeeMinor} priceMinor={priceMinor} onDone={() => setOrdering(null)} />}
    </section>
  );
}

function OrderForm({ product, oneTimeFeeMinor, priceMinor, onDone }) {
  const [index, setIndex] = useState(0);
  const { sourceId, currency } = product.sources[index];
  const price = priceMinor[currency];
  const order = useCardAction((pin) => orderCard({ type: product.type, sourceId, currency, priceMinor: price, pin }), `${product.name} ordered. Activate it when you are ready.`, onDone);
  return (
    <div className="card mt-6">
      <div className="flex items-start justify-between gap-4">
        <h3 className="font-semibold text-brand-900">Order {product.name}</h3>
        <button type="button" className="text-sm text-ink-500 underline" onClick={onDone}>Cancel</button>
      </div>
      <label className="mt-4 flex max-w-sm flex-col gap-1 text-sm">
        <span className="font-medium text-ink-700">Spend from</span>
        <select className="input-field" value={index} onChange={(e) => setIndex(Number(e.target.value))}>
          {product.sources.map((s, i) => <option key={`${s.sourceId}${s.currency}`} value={i}>{s.label}</option>)}
        </select>
      </label>
      {price !== '0' && (
        <p className="mt-4 text-sm text-ink-700">
          <strong className="text-lg font-semibold text-brand-900">{formatCurrency(price, currency)}</strong> for the card, paid once from your {product.type === 'entrepreneurs' ? 'business balance' : `own ${currency} wallet`}.
        </p>
      )}
      {oneTimeFeeMinor[currency] !== '0' && (
        <p className="mt-3 text-sm text-ink-700">
          If the card makes your first BeelaPay payment, the one-time fee of {formatCurrency(oneTimeFeeMinor[currency], currency)} is added to that purchase. You won’t pay it again.
        </p>
      )}
      <PinForm label="Enter your transaction PIN to order" action="Order card" mutation={order} onSubmit={(pin) => order.mutate(pin)} />
    </div>
  );
}

export default CardsPage;
