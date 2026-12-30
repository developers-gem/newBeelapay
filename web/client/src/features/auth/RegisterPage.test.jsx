import React from 'react';
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const register = vi.fn(async () => ({ devCode: '123456' }));
vi.mock('./AuthContext.jsx', () => ({ useAuth: () => ({ register, verifyRegistrationOtp: vi.fn() }) }));
const { RegisterPage } = await import('./RegisterPage.jsx');

it('signs up without an email address, and shows the code a demo server returns', async () => {
  render(<MemoryRouter><RegisterPage /></MemoryRouter>);
  const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  type(/legal name/i, 'Nyandeng Deng');
  type(/phone number/i, '+211912345678');
  type(/residence country/i, 'SS');
  type(/email/i, '');
  type(/^password/i, 'a-long-password');
  fireEvent.click(screen.getByRole('button', { name: /create account/i }));

  expect(await screen.findByText('123456')).toBeTruthy();
  expect(register.mock.calls[0][0].email).toBeUndefined();
});
