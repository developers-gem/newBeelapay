import React from 'react';
import { Action } from '../components/Action.jsx';
import { Closing } from '../components/Closing.jsx';
import { PageHero } from '../components/PageHero.jsx';

export function Security() {
  return (
    <>
      <PageHero title="You control how your money moves">
        Your PIN, your limits and your devices are in your hands. Our own checks run behind every payment.
      </PageHero>
      <section className="band">
        <div className="wrap">
          <h2>What you can do</h2>
          <div className="points six">
            <div><h3>Confirm with your PIN</h3><p>Every payment out of your wallet needs it, in the app, on the web and on *247#.</p></div>
            <div><h3>Freeze a wallet</h3><p>Stop payments leaving it at any time. If our team has frozen a wallet, only our team can release it.</p></div>
            <div><h3>Remove a device</h3><p>See where you are signed in and sign out anything you don’t recognise.</p></div>
            <div><h3>Lock the app</h3><p>Open the Android app with your fingerprint or PIN.</p></div>
            <div><h3>Spend within limits</h3><p>Wallets have daily and monthly limits, and you set them for your family.</p></div>
            <div><h3>Check your history</h3><p>Every payment has a status, a time and a receipt number.</p></div>
          </div>
        </div>
      </section>
      <section className="band indigo-pale">
        <div className="wrap">
          <h2>What we do</h2>
          <div className="points">
            <div><h3>Every movement balances</h3><p>Each payment is recorded on both sides of a ledger. Past entries cannot be edited, only corrected with a new one.</p></div>
            <div><h3>Two people for sensitive changes</h3><p>Reversing or refunding a payment takes one member of staff to ask and a different one to approve.</p></div>
            <div><h3>Guesses are stopped</h3><p>Repeated wrong passwords or PINs lock the account for a while.</p></div>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap split">
          <div>
            <h2>If something looks wrong</h2>
            <p>Freeze your wallet first. Then remove any device you don’t know, change your password and PIN, and tell us.</p>
            <Action to="/contact" kind="outline">Contact us</Action>
          </div>
          <ul className="list">
            <li>We never ask for your PIN, password or one-time code</li>
            <li>Don’t send money to “unlock” or “verify” an account</li>
            <li>Check the name and amount before you enter your PIN</li>
          </ul>
        </div>
      </section>
      <Closing />
    </>
  );
}
