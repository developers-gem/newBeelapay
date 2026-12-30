import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Badge } from '../../components/Badge.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { adminFetchCards, adminSetCardStatus, adminTestPurchase } from '../cards/cards.api.js';

// Mirror the server's ACCOUNT_STATUS_MANAGER_ROLES and FINANCE_OPERATOR_ROLES.
const CARD_STATUS_ROLES = ['support', 'admin', 'super_admin'];
const TEST_PURCHASE_ROLES = ['finance_operator', 'admin', 'super_admin'];
const TYPES = [['', 'All cards'], ['anaya', 'Anaya'], ['personal', 'Personal'], ['entrepreneurs', 'Entrepreneurs'], ['family', 'Family']];
const STATUSES = [['', 'Any status'], ['issued', 'Not activated'], ['active', 'Active'], ['frozen', 'Frozen'], ['closed', 'Closed']];
const TEST_PURCHASE = { amountMinor: '100000', merchantName: 'Sandbox test shop' };

/** Every BeelaPay Card, for support staff to freeze a lost one and finance staff to try one out in the sandbox. */
export function AdminCardsPage() {
  const { user } = useAuth();
  const has = (roles) => (user?.roles || []).some((r) => roles.includes(r));
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [filters, setFilters] = useState({ type: '', status: '' });
  const [pending, setPending] = useState(null); // { card, action }
  const { data: cards = [], isLoading, error, refetch } = useQuery({
    queryKey: ['admin-cards', filters],
    queryFn: () => adminFetchCards({ type: filters.type || undefined, status: filters.status || undefined }),
  });
  const run = useMutation({
    mutationFn: ({ card, action }) => (action === 'test' ? adminTestPurchase(card.id, TEST_PURCHASE) : adminSetCardStatus(card.id, { action })),
    onSuccess: (result, { action }) => {
      queryClient.invalidateQueries({ queryKey: ['admin-cards'] });
      if (action !== 'test') showToast({ tone: 'success', message: 'Card updated.' });
      else if (result.decision === 'approved') showToast({ tone: 'success', message: 'Test purchase approved.' });
      else showToast({ tone: 'info', message: `Test purchase declined: ${result.reason}` });
    },
    onSettled: () => setPending(null),
  });

  const select = (key, options, label) => (
    <select aria-label={label} className="input-field w-auto" value={filters[key]} onChange={(e) => setFilters((f) => ({ ...f, [key]: e.target.value }))}>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  );
  const actionsFor = (card) => [
    ...(has(CARD_STATUS_ROLES) && card.status === 'active' ? [['freeze', 'Freeze']] : []),
    // Staff can also take over a freeze the holder placed, so it can't be lifted by whoever has their phone.
    ...(has(CARD_STATUS_ROLES) && card.status === 'frozen' && card.frozenBy !== 'admin' ? [['freeze', 'Keep frozen']] : []),
    ...(has(CARD_STATUS_ROLES) && card.status === 'frozen' ? [['unfreeze', 'Unfreeze']] : []),
    ...(has(CARD_STATUS_ROLES) && card.status !== 'closed' ? [['close', 'Close']] : []),
    ...(has(TEST_PURCHASE_ROLES) && card.status === 'active' ? [['test', 'Test purchase']] : []),
  ];

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Cards</h1>
      <p className="mt-1 text-sm text-ink-500">Sandbox cards. No card issuer is connected yet, so none of these work in a real shop.</p>
      <div className="card mt-6">
        <DataTable
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          rows={cards}
          emptyTitle="No cards"
          emptyDescription="Cards customers order will appear here."
          searchPlaceholder="Search by name or last four digits"
          searchableText={(c) => `${c.nameOnCard} ${c.businessName || ''} ${c.last4} ${c.holderUserId}`}
          filters={<>{select('type', TYPES, 'Card type')}{select('status', STATUSES, 'Status')}</>}
          columns={[
            { key: 'card', header: 'Card', render: (c) => <><span className="font-medium text-ink-900">{c.productName}</span><span className="block text-ink-500">•••• {c.last4}</span></> },
            { key: 'name', header: 'Name on card', render: (c) => <>{c.nameOnCard}{c.businessName && <span className="block text-ink-500">{c.businessName}</span>}</> },
            { key: 'limits', header: 'Monthly limit', render: (c) => formatCurrency(c.monthlyLimitMinor, c.currency) },
            { key: 'status', header: 'Status', render: (c) => <><Badge status={c.status === 'issued' ? 'pending' : c.status}>{c.status === 'issued' ? 'not activated' : c.status}</Badge>{c.frozenBy && <span className="block text-xs text-ink-500">by {c.frozenBy.replace('_', ' ')}</span>}</> },
            { key: 'createdAt', header: 'Ordered', render: (c) => formatDateTime(c.createdAt) },
            {
              key: 'action',
              header: 'Action',
              render: (card) => (
                <div className="flex flex-wrap gap-3">
                  {actionsFor(card).map(([action, label]) => (
                    <button key={label} type="button" className={`font-medium ${action === 'close' ? 'text-danger' : 'text-brand-700'}`} onClick={() => setPending({ card, action, label })}>{label}</button>
                  ))}
                </div>
              ),
            },
          ]}
        />
      </div>
      <ConfirmDialog
        open={Boolean(pending)}
        title={pending ? `${pending.label}: card ending ${pending.card.last4}?` : ''}
        description={DESCRIPTIONS[pending?.action]}
        confirmLabel={pending?.label}
        tone={pending?.action === 'close' ? 'danger' : 'default'}
        loading={run.isPending}
        onConfirm={() => run.mutate(pending)}
        onCancel={() => setPending(null)}
      />
    </AppShell>
  );
}

const DESCRIPTIONS = {
  freeze: 'It stops working at once. The customer is told, and only staff can unfreeze it.',
  unfreeze: 'It can be used again straight away. The customer is told.',
  close: 'This can’t be undone. The customer is told, and can order a new card.',
  test: `This takes ${formatCurrency(TEST_PURCHASE.amountMinor)} in the card’s currency from the money it spends from. It only works in the sandbox.`,
};

export default AdminCardsPage;
