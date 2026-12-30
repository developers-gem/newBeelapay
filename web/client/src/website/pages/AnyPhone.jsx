import React from 'react';
import { PrimaryAction } from '../components/Action.jsx';
import { BasicPhone } from '../components/BasicPhone.jsx';
import { Closing } from '../components/Closing.jsx';
import { PageHero } from '../components/PageHero.jsx';

export function AnyPhone() {
  return (
    <>
      <PageHero title="Your account works on any phone" visual={<BasicPhone />} action={<PrimaryAction kind="light" />}>
        Dial *247# from a basic phone. No app, no internet and no data bundle. Press Call on this phone to try it.
      </PageHero>
      <section className="band">
        <div className="wrap split">
          <div>
            <h2>What the menu can do</h2>
            <p>It is the same account as the app, so a payment made here shows up there too.</p>
          </div>
          <ul className="list">
            <li>Open an account</li>
            <li>Check your balance and last five transactions</li>
            <li>Send pounds to another BeelaPay customer</li>
            <li>Move money to your family wallet</li>
            <li>Pay a shop with its payment reference</li>
            <li>Save people you pay often</li>
            <li>Change your PIN</li>
            <li>Freeze a lost BeelaPay Card</li>
          </ul>
        </div>
      </section>
      <section className="band indigo-pale">
        <div className="wrap">
          <h2>If the signal drops</h2>
          <div className="points">
            <div><h3>Nothing is sent twice</h3><p>If the network repeats your request, BeelaPay recognises it and moves the money only once.</p></div>
            <div><h3>Nothing moves without a PIN</h3><p>A session that ends before you enter your PIN sends no money.</p></div>
            <div><h3>Check before you retry</h3><p>Dial again and look at your history. If the payment is there, it went through.</p></div>
          </div>
          <p className="fine">*247# will work once the code is active with South Sudan’s mobile networks. Your network may charge for the session.</p>
        </div>
      </section>
      <Closing />
    </>
  );
}
