import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../components/AppShell.jsx', () => ({ AppShell: ({ children }) => <div>{children}</div> }));
vi.mock('../../components/Toast.jsx', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../../api/client.js', () => ({ apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
const { apiClient } = await import('../../api/client.js');
const { CardsPage } = await import('./CardsPage.jsx');

const card = { id: 'c1', type: 'anaya', productName: 'Anaya Card', isHolder: true, currency: 'SSP', nameOnCard: 'Anaya', last4: '1234', status: 'active', frozenBy: null, dailyLimitMinor: '0', monthlyLimitMinor: '0' };
const product = (type, name, sources = []) => ({ type, name, description: '', sources });
const products = {
  identityVerified: true,
  sandbox: true,
  oneTimeFeeMinor: { SSP: '212500', USD: '0' },
  priceMinor: { SSP: '708333', USD: '547' },
  products: [
    product('anaya', 'Anaya Card'),
    product('personal', 'Personal Card', [{ sourceId: 'w1', currency: 'SSP', label: 'SSP wallet' }]),
    product('entrepreneurs', 'Entrepreneurs Card'),
    product('family', 'Family Card'),
  ],
};

function show({ cards = [], ...changes } = {}) {
  apiClient.get.mockImplementation(async (path) => ({ data: path === '/cards' ? { cards } : { ...products, ...changes } }));
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><CardsPage /></QueryClientProvider></MemoryRouter>);
}
const pin = (value) => fireEvent.change(screen.getByLabelText('Transaction PIN'), { target: { value } });

describe('CardsPage', () => {
  beforeEach(() => {
    apiClient.post.mockReset().mockResolvedValue({ data: {} });
    apiClient.patch.mockReset().mockResolvedValue({ data: {} });
  });

  it('offers all four cards and orders one, stating the price and the one-time fee first', async () => {
    show();
    for (const name of ['Anaya Card', 'Personal Card', 'Entrepreneurs Card', 'Family Card']) expect(await screen.findByRole('heading', { name })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Order Family Card' })).toBeNull(); // no family wallet yet
    fireEvent.click(screen.getByRole('button', { name: 'Order Personal Card' }));
    expect(screen.getByText(/one-time fee of 2,125\.00 SSP/)).toBeInTheDocument();
    expect(screen.getByText('7,083.33 SSP')).toBeInTheDocument();
    pin('1234');
    fireEvent.click(screen.getByRole('button', { name: 'Order card' }));
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/cards', { type: 'personal', sourceId: 'w1', currency: 'SSP', priceMinor: '708333', pin: '1234' }));
  });

  it('asks for identity verification before ordering', async () => {
    show({ identityVerified: false });
    expect(await screen.findByRole('link', { name: 'Verify your identity' })).toHaveAttribute('href', '/kyc');
    expect(screen.getByRole('button', { name: 'Order Personal Card' })).toBeDisabled();
  });

  it('freezes in one click, and sets an allowance on an Anaya Card', async () => {
    show({ cards: [card] });
    expect(await screen.findByText(/Spending is off/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Freeze' }));
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/cards/c1/freeze', undefined));
    fireEvent.click(screen.getByRole('button', { name: 'Limits' }));
    fireEvent.change(screen.getByLabelText('Each day (SSP)'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Each month (SSP)'), { target: { value: '200.50' } });
    pin('1234');
    fireEvent.click(screen.getByRole('button', { name: 'Save limits' }));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith('/cards/c1/limits', { dailyLimitMinor: '5000', monthlyLimitMinor: '20050', pin: '1234' }));
  });

  it("does not offer to lift a freeze that isn't the holder's to lift", async () => {
    show({ cards: [{ ...card, status: 'frozen', frozenBy: 'family_master' }, { ...card, id: 'c2', isHolder: false, status: 'frozen', frozenBy: 'family_master', productName: 'Family Card', type: 'family' }] });
    const [mine, theirs] = await screen.findAllByRole('article');
    expect(within(mine).queryByRole('button', { name: 'Unfreeze' })).toBeNull();
    expect(within(theirs).getByRole('button', { name: 'Unfreeze' })).toBeInTheDocument();
    expect(within(theirs).queryByRole('button', { name: 'Limits' })).toBeNull();
  });
});
