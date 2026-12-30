import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { accounts } from './accounts.js';

/** Buttons on the sign-in page of the demo. `asked` is the page someone was sent here from: it opens at once with the right person. */
export default function DemoSignIn({ asked }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const enter = async (phone, to) => {
    setBusy(true);
    await login({ phone, password: 'demo' });
    navigate(to, { replace: true });
  };
  useEffect(() => {
    if (!asked || asked === '/' || started.current) return;
    started.current = true;
    const [, , phone] = asked.startsWith('/admin') ? accounts[2] : accounts[0];
    enter(phone, asked);
  }); // runs once: `started` stops it from repeating
  return (
    <section className="mb-6" aria-label="Demo accounts">
      <h2 className="font-semibold text-brand-900">Look around as</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {accounts.map(([label, note, phone, to]) => (
          <li key={label}>
            <button type="button" disabled={busy} onClick={() => enter(phone, to)} className="h-full w-full rounded-lg border border-ink-300 p-3 text-left transition hover:border-brand-700 hover:bg-brand-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500">
              <span className="block font-semibold text-brand-700">{label}</span>
              <span className="block text-xs text-ink-500">{note}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-ink-100 pt-4 text-sm text-ink-500">Or sign in yourself: +211 912 555 010 with any password.</p>
    </section>
  );
}
