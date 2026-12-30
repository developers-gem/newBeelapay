import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../api/client.js', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), defaults: { baseURL: '/api/v1' } },
  setAccessToken: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));
const { apiClient } = await import('../../api/client.js');
const { AuthProvider } = await import('../auth/AuthContext.jsx');
const { ToastProvider } = await import('../../components/Toast.jsx');
const { App } = await import('../../App.jsx');

const person = (id, legalName, roles, extra) => ({ id, legalName, phone: `+21190000000${id}`, roles, status: 'active', kycStatus: 'not_submitted', createdAt: '2026-01-01T10:00:00Z', lastActiveAt: null, ...extra });
const BOSS = person('1', 'Super Admin', ['super_admin']);
const CUSTOMER = person('2', 'Achol Deng', ['customer']);
const HELPER = person('3', 'Deng Support', ['support']);
const EVENT = { id: 'e1', actorId: '1', actorRoles: ['super_admin'], actor: { id: '1', name: 'Super Admin', phone: BOSS.phone }, action: 'admin.account_status.changed', entityType: 'User', entityId: '2', subject: { id: '2', name: 'Achol Deng', phone: CUSTOMER.phone }, before: { status: 'active' }, after: { status: 'suspended', reason: 'Lost phone' }, ipAddress: '10.0.0.7', createdAt: '2026-01-02T10:00:00Z' };

const RESPONSES = {
  '/admin/dashboard': null,
  '/admin/staff': { staff: [BOSS, HELPER] },
  '/admin/customers': { customers: [CUSTOMER], total: 1, page: 1, limit: 25 },
  '/admin/customers/2': { ...CUSTOMER, wallets: [] },
  '/admin/customers/3': { ...HELPER, wallets: [] },
  '/admin/customers/1': { ...BOSS, wallets: [] },
  '/admin/audit-events': { events: [EVENT], page: 1, hasMore: false },
};

function open(path) {
  render(
    <ToastProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[path]}>
          <AuthProvider><App /></AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </ToastProvider>,
  );
}

async function signInAs(user, path) {
  apiClient.post.mockImplementation(async (url) => (url === '/auth/login' ? { data: { accessToken: 'a', refreshToken: 'r', profile: user } } : { data: {} }));
  open(path);
  fireEvent.change(await screen.findByLabelText('Phone number'), { target: { value: user.phone } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}
const menu = async () => within(await screen.findByRole('navigation', { name: 'Primary' }));
const links = (nav) => nav.getAllByRole('link').map((a) => a.textContent);

beforeEach(() => {
  apiClient.post.mockReset();
  apiClient.put.mockReset().mockResolvedValue({ data: HELPER });
  apiClient.get.mockReset().mockImplementation(async (url) => {
    if (url.endsWith('/audit-history')) return { data: { events: [EVENT] } };
    if (url.endsWith('/documents')) return { data: { documents: [] } };
    return { data: RESPONSES[url] ?? {} };
  });
});

describe('signing in', () => {
  it('takes a super admin from /admin to the overview, with only the administration menu', async () => {
    open('/admin');
    expect(await screen.findByRole('heading', { name: 'Administration' })).toBeInTheDocument();
    expect(screen.queryByText('Create an account')).toBeNull();
  });

  it('shows a super admin staff and activity, but no customer menus', async () => {
    await signInAs(BOSS, '/admin/staff');
    const names = links(await menu());
    expect(names).toEqual(expect.arrayContaining(['All users', 'Staff', 'Activity']));
    expect(names).not.toContain('Wallets');
    expect(await screen.findByRole('heading', { name: 'Staff', level: 1 })).toBeInTheDocument();
  });

  it('does not offer staff management to other staff', async () => {
    await signInAs(HELPER, '/admin/staff');
    expect(links(await menu())).not.toContain('Staff');
    expect(screen.getByText('Only a super admin can manage staff.')).toBeInTheDocument();
    expect(apiClient.get).not.toHaveBeenCalledWith('/admin/staff');
  });

  it('sends a customer to their own account, never to administration', async () => {
    await signInAs(CUSTOMER, '/admin/staff');
    const names = links(await menu());
    expect(names).toContain('Wallets');
    expect(names).not.toContain('All users');
    expect(screen.queryByText('Only a super admin can manage staff.')).toBeNull();
  });
});

describe('staff', () => {
  it('adds someone and shows their password once', async () => {
    await signInAs(BOSS, '/admin/staff');
    fireEvent.click(await screen.findByRole('button', { name: 'Add staff member' }));
    const submit = screen.getAllByRole('button', { name: 'Add staff member' }).at(-1);
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'New Person' } });
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '+211955500001' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /^Support/ }));
    apiClient.post.mockResolvedValue({ data: { staff: person('4', 'New Person', ['support']), password: 'one-time-secret' } });
    fireEvent.click(submit);
    expect(await screen.findByText('one-time-secret')).toBeInTheDocument();
    expect(apiClient.post).toHaveBeenCalledWith('/admin/staff', { legalName: 'New Person', phone: '+211955500001', email: undefined, roles: ['support'] });
    fireEvent.click(screen.getByRole('button', { name: 'I have copied it' }));
    expect(screen.queryByText('one-time-secret')).toBeNull();
  });

  it('changes roles after a confirmation, and never offers your own account', async () => {
    await signInAs(BOSS, '/admin/staff');
    const manage = await screen.findAllByRole('button', { name: 'Manage' });
    expect(manage).toHaveLength(1);
    fireEvent.click(manage[0]);
    fireEvent.click(screen.getByRole('checkbox', { name: /^Compliance/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save roles' }));
    fireEvent.click(screen.getByRole('button', { name: 'Change roles' }));
    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith('/admin/staff/3/roles', { roles: ['compliance', 'support'] }));
  });
});

describe('users and activity', () => {
  it('needs a reason before an account can be suspended', async () => {
    await signInAs(BOSS, '/admin/customers?user=2');
    const suspend = await screen.findByRole('button', { name: 'Set suspended' });
    expect(suspend).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Reason for the change'), { target: { value: 'Lost phone' } });
    fireEvent.click(suspend);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Set suspended' }));
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/admin/users/2/status', { status: 'suspended', reason: 'Lost phone' }));
  });

  it('gives support no buttons on a staff account', async () => {
    await signInAs(HELPER, '/admin/customers?user=1');
    expect(await screen.findByText('Latest activity')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set suspended' })).toBeNull();
    expect(screen.queryByText(/^Staff access/)).toBeNull();
  });

  it('describes events in plain words and filters by person and kind', async () => {
    await signInAs(BOSS, '/admin/audit-logs?user=2');
    expect(await screen.findByText('Changed an account’s status')).toBeInTheDocument();
    expect(screen.getByText('active → suspended · “Lost phone”')).toBeInTheDocument();
    expect(screen.getByText('10.0.0.7')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'staff' } });
    await waitFor(() => expect(apiClient.get).toHaveBeenLastCalledWith('/admin/audit-events', { params: expect.objectContaining({ userId: '2', category: 'staff', page: 1 }) }));
  });
});
