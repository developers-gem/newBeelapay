import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Badge } from '../../components/Badge.jsx';
import { Button } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { useToast } from '../../components/Toast.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { ActivityTable } from './ActivityTable.jsx';
import { RolePicker } from './RolePicker.jsx';
import { STAFF_ROLES, hasRole, isStaff, isSuperAdmin, roleLabel } from './staffRoles.js';
import {
  adminSetStaffRoles,
  adminSearchUsers,
  adminFetchCustomer,
  adminFetchCustomerDocuments,
  adminFetchCustomerAuditHistory,
  adminChangeAccountStatus,
  adminRequestWalletFreeze,
  adminRequestWalletUnfreeze,
  fetchDocumentAccessToken,
  documentRawUrl,
} from './adminOps.api.js';

const VIEWER_ROLES = ['finance_operator', 'finance_approver', 'compliance', 'admin', 'super_admin', 'support'];
const DOCUMENT_REVIEWER_ROLES = ['compliance', 'admin', 'super_admin'];
const ACCOUNT_STATUS_MANAGER_ROLES = ['support', 'admin', 'super_admin'];
const FINANCE_OPERATOR_ROLES = ['finance_operator', 'admin', 'super_admin'];
const ACCOUNT_STATUSES = ['active', 'restricted', 'suspended', 'closed'];

const PAGE_SIZE = 25;
const STAFF_IDS = STAFF_ROLES.map((r) => r.id);

/** Super admin only: gives this person staff access, changes it, or takes it away. */
function StaffAccess({ profile, onSaved }) {
  const { showToast } = useToast();
  const current = STAFF_IDS.filter((r) => profile.roles.includes(r));
  const [roles, setRoles] = useState(current);
  const [confirming, setConfirming] = useState(false);
  const save = useMutation({
    mutationFn: () => adminSetStaffRoles(profile.id, roles),
    onSuccess: () => {
      showToast({ tone: 'success', message: 'Staff access saved.' });
      onSaved();
    },
    onSettled: () => setConfirming(false),
  });
  return (
    <details className="mt-4 border-t border-ink-100 pt-4">
      <summary className="cursor-pointer font-semibold text-ink-900">Staff access: {current.map(roleLabel).join(', ') || 'none'}</summary>
      <RolePicker value={roles} onChange={setRoles} />
      <Button className="mt-4" disabled={roles.join() === current.join()} onClick={() => setConfirming(true)}>Save staff access</Button>
      <ConfirmDialog
        open={confirming}
        title={`Change ${profile.legalName}’s staff access?`}
        description={`New roles: ${roles.map(roleLabel).join(', ') || 'none'}. This takes effect immediately.`}
        confirmLabel="Change access"
        loading={save.isPending}
        onConfirm={() => save.mutate()}
        onCancel={() => setConfirming(false)}
      />
    </details>
  );
}

/**
 * Everyone with an account: customers, shops and staff. Search and filter the list, then open a person
 * to see their profile (masked for the viewer's role by the server), wallets, documents and activity,
 * and to change their account status.
 */
export function AdminCustomersPage() {
  const { user } = useAuth();
  const canView = hasRole(user, VIEWER_ROLES);
  const canReviewDocuments = hasRole(user, DOCUMENT_REVIEWER_ROLES);
  const canOperateWallets = hasRole(user, FINANCE_OPERATOR_ROLES);

  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ q: '', type: '', status: '' });
  const [page, setPage] = useState(1);
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('user');
  const filter = (change) => {
    setFilters((f) => ({ ...f, ...change }));
    setPage(1);
  };
  const select = (id) => {
    setParams({ user: id });
    setStatusReason('');
  };
  const [statusReason, setStatusReason] = useState('');
  const [walletFreezeReason, setWalletFreezeReason] = useState({});
  const [docLinks, setDocLinks] = useState({});
  const [pendingStatus, setPendingStatus] = useState(null);
  const [pendingWalletAction, setPendingWalletAction] = useState(null); // { walletId, action: 'freeze'|'unfreeze' }

  const { data: list, error: listError, refetch: refetchSearch } = useQuery({
    queryKey: ['admin-customers', filters, page],
    queryFn: () =>
      adminSearchUsers({ q: filters.q || undefined, type: filters.type || undefined, status: filters.status || undefined, page, limit: PAGE_SIZE }),
    enabled: canView,
    placeholderData: keepPreviousData,
  });

  const { data: profile, refetch: refetchProfile } = useQuery({
    queryKey: ['admin-customer', selectedId],
    queryFn: () => adminFetchCustomer(selectedId),
    enabled: canView && Boolean(selectedId),
  });

  const { data: documents } = useQuery({
    queryKey: ['admin-customer-documents', selectedId],
    queryFn: () => adminFetchCustomerDocuments(selectedId),
    enabled: canReviewDocuments && Boolean(selectedId),
  });

  // A staff member's account belongs to the super admin, and nobody changes their own.
  const canManageAccountStatus =
    hasRole(user, ACCOUNT_STATUS_MANAGER_ROLES) && profile && profile.id !== user.id && (!isStaff(profile) || isSuperAdmin(user));

  const { data: auditHistory, refetch: refetchActivity } = useQuery({
    queryKey: ['admin-customer-audit-history', selectedId],
    queryFn: () => adminFetchCustomerAuditHistory(selectedId, { limit: 20 }),
    enabled: canView && Boolean(selectedId),
  });

  const refreshPerson = () => {
    refetchProfile();
    refetchSearch();
    refetchActivity();
  };

  const changeStatus = useMutation({
    mutationFn: (status) => adminChangeAccountStatus(selectedId, status, statusReason.trim()),
    onSuccess: () => {
      refreshPerson();
      setStatusReason('');
      setPendingStatus(null);
      showToast({ tone: 'success', message: 'Account status updated.' });
    },
    onError: () => setPendingStatus(null), // GlobalErrorToaster says why
  });

  const requestFreeze = useMutation({
    mutationFn: (walletId) => adminRequestWalletFreeze(walletId, walletFreezeReason[walletId] || 'Admin-initiated hold'),
    onSuccess: () => {
      setPendingWalletAction(null);
      showToast({ tone: 'success', message: 'Freeze asked for. another person must approve it.' });
    },
  });
  const requestUnfreeze = useMutation({
    mutationFn: (walletId) => adminRequestWalletUnfreeze(walletId, walletFreezeReason[walletId] || 'Hold lifted'),
    onSuccess: () => {
      setPendingWalletAction(null);
      showToast({ tone: 'success', message: 'Unfreeze asked for. another person must approve it.' });
    },
  });

  const viewDocument = useMutation({
    mutationFn: async (documentId) => {
      const { storageKey, token } = await fetchDocumentAccessToken(documentId);
      return { documentId, url: documentRawUrl({ storageKey, token }) };
    },
    onSuccess: ({ documentId, url }) => setDocLinks((d) => ({ ...d, [documentId]: url })),
  });

  if (!canView) {
    return (
      <AppShell>
        <PageHeader title="All users" />
        <p className="mt-2 text-sm text-danger">Your role does not have access to user accounts.</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader title="All users" description="Everyone with an account: customers, shops and staff." />

      <form
        className="card mt-6 flex flex-wrap gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          filter({ q: search.trim() });
        }}
      >
        <input className="input-field min-w-48 flex-1" type="search" aria-label="Search by name, phone or email" placeholder="Search by name, phone or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input-field !w-auto" aria-label="Kind of user" value={filters.type} onChange={(e) => filter({ type: e.target.value })}>
          <option value="">Everyone</option>
          <option value="customer">Customers and shops</option>
          <option value="staff">Staff</option>
        </select>
        <select className="input-field !w-auto" aria-label="Account status" value={filters.status} onChange={(e) => filter({ status: e.target.value })}>
          <option value="">Any status</option>
          {['pending', ...ACCOUNT_STATUSES].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
        </select>
        <Button type="submit">Search</Button>
      </form>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="card self-start lg:col-span-2">
          <h2 className="text-lg font-semibold text-brand-900">{list ? `${list.total} ${list.total === 1 ? 'user' : 'users'}` : 'Users'}</h2>
          {listError && <p role="alert" className="mt-3 text-sm text-danger">{listError.friendlyMessage || 'Could not load the list.'}</p>}
          <ul className="mt-3 divide-y divide-ink-100">
            {(list?.customers || []).map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  aria-current={selectedId === c.id || undefined}
                  className={`flex w-full items-start justify-between gap-3 rounded-md px-2 py-2.5 text-left text-sm hover:bg-surface-50 ${selectedId === c.id ? 'bg-surface-100' : ''}`}
                  onClick={() => select(c.id)}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-brand-900">{c.legalName || c.phone}</span>
                    <span className="block text-xs text-ink-500">{c.phone}</span>
                    <span className="block text-xs text-ink-500">{c.roles.map(roleLabel).join(', ')}</span>
                  </span>
                  <Badge status={c.status} />
                </button>
              </li>
            ))}
            {list?.customers.length === 0 && <li className="py-4 text-center text-sm text-ink-500">No matches.</li>}
          </ul>
          {list && list.total > PAGE_SIZE && (
            <div className="mt-4 flex items-center justify-between text-sm text-ink-500">
              <Button type="button" variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span>Page {page} of {Math.ceil(list.total / PAGE_SIZE)}</span>
              <Button type="button" variant="secondary" size="sm" disabled={page * PAGE_SIZE >= list.total} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          )}
        </div>

        <div className="card self-start lg:col-span-3">
          <h2 className="text-lg font-semibold text-brand-900">Profile</h2>
          {!selectedId && <p className="mt-3 text-sm text-ink-500">Choose someone from the list.</p>}
          {profile && (
            <>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <dt className="text-ink-500">Legal name</dt>
                <dd className="font-medium text-brand-900">{profile.legalName}</dd>
                <dt className="text-ink-500">Phone</dt>
                <dd className="figure font-medium text-brand-900">{profile.phone}</dd>
                <dt className="text-ink-500">Email</dt>
                <dd className="font-medium text-brand-900">{profile.email || '—'}</dd>
                <dt className="text-ink-500">Account status</dt>
                <dd className="font-medium text-brand-900">{plain(profile.status)}</dd>
                <dt className="text-ink-500">KYC status</dt>
                <dd className="font-medium text-brand-900">{plain(profile.kycStatus)}</dd>
                <dt className="text-ink-500">Roles</dt>
                <dd className="font-medium text-brand-900">{(profile.roles || []).map(roleLabel).join(', ')}</dd>
                <dt className="text-ink-500">Joined</dt>
                <dd className="font-medium text-brand-900">{formatDateTime(profile.createdAt)}</dd>
                <dt className="text-ink-500">Last active</dt>
                <dd className="font-medium text-brand-900">{profile.lastActiveAt ? formatDateTime(profile.lastActiveAt) : 'Never signed in'}</dd>
              </dl>
              {`${profile.phone}${profile.email || ''}${profile.legalName}`.includes('*') && (
                <p className="mt-2 text-xs text-ink-500">Stars hide details your role does not need.</p>
              )}

              {canManageAccountStatus && (
                <div className="mt-4 border-t border-ink-100 pt-4">
                  <h3 className="font-semibold text-ink-900">Account status</h3>
                  <div className="mt-2 flex flex-wrap items-end gap-3">
                    <input
                      className="input-field"
                      aria-label="Reason for the change"
                      placeholder="Reason (required)"
                      maxLength={500}
                      value={statusReason}
                      onChange={(e) => setStatusReason(e.target.value)}
                    />
                    {ACCOUNT_STATUSES.filter((s) => s !== profile.status).map((s) => (
                      <Button key={s} variant="secondary" disabled={statusReason.trim().length < 3} onClick={() => setPendingStatus(s)}>
                        Set {s}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {isSuperAdmin(user) && profile.id !== user.id && (
                <StaffAccess key={`${profile.id} ${profile.roles.join()}`} profile={profile} onSaved={refreshPerson} />
              )}

              <div className="mt-4 border-t border-ink-100 pt-4">
                <h3 className="font-semibold text-ink-900">Wallets</h3>
                <table className="mt-2 w-full text-sm">
                  <thead className="text-left text-ink-500">
                    <tr>
                      <th className="pb-2">Currency</th>
                      <th className="pb-2">Status</th>
                      {canOperateWallets && <th className="pb-2">Action (requires a separate approver)</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {(profile.wallets || []).map((w) => (
                      <tr key={w.id} className="border-t border-ink-100">
                        <td className="py-2 font-medium">{w.currency}</td>
                        <td className="py-2">{plain(w.status)}</td>
                        {canOperateWallets && (
                          <td className="py-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                className="input-field w-40"
                                placeholder="Reason"
                                value={walletFreezeReason[w.id] || ''}
                                onChange={(e) => setWalletFreezeReason((d) => ({ ...d, [w.id]: e.target.value }))}
                              />
                              {w.status !== 'frozen' && (
                                <button className="text-danger" onClick={() => setPendingWalletAction({ walletId: w.id, action: 'freeze' })}>
                                  Request freeze
                                </button>
                              )}
                              {w.status === 'frozen' && (
                                <button className="text-brand-700" onClick={() => setPendingWalletAction({ walletId: w.id, action: 'unfreeze' })}>
                                  Request unfreeze
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                    {(profile.wallets || []).length === 0 && (
                      <tr>
                        <td colSpan={3} className="py-3 text-center text-ink-500">
                          No wallets.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                {(requestFreeze.isSuccess || requestUnfreeze.isSuccess) && (
                  <p className="mt-2 text-sm text-mint-ink">
                    Asked. A finance approver now decides it under Approvals.
                  </p>
                )}
              </div>

              <div className="mt-4 border-t border-ink-100 pt-4">
                <h3 className="font-semibold text-ink-900">Identity documents</h3>
                {!canReviewDocuments && (
                  <p className="mt-2 text-sm text-ink-500">
                    Only compliance and administrators can open this person&apos;s documents.
                  </p>
                )}
                {canReviewDocuments && (
                  <table className="mt-2 w-full text-sm">
                    <thead className="text-left text-ink-500">
                      <tr>
                        <th className="pb-2">Type</th>
                        <th className="pb-2">Filename</th>
                        <th className="pb-2">Uploaded</th>
                        <th className="pb-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(documents || []).map((d) => (
                        <tr key={d.id} className="border-t border-ink-100">
                          <td className="py-2 font-medium">{d.docType}</td>
                          <td className="py-2">{d.originalFilename}</td>
                          <td className="py-2 text-ink-500">{formatDateTime(d.uploadedAt)}</td>
                          <td className="py-2">
                            {docLinks[d.id] ? (
                              <a className="text-mint-ink underline" href={docLinks[d.id]} target="_blank" rel="noreferrer">
                                Open (link expires shortly)
                              </a>
                            ) : (
                              <button className="text-brand-700" onClick={() => viewDocument.mutate(d.id)}>
                                Get access link
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {documents && documents.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-3 text-center text-ink-500">
                            No documents uploaded.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="mt-4 border-t border-ink-100 pt-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold text-ink-900">Latest activity</h3>
                  {canReviewDocuments && (
                    <Link className="text-sm font-medium text-brand-700" to={`/admin/audit-logs?user=${profile.id}`}>See all</Link>
                  )}
                </div>
                {auditHistory && <ActivityTable events={auditHistory} />}
              </div>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        title={pendingStatus ? `Set account status to "${pendingStatus}"?` : ''}
        description="This takes effect immediately and is shown under Activity."
        confirmLabel={`Set ${pendingStatus}`}
        tone={pendingStatus === 'suspended' || pendingStatus === 'closed' ? 'danger' : 'default'}
        loading={changeStatus.isPending}
        onConfirm={() => changeStatus.mutate(pendingStatus)}
        onCancel={() => setPendingStatus(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingWalletAction)}
        title={pendingWalletAction ? `Request a wallet ${pendingWalletAction.action}?` : ''}
        description="A finance approver must agree before anything changes. They find your request under Approvals."
        confirmLabel={pendingWalletAction?.action === 'freeze' ? 'Request freeze' : 'Request unfreeze'}
        tone={pendingWalletAction?.action === 'freeze' ? 'danger' : 'default'}
        loading={requestFreeze.isPending || requestUnfreeze.isPending}
        onConfirm={() =>
          pendingWalletAction?.action === 'freeze'
            ? requestFreeze.mutate(pendingWalletAction.walletId)
            : requestUnfreeze.mutate(pendingWalletAction.walletId)
        }
        onCancel={() => setPendingWalletAction(null)}
      />
    </AppShell>
  );
}

export default AdminCustomersPage;
