import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App.jsx';
import { pages } from './routes.jsx';
import { convert } from './components/exchange.js';
import { growth } from './components/growth.js';

const open = (path) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
const paths = pages.map((p) => p.path);

describe('pages', () => {
  it.each(paths)('%s has one main heading and no broken internal links', (path) => {
    const { container } = open(path);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    for (const link of container.querySelectorAll('a[href^="/"]')) {
      const path = link.getAttribute('href').split(/[?#]/)[0];
      expect([...paths, '/app/login', '/app/register']).toContain(path);
    }
  });

  it('shows a not-found page for an unknown address', () => {
    open('/nope');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('can’t find that page');
  });

  it('says plainly that BeelaPay is not open yet', () => {
    open('/');
    expect(screen.getByText(/has not opened yet/)).toBeInTheDocument();
    expect(screen.queryByText('Open an account')).not.toBeInTheDocument();
  });
});

describe('vision and mission', () => {
  it.each(['/', '/about'])('is stated on %s', (path) => {
    open(path);
    const vision = screen.getByRole('heading', { name: 'Our vision and mission' }).closest('section');
    expect(vision).toHaveTextContent('Beyond Borders. Beyond Payments. Powering Africa.');
    expect(vision).toHaveTextContent('has left the station');
  });
});

describe('*247# demo', () => {
  it('sends money and lowers the balance', () => {
    open('/any-phone');
    const phone = within(screen.getByRole('group', { name: /basic phone/ }));
    const press = (...names) => names.forEach((name) => fireEvent.click(phone.getByRole('button', { name })));

    press('Call', 'Send', '4', 'Send', '1', 'Send', '5', '0', '0', 'Send');
    expect(phone.getByText(/Confirm: send 500.00 SSP/)).toBeInTheDocument();
    press('Send');
    expect(phone.getByText(/Transaction successful/)).toBeInTheDocument();
    press('Dial again', 'Call', 'Send', '1', 'Send');
    expect(phone.getByText(/248,000.00/)).toBeInTheDocument();
  });
});

describe('exchange example', () => {
  it('converts the whole amount', () => {
    expect(convert('USD', '100').received).toBeCloseTo(128700);
  });

  it.each(['', 'abc', '-5', '0'])('rejects "%s"', (amount) => {
    expect(convert('USD', amount).valid).toBe(false);
  });
});

describe('BeelaPay Card', () => {
  it('is in the menu and never presented as available', () => {
    open('/card');
    expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Cards' })).toHaveAttribute('href', '/card');
    expect(screen.getByText(/All four are planned/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Join the card list' })[0]).toHaveAttribute('href', '/contact?topic=card');
  });

  it('opens the contact form with the card already chosen', () => {
    open('/contact?topic=card');
    expect(screen.getByLabelText('What is it about?')).toHaveValue('card');
    expect(screen.getByLabelText('Message')).toHaveValue('Please tell me when I can order a BeelaPay Card.');
  });

  it('shows all four, each with its own way to ask for it', () => {
    open('/card');
    for (const name of ['Anaya Card', 'Personal Card', 'Entrepreneurs Card', 'Family Card']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Join the Anaya Card list' })).toHaveAttribute('href', '/contact?topic=card&card=anaya');
    open('/contact?topic=card&card=anaya');
    expect(screen.getByLabelText('Message')).toHaveValue('Please tell me when I can order an Anaya Card.');
  });

  it('uses only the brand indigo and its shades', async () => {
    const { CARD_STYLES } = await import('@beelapay/shared/bank-card');
    for (const { ground, ink, chip } of Object.values(CARD_STYLES)) {
      for (const colour of [ground, ink, chip].filter((c) => c !== '#fff')) {
        const [r, g, b] = colour.match(/[0-9a-f]{2}/g).map((v) => parseInt(v, 16));
        const max = Math.max(r, g, b);
        const hue = (60 * ((r - g) / (max - Math.min(r, g, b))) + 240) % 360;
        expect(max).toBe(b);
        expect(hue).toBeGreaterThan(238);
        expect(hue).toBeLessThan(256);
      }
    }
  });
});

describe('Anaya', () => {
  it('has its own page in the menu, next to the other accounts', () => {
    open('/anaya');
    const names = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link').map((a) => a.textContent);
    expect(names.slice(0, 4)).toEqual(['Personal', 'Family', 'Anaya', 'Business']);
    expect(screen.getAllByRole('link', { name: 'Tell me when Anaya opens' })[0]).toHaveAttribute('href', '/contact?topic=savings');
  });

  it('shows what a monthly amount adds up to, without promising interest', () => {
    open('/anaya');
    const last = () => screen.getByRole('list', { name: 'Money put aside by each birthday' }).lastChild;
    expect(last()).toHaveTextContent('Age 18 1,800,000');
    fireEvent.change(screen.getByLabelText('Each month (SSP)'), { target: { value: '5 000' } });
    fireEvent.change(screen.getByLabelText('Child’s age now'), { target: { value: '16' } });
    expect(last()).toHaveTextContent('Age 18 120,000');
    fireEvent.change(screen.getByLabelText('Each month (SSP)'), { target: { value: 'lots' } });
    expect(screen.getByText(/Enter an amount/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d\s?%/); // no rate is published until it is set
  });

  it.each(Array.from({ length: 18 }, (_, age) => age))('marks end at 18, in order, for a child aged %i', (age) => {
    const marks = growth('100', age);
    expect(marks.at(-1)).toEqual({ age: 18, total: 1200 * (18 - age), height: 100 });
    expect(new Set(marks.map((m) => m.age)).size).toBe(marks.length);
    expect(marks[0].age).toBeGreaterThan(age);
  });

  it('opens the contact form with saving already chosen', () => {
    open('/contact?topic=savings');
    expect(screen.getByLabelText('What is it about?')).toHaveValue('savings');
    expect(screen.getByLabelText('Message')).toHaveValue('Please tell me when I can open Anaya.');
  });
});

describe('contact form', () => {
  afterEach(() => vi.unstubAllGlobals());

  const fill = (values) => {
    for (const [label, value] of Object.entries(values)) fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fireEvent.submit(screen.getByRole('button', { name: 'Send message' }).closest('form'));
  };

  it('asks for a way to reply before sending anything', () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    open('/contact');
    fill({ 'Your name': 'Achol Deng', Message: 'I would like to join.' });
    expect(screen.getByRole('alert')).toHaveTextContent('phone number or an email');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends the message and confirms it', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetch);
    open('/contact');
    fill({ 'Your name': 'Achol Deng', 'Phone number': '+211912345678', Message: 'I would like to join.' });
    expect(await screen.findByText(/we have your message/)).toBeInTheDocument();
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ name: 'Achol Deng', topic: 'early_access' });
  });

  it('keeps the message on screen when sending fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    open('/contact');
    fill({ 'Your name': 'Achol Deng', 'Phone number': '+211912345678', Message: 'I would like to join.' });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('was not sent'));
    expect(screen.getByLabelText('Message')).toHaveValue('I would like to join.');
  });
});
