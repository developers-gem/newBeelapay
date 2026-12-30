import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Badge } from '../../components/Badge.jsx';
import { Button } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { RolePicker } from './RolePicker.jsx';
import { isSuperAdmin, roleLabel } from './staffRoles.js';
import { adminChangeAccountStatus, adminCreateStaff, adminFetchStaff, adminResetStaffPassword, adminSetStaffRoles } from './adminOps.api.js';

const EMPTY = { legalName: '', phone: '', email: '', roles: [] };

function AddStaffForm({ onAdded, onCancel }) {
  const [form, setForm] = useState(EMPTY);
  const add = useMutation({ mutationFn: () => adminCreateStaff(form), onSuccess: onAdded, meta: { suppressErrorToast: true } });
  const field = (name, label, props) => (
    <div>
      <label htmlFor={`staff-${name}`} className="mb-1.5 block text-sm font-medium text-ink-700">{label}</label>
      <input id={`staff-${name}`} className="input-field" value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} {...props} />
    </div>
  );
  return (
    <form
      className="card mt-6"
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate();
      }}
    >
      <h2 className="text-lg font-semibold text-brand-900">Add a staff member</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {field('legalName', 'Full name', { required: true, minLength: 2 })}
        {field('phone', 'Phone number', { required: true, type: 'tel', placeholder: '+211…', pattern: '\\+?[0-9]{8,20}', title: 'Digits only, with the country code' })}
        {field('email', 'Email (optional)', { type: 'email' })}
      </div>
      <RolePicker value={form.roles} onChange={(roles) => setForm({ ...form, roles })} />
      {add.isError && <p role="alert" className="mt-3 text-sm text-danger">{add.error.friendlyMessage || 'Could not add this person.'}</p>}
      <div className="mt-5 flex gap-3">
        <Button type="submit" loading={add.isPending} disabled={!form.roles.length}>Add staff member</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function EditStaff({ person, onDone, onPassword }) {
  const { showToast } = useToast();
  const [roles, setRoles] = useState(person.roles);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(null); // 'roles' | 'status' | 'password'
  const suspend = person.status === 'active';
  const act = useMutation({
    mutationFn: () => {
      if (confirming === 'roles') return adminSetStaffRoles(person.id, roles);
      if (confirming === 'password') return adminResetStaffPassword(person.id);
      return adminChangeAccountStatus(person.id, suspend ? 'suspended' : 'active', reason.trim());
    },
    onSuccess: (result) => {
      if (confirming === 'password') onPassword(result.password);
      else showToast({ tone: 'success', message: 'Saved.' });
      onDone();
    },
    onError: () => setConfirming(null), // GlobalErrorToaster says why
  });
  const dialogs = {
    roles: {
      title: roles.length ? `Change ${person.legalName}’s roles?` : `Remove ${person.legalName}’s staff access?`,
      description: roles.length ? `New roles: ${roles.map(roleLabel).join(', ')}. This takes effect immediately.` : 'They can no longer open the administration area. This takes effect immediately.',
      confirmLabel: roles.length ? 'Change roles' : 'Remove access',
      tone: roles.length ? 'default' : 'danger',
    },
    password: { title: `New password for ${person.legalName}?`, description: 'Their current password stops working and they are signed out.', confirmLabel: 'Create password' },
    status: {
      title: suspend ? `Suspend ${person.legalName}?` : `Reactivate ${person.legalName}?`,
      description: suspend ? 'They are signed out and cannot sign in until you reactivate them.' : 'They can sign in again.',
      confirmLabel: suspend ? 'Suspend' : 'Reactivate',
      tone: suspend ? 'danger' : 'default',
    },
  };
  return (
    <section className="card mt-6" aria-label={`Manage ${person.legalName}`}>
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-lg font-semibold text-brand-900">{person.legalName}</h2>
        <Button variant="ghost" size="sm" onClick={onDone}>Close</Button>
      </div>
      <RolePicker value={roles} onChange={setRoles} />
      <Button className="mt-4" disabled={roles.join() === person.roles.join()} onClick={() => setConfirming('roles')}>Save roles</Button>
      <div className="mt-6 flex flex-wrap items-end gap-3 border-t border-ink-100 pt-5">
        <div>
          <label htmlFor="staff-reason" className="mb-1.5 block text-sm font-medium text-ink-700">Reason</label>
          <input id="staff-reason" className="input-field w-64" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </div>
        <Button variant={suspend ? 'danger' : 'secondary'} disabled={reason.trim().length < 3} onClick={() => setConfirming('status')}>
          {suspend ? 'Suspend account' : 'Reactivate account'}
        </Button>
        <Button variant="secondary" onClick={() => setConfirming('password')}>New password</Button>
      </div>
      <ConfirmDialog open={Boolean(confirming)} {...dialogs[confirming]} loading={act.isPending} onConfirm={() => act.mutate()} onCancel={() => setConfirming(null)} />
    </section>
  );
}

/** Staff accounts: who can open the administration area, and what each of them may do. Super admins only. */
export function AdminStaffPage() {
  const { user } = useAuth();
  const allowed = isSuperAdmin(user);
  const queryClient = useQueryClient();
  const [panel, setPanel] = useState(null); // 'add' or the id of the person being changed
  const [password, setPassword] = useState(null); // { name, phone, password }, shown once
  const { data: staff, isLoading, error, refetch } = useQuery({ queryKey: ['admin-staff'], queryFn: adminFetchStaff, enabled: allowed });
  const selected = staff?.find((s) => s.id === panel);
  const done = () => {
    setPanel(null);
    queryClient.invalidateQueries({ queryKey: ['admin-staff'] });
  };

  if (!allowed) {
    return (
      <AppShell>
        <PageHeader title="Staff" />
        <p className="text-sm text-danger">Only a super admin can manage staff.</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        title="Staff"
        description="People who can open this administration area, and what each of them may do."
        actions={<Button onClick={() => setPanel('add')}>Add staff member</Button>}
      />
      {password && (
        <div className="card mt-6 border border-amber-300" role="status">
          <h2 className="font-semibold text-brand-900">Password for {password.name}</h2>
          <p className="mt-1 text-sm text-ink-500">Copy it now, because it is not shown again. They sign in with {password.phone} and can change it under Profile &amp; security.</p>
          <p className="figure mt-3 select-all break-all text-lg font-semibold text-brand-900">{password.password}</p>
          <Button className="mt-3" variant="secondary" size="sm" onClick={() => setPassword(null)}>I have copied it</Button>
        </div>
      )}
      {panel === 'add' && (
        <AddStaffForm
          onCancel={() => setPanel(null)}
          onAdded={(result) => {
            setPassword({ name: result.staff.legalName, phone: result.staff.phone, password: result.password });
            done();
          }}
        />
      )}
      {selected && <EditStaff key={selected.id} person={selected} onDone={done} onPassword={(value) => setPassword({ name: selected.legalName, phone: selected.phone, password: value })} />}
      <div className="card mt-6">
        <DataTable
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          rows={staff || []}
          pageSize={20}
          caption="Staff"
          searchPlaceholder="Search by name, phone or role"
          searchableText={(s) => `${s.legalName} ${s.phone} ${s.roles.map(roleLabel).join(' ')}`}
          columns={[
            {
              key: 'legalName',
              header: 'Name',
              render: (s) => (
                <>
                  <span className="block font-medium text-brand-900">{s.legalName}{s.id === user.id && ' (you)'}</span>
                  <span className="figure block text-xs text-ink-500">{s.phone}</span>
                </>
              ),
            },
            { key: 'roles', header: 'Roles', render: (s) => s.roles.map(roleLabel).join(', ') },
            { key: 'status', header: 'Status', render: (s) => <Badge status={s.status} /> },
            { key: 'lastActiveAt', header: 'Last active', className: 'whitespace-nowrap', render: (s) => (s.lastActiveAt ? formatDateTime(s.lastActiveAt) : 'Never') },
            {
              key: 'actions',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              render: (s) => (
                <span className="flex justify-end gap-4 whitespace-nowrap">
                  <Link className="font-medium text-brand-700" to={`/admin/audit-logs?user=${s.id}`}>Activity</Link>
                  {s.id !== user.id && <button type="button" className="font-medium text-brand-700" onClick={() => setPanel(s.id)}>Manage</button>}
                </span>
              ),
            },
          ]}
        />
      </div>
    </AppShell>
  );
}

export default AdminStaffPage;
