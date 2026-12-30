import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../components/Toast.jsx', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../../api/client.js', () => ({ apiClient: { get: vi.fn(), patch: vi.fn() } }));
const { apiClient } = await import('../../api/client.js');
const { PlatformSettings } = await import('./PlatformSettings.jsx');

const settings = {
  cardPriceMinor: { SSP: '708333', USD: '547' },
  savingsInterestBps: { SSP: 300, USD: 300 },
  nextMonthSavingsInterestBps: { SSP: 300, USD: 300 },
  banks: [{ code: 'KCB', name: 'KCB Bank South Sudan', active: true }],
  banksAreSamples: true,
  updatedAt: null,
};
const show = (canOperate) => render(<QueryClientProvider client={new QueryClient()}><PlatformSettings canOperate={canOperate} /></QueryClientProvider>);
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name, n = 0) => fireEvent.click(screen.getAllByRole('button', { name })[n]);

describe('PlatformSettings', () => {
  beforeEach(() => {
    apiClient.get.mockResolvedValue({ data: settings });
    apiClient.patch.mockReset().mockResolvedValue({ data: settings });
  });

  it('saves the card price, the interest rate and the banks separately', async () => {
    show(true);
    expect(await screen.findByText(/^Sample list/)).toBeInTheDocument();
    change('Card price (SSP)', '8000');
    press('Save', 0);
    await waitFor(() => expect(apiClient.patch).toHaveBeenLastCalledWith('/admin/settings', { cardPriceMinor: { SSP: '800000', USD: '547' } }));
    change('Next month’s yearly rate, % (USD)', '2.15');
    press('Save', 1);
    await waitFor(() => expect(apiClient.patch).toHaveBeenLastCalledWith('/admin/settings', { savingsInterestBps: { SSP: 300, USD: 215 } }));
    press('Add a bank');
    change('Bank 2 name', 'New Bank');
    change('Bank 2 code', 'new1');
    press('Save banks');
    await waitFor(() => expect(apiClient.patch).toHaveBeenLastCalledWith('/admin/settings', { banks: [...settings.banks, { code: 'NEW1', name: 'New Bank', active: true }] }));
  });

  it('is read-only for staff who can only look', async () => {
    show(false);
    expect(await screen.findByLabelText('Card price (SSP)')).toBeDisabled();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
