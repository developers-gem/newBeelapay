import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AdminEnquiriesPage } from './AdminEnquiriesPage.jsx';
import { adminFetchEnquiries, adminSetEnquiryStatus } from './adminOps.api.js';

vi.mock('../../components/AppShell.jsx', () => ({ AppShell: ({ children }) => <div>{children}</div> }));
vi.mock('./adminOps.api.js', () => ({ adminFetchEnquiries: vi.fn(), adminSetEnquiryStatus: vi.fn() }));

describe('AdminEnquiriesPage', () => {
  it('lists new enquiries and marks one handled', async () => {
    adminFetchEnquiries.mockResolvedValue([
      { id: 'e1', name: 'Achol Deng', phone: '+211912345678', email: null, topic: 'early_access', message: 'Hello there', status: 'new', createdAt: '2026-01-01T10:00:00Z' },
    ]);
    adminSetEnquiryStatus.mockResolvedValue({});
    render(<QueryClientProvider client={new QueryClient()}><AdminEnquiriesPage /></QueryClientProvider>);

    fireEvent.click((await screen.findAllByRole('button', { name: 'Mark handled' }))[0]);
    await waitFor(() => expect(adminSetEnquiryStatus).toHaveBeenCalledWith('e1', 'handled'));
    expect(adminFetchEnquiries).toHaveBeenCalledWith({ status: 'new' });
  });
});
