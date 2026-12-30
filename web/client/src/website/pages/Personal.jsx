import React from 'react';
import { BankCard } from '@beelapay/shared/bank-card';
import { Action, PrimaryAction } from '../components/Action.jsx';
import { Closing } from '../components/Closing.jsx';
import { Exchange } from '../components/Exchange.jsx';
import street from '../photos/street.webp';
import { PageHero } from '../components/PageHero.jsx';
import { Smartphone } from '../components/Smartphone.jsx';

export function Personal() {
  return (
    <>
      <PageHero title="Your money in one place, in two currencies" visual={<Smartphone />} action={<PrimaryAction kind="light" />}>
        Send, exchange and pay in South Sudanese pounds and US dollars, from the phone app, any web browser, or *247#.
      </PageHero>
      <section className="band" id="send">
        <div className="wrap">
          <h2>Three ways to send</h2>
          <div className="points">
            <div><h3>To a BeelaPay customer</h3><p>All you need is their phone number. The money arrives as soon as you confirm.</p></div>
            <div><h3>To a bank account</h3><p>Save the account once and use it again. The bank’s own charge, if it has one, is added and shown before you confirm.</p></div>
            <div><h3>To mobile money</h3><p>Send out to MoMo or m-GURUSH in the same way as a bank account.</p></div>
          </div>
          <p className="fine">Bank and mobile-money payments depend on agreements with each provider. We will list the ones available when we open.</p>
        </div>
      </section>
      <section className="band indigo-pale" id="hold">
        <div className="wrap split">
          <div>
            <h2>Hold two currencies and change between them</h2>
            <p>Open a pound wallet, a dollar wallet, or both. Exchange when you choose, with the rate in front of you.</p>
            <Action to="/fees" kind="outline">Fees and rates</Action>
          </div>
          <Exchange />
        </div>
      </section>
      <section className="band">
        <div className="wrap split">
          <img className="photo" src={street} alt="A woman walking past shops with her phone in her hand" width="1000" height="1000" loading="lazy" />
          <div>
            <h2>Pay €1.50 once, then get on with your day</h2>
            <p>There is one small fee with your first successful payment. After that BeelaPay charges nothing when you send money or pay a shop.</p>
            <Action to="/fees" kind="outline">See every price</Action>
          </div>
        </div>
      </section>
      <section className="band indigo-pale" id="pay">
        <div className="wrap">
          <h2>Pay shops and keep the receipt</h2>
          <div className="points">
            <div><h3>Scan</h3><p>Point the app at the shop’s QR code. The amount is filled in for you when the shop has set one.</p></div>
            <div><h3>Confirm</h3><p>Check the shop’s name and the amount, then enter your PIN.</p></div>
            <div><h3>Done</h3><p>You get a numbered receipt, and the shop sees the payment on its dashboard.</p></div>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap split">
          <BankCard />
          <div>
            <h2>A Personal Card for everything else</h2>
            <p>For the places that take cards but not phones. It will spend from your own pound or dollar wallet, within the limits you choose.</p>
            <p>The card is planned and has no date yet.</p>
            <Action to="/card" kind="outline">See the four cards</Action>
          </div>
        </div>
      </section>
      <Closing />
    </>
  );
}
