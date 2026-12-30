import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../components/AppShell.jsx', () => ({ AppShell: ({ children }) => <div>{children}</div> }));
vi.mock('../../components/Toast.jsx', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../../api/client.js', () => ({ apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
const { apiClient } = await import('../../api/client.js');
const { SavingsPage } = await import('./SavingsPage.jsx');

const goal = { id: 's1', childName: 'Anaya', goalName: 'School fees', currency: 'SSP', savedMinor: '18000000', targetMinor: '45000000', targetDate: null, cardId: null, interestBps: 300, interestMinor: '45000', automatic: null };

const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const show = (goals) => {
  apiClient.get.mockImplementation(async (path) => ({
    data: path === '/savings' ? { savings: goals } : { wallets: [{ id: 'fam', currency: 'SSP', status: 'active', ownerType: 'family' }, { id: 'w1', currency: 'SSP', status: 'active', ownerType: 'user' }] },
  }));
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><SavingsPage /></QueryClientProvider></MemoryRouter>);
};

describe('Interest and automatic saving', () => {
  beforeEach(() => {
    apiClient.put.mockReset().mockResolvedValue({ data: {} });
    apiClient.delete.mockReset().mockResolvedValue({ data: {} });
  });

  it('shows the rate and what was earned, and sets up a monthly amount from the customer’s own wallet', async () => {
    show([goal]);
    expect(await screen.findByText(/Earns 3% a year\. 450\.00 SSP interest so far/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save automatically' }));
    await screen.findByLabelText('From');
    expect(screen.getAllByRole('option', { name: 'SSP wallet' })).toHaveLength(1); // not the family's
    change('Amount each month (SSP)', '500');
    change('Day of the month', '5');
    change('Transaction PIN', '1234');
    fireEvent.click(screen.getByRole('button', { name: 'Save every month' }));
    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith('/savings/s1/automatic', { sourceWalletId: 'w1', amountMinor: '50000', dayOfMonth: 5, pin: '1234' }));
  });

  it('says when a month was missed and why, and stops in one click', async () => {
    show([{ ...goal, automatic: { amountMinor: '50000', dayOfMonth: 5, sourceWalletId: 'w1', nextRunOn: '2027-03-05', lastRunOn: '2027-02-05', lastProblem: 'There was not enough money in your wallet' } }]);
    expect(await screen.findByText(/Missed on .*There was not enough money in your wallet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop automatic saving' }));
    await waitFor(() => expect(apiClient.delete).toHaveBeenCalledWith('/savings/s1/automatic'));
  });
});

describe('SavingsPage', () => {
  it('shows progress, opens a goal and adds money, retrying with the same key', async () => {
    apiClient.get.mockImplementation(async (path) => ({
      data: path === '/savings' ? { savings: [goal] } : { wallets: [{ id: 'usd', currency: 'USD', status: 'active' }, { id: 'w1', currency: 'SSP', status: 'active' }] },
    }));
    apiClient.post.mockResolvedValue({ data: {} });
    render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><SavingsPage /></QueryClientProvider></MemoryRouter>);
    expect(await screen.findByText(/40% of 450,000\.00 SSP/)).toBeInTheDocument();

    change('Child’s first name', 'Deng');
    change('What is it for?', 'Books');
    change('Target amount (optional)', '100');
    fireEvent.click(screen.getByRole('button', { name: 'Open Anaya' }));
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/savings', { childName: 'Deng', goalName: 'Books', currency: 'SSP', targetMinor: '10000' }, undefined));

    fireEvent.click(screen.getByRole('button', { name: 'Add money' }));
    apiClient.post.mockReset().mockRejectedValueOnce(new Error('timeout')).mockResolvedValue({ data: {} });
    await screen.findByLabelText('From');
    const submit = () => {
      change('Transaction PIN', '1234');
      fireEvent.submit(screen.getByLabelText('Transaction PIN').closest('form'));
    };
    change('Amount (SSP)', '25.50');
    submit();
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByLabelText('Transaction PIN')).toHaveValue(''));
    submit();
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(2));
    const [first, second] = apiClient.post.mock.calls;
    expect(first.slice(0, 2)).toEqual(['/savings/s1/deposits', { amountMinor: '2550', pin: '1234', sourceWalletId: 'w1' }]);
    expect(second[2]).toEqual(first[2]);
  });
});
