import React, { useCallback, useState } from 'react';
import { Closing } from '../components/Closing.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { ScreenRow } from '../components/ScreenRow.jsx';
import { Smartphone } from '../components/Smartphone.jsx';
import { StoreBadges } from '../components/StoreBadges.jsx';
import { site } from '../site.js';

const SIDES = [['/', 'Personal'], ['/family', 'Family'], ['/business', 'Shop'], ['/agent', 'Agent'], ['/onboarding', 'New customer']];

const PHONE_WIDTH = 390;
const PHONE_HEIGHT = 800;

/** Keeps the app at a normal phone's size and shrinks the picture to fit the frame. */
function useFit() {
  return useCallback((element) => {
    if (!element || typeof ResizeObserver === 'undefined') return;
    const fit = () => element.style.setProperty('--scale', element.clientWidth / PHONE_WIDTH);
    new ResizeObserver(fit).observe(element);
    fit();
  }, []);
}

/** The phone app itself, running in the page. It loads only when asked for, because it is a large download. */
function LivePhone() {
  const [side, setSide] = useState(null);
  const fit = useFit();
  return (
    <div className="live-phone">
      <div className="smartphone">
        {side ? <div className="live-screen" ref={fit}><iframe key={side} title="The BeelaPay app with sample data" width={PHONE_WIDTH} height={PHONE_HEIGHT} src={`${site.phonePreviewUrl}?go=${side}`} /></div> : <Smartphone.Still onStart={() => setSide('/')} />}
      </div>
      <div className="sides" role="group" aria-label="Open the app as">
        {SIDES.map(([to, label]) => <button key={to} type="button" aria-pressed={side === to} onClick={() => setSide(to)}>{label}</button>)}
      </div>
    </div>
  );
}

const GROUPS = [
  ['Open your account', 'Your details, a code by SMS and a PIN of your own. From then on the app opens with your PIN, your fingerprint or your face.', ['onboarding', 'register', 'register-code', 'pin-setup', 'account-ready', 'login', 'app-lock']],
  ['Every day', 'Send, pay and top up from one wallet, in pounds or dollars.', ['home', 'send-money', 'scan', 'fx', 'transactions', 'services', 'cards']],
  ['Bills, school and travel', 'Pay for what the household needs, and keep the receipt.', ['do-electricity', 'do-school', 'do-flight', 'more-abroad', 'more-agents']],
  ['Family and future', 'Share money with limits, save with Anaya and see where it goes.', ['family', 'savings', 'more-insights', 'more-diaspora', 'more-group', 'more-assistant']],
  ['Borrow, protect and grow', 'Planned with licensed partners, after BeelaPay opens.', ['more-loans', 'more-insurance', 'more-grow', 'more-farm']],
  ['For shops and agents', 'The same app opens your till, your stock and your cash desk.', ['business', 'business-charge', 'business-stock', 'more-invoices', 'more-payouts', 'agent', 'agent-earnings']],
];

export function PhoneApp() {
  return (
    <>
      <PageHero title="One app for the money in your life" visual={<LivePhone />} action={<StoreBadges />}>
        Send, save, pay bills and run a shop from your phone. Try it here: this is the real app with sample data.
      </PageHero>
      {GROUPS.map(([title, text, names], i) => (
        <section key={title} className={`band screens-band${i % 2 ? ' indigo-pale' : ''}`}>
          <div className="wrap"><h2>{title}</h2><p>{text}</p></div>
          <ScreenRow names={names} />
        </section>
      ))}
      <section className="band mint" id="download">
        <div className="wrap split">
          <div>
            <h2>Download the BeelaPay app</h2>
            <p>One free app for Android phones and iPhones. Customers, shops and agents all use the same one.</p>
            {!site.launched && <p>It arrives in both stores on the day we open. Until then, a tap on a store lets you leave your number, and we will send you the link.</p>}
            <StoreBadges to="/contact" />
          </div>
          <Smartphone screen="services" />
        </div>
      </section>
      <Closing title="Be first to get the app" text="For Android phones and iPhones. Leave your name and number, and we will tell you when it is ready." />
    </>
  );
}
