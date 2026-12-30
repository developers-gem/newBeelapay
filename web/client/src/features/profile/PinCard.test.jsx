import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../api/client.js', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }));

const { apiClient } = await import('../../api/client.js');
const { PinCard } = await import('./ProfilePage.jsx');

async function renderWith(profile) {
  apiClient.get.mockResolvedValue({ data: profile });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PinCard />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save PIN' }).disabled).toBe(false));
}

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save PIN' }));

describe('PinCard', () => {
  beforeEach(() => {
    apiClient.post.mockReset().mockResolvedValue({ data: {} });
  });

  it('asks only for the new PIN when none is set', async () => {
    await renderWith({ hasPin: false });
    expect(screen.queryByLabelText('Current PIN')).toBeNull();
    type('New PIN', '1234');
    save();
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/auth/pin', { pin: '1234' }));
  });

  it('sends the current PIN when replacing one', async () => {
    await renderWith({ hasPin: true });
    type('Current PIN', '1234');
    type('New PIN', '9999');
    save();
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/auth/pin', { pin: '9999', currentPin: '1234' }));
  });

  it('resets a forgotten PIN with a code sent to the phone', async () => {
    await renderWith({ hasPin: true, phone: '+211900001234' });
    fireEvent.click(screen.getByRole('button', { name: 'Forgot your PIN?' }));
    await screen.findByLabelText('Reset code');
    expect(apiClient.post).toHaveBeenCalledWith('/auth/otp/request', { phone: '+211900001234', purpose: 'pin_reset' });
    type('Reset code', '654321');
    type('New PIN', '9999');
    save();
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/auth/pin', { pin: '9999', resetCode: '654321' }));
  });
});
