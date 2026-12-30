import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PageHero } from '../components/PageHero.jsx';
import { site } from '../site.js';
import { DEMO } from '../../demo/demoMode.js';

const TOPICS = [
  ...(site.launched ? [] : [['early_access', 'Early access']]),
  ['personal', 'A personal or family account'],
  ['business', 'A business account'],
  ['savings', 'Anaya'],
  ['card', 'A BeelaPay Card'],
  ['support', 'Help with a problem'],
  ['other', 'Something else'],
];

const CARD_NAMES = { anaya: 'an Anaya Card', personal: 'a Personal Card', entrepreneurs: 'an Entrepreneurs Card', family: 'a Family Card' };

// The form it replaces is taller than most screens, so the answer could be out of sight.
const showIt = (element) => element?.scrollIntoView?.({ block: 'center' });

export function Contact() {
  const [state, setState] = useState('ready'); // ready | sending | sent
  const [error, setError] = useState('');
  const form = useRef(null);
  const { search } = useLocation();

  // Links such as /contact?topic=card choose the topic. Done after loading, because the page is prerendered without a query.
  useEffect(() => {
    const query = new URLSearchParams(search);
    const topic = query.get('topic');
    if (!TOPICS.some(([value]) => value === topic)) return;
    form.current.elements.topic.value = topic;
    if (form.current.elements.message.value) return;
    if (topic === 'savings') form.current.elements.message.value = 'Please tell me when I can open Anaya.';
    if (topic === 'card') {
      const card = Object.hasOwn(CARD_NAMES, query.get('card')) ? CARD_NAMES[query.get('card')] : 'a BeelaPay Card';
      form.current.elements.message.value = `Please tell me when I can order ${card}.`;
    }
  }, [search]);

  const submit = async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form.current));
    if (!values.phone.trim() && !values.email.trim()) {
      setError('Enter a phone number or an email address so we can reply.');
      return;
    }
    setError('');
    setState('sending');
    try {
      // The demo has no server: the message goes nowhere.
      const response = DEMO ? { ok: true } : await fetch(`${site.apiUrl}/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const details = body.error?.details?.fieldErrors;
        throw new Error((details && Object.values(details).flat()[0]) || (response.status === 400 && body.error?.message) || '');
      }
      setState('sent');
    } catch (err) {
      setState('ready');
      // fetch rejects with a TypeError when the network fails; its wording means nothing to a visitor.
      setError((!(err instanceof TypeError) && err.message) || 'Your message was not sent. Check your connection and try again.');
    }
  };

  return (
    <>
      <PageHero title="Talk to us">Ask for early access, set up your business, or tell us about a problem.</PageHero>
      <section className="band">
        <div className="wrap contact">
          {state === 'sent' ? (
            <div role="status" ref={showIt}>
              <h2>Thank you, we have your message</h2>
              <p>We will reply using the phone number or email address you gave us.</p>
            </div>
          ) : (
            <form ref={form} onSubmit={submit}>
              <label htmlFor="name">Your name</label>
              <input id="name" name="name" autoComplete="name" required minLength={2} maxLength={120} />
              <div className="pair">
                <div><label htmlFor="phone">Phone number</label><input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+211" maxLength={20} /></div>
                <div><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" maxLength={200} /></div>
              </div>
              <p className="fine">Give us at least one of these.</p>
              <label htmlFor="topic">What is it about?</label>
              <select id="topic" name="topic">{TOPICS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              <label htmlFor="message">Message</label>
              <textarea id="message" name="message" rows={5} required minLength={10} maxLength={2000} />
              <div className="trap" aria-hidden="true"><label htmlFor="companyWebsite">Leave this empty</label><input id="companyWebsite" name="companyWebsite" tabIndex={-1} autoComplete="off" /></div>
              {error && <p className="error" role="alert">{error}</p>}
              <button type="submit" className="button solid" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send message'}</button>
              <p className="fine">Never include your PIN or password. See how we use your details on the <Link to="/privacy">privacy page</Link>.</p>
            </form>
          )}
          <aside>
            <h2>Before you write</h2>
            <p>The <Link to="/help">help page</Link> answers common questions about accounts, payments and family wallets.</p>
            {site.supportPhone && <p>Phone: <a href={`tel:${site.supportPhone.replace(/[^+\d]/g, '')}`}>{site.supportPhone}</a></p>}
            {site.supportEmail && <p>Email: <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a></p>}
            <h3>Lost phone or strange payment?</h3>
            <p>Freeze your wallet in the app or on the web first, then contact us.</p>
          </aside>
        </div>
      </section>
    </>
  );
}
