import React from 'react';
import { Link } from 'react-router-dom';
import { Closing } from '../components/Closing.jsx';
import { Exchange } from '../components/Exchange.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Questions } from '../components/Questions.jsx';
import { site } from '../site.js';

const GROUPS = [
  ['Your account', [
    ['Open an account and hold money', '€0'],
    ['Your first payment', '€1.50, once'],
  ]],
  ['Paying and sending', [
    ['Send to a BeelaPay customer', '€0'],
    ['Pay a shop', '€0'],
    ['Move money to your family wallet', '€0', 'This never counts as your first payment.'],
    ['Save with Anaya', '€0', <>Adding money, saving automatically and taking it back are all free. The savings earn interest. <Link to="/anaya">See Anaya</Link></>],
    ['Send to a bank or mobile money', '€0', 'BeelaPay charges nothing. If the bank or mobile-money provider has its own charge, you pay it on top. You see it before your PIN.'],
  ]],
  ['Exchange', [
    ['Exchange pounds and dollars', '€0', 'The rate you are shown includes a margin. The amount you will get is on screen before you accept.'],
  ]],
  ['BeelaPay Cards', [
    ['Anaya, Personal, Entrepreneurs and Family', '€5 each, once', <>Paid when you order one. The cards are planned. <Link to="/card">See all four</Link></>],
  ]],
  ['Business', [
    ['Take a payment', 'A percentage of the sale', 'Shown on every sale and report. Your customer pays the price you set.'],
  ]],
];

const QUESTIONS = [
  ['What counts as my first payment?', 'The first time you send money to someone else, pay a shop, or send money out to a bank or mobile money. Adding money, exchanging it, moving it to your family wallet, saving it for a child and ordering a card do not count.'],
  ['When is the fee taken?', 'Together with that payment, from the same wallet. The amount, the fee and the total are on screen before you enter your PIN. The person you pay gets the full amount.'],
  ['What if my first payment fails?', 'You are not charged. The fee is only taken when a payment succeeds.'],
  ['I hold pounds or dollars, not euros. What do I pay?', 'About the same value in the currency you pay with. You see the exact amount before you confirm.'],
  ['Does each family member pay it?', 'Yes, each person with their own account pays it once, on their own first payment.'],
];

export function Fees() {
  return (
    <>
      <PageHero title="Pay once. Keep transacting.">One small fee with your first successful payment. After that, BeelaPay charges you nothing to send and pay.</PageHero>
      <section className="band">
        <div className="wrap">
          <div className="price">
            <p><strong>€1.50</strong>with your first successful payment</p>
            <p><strong>€0</strong>BeelaPay fee on every payment after it</p>
          </div>
          <h2>Fees at a glance</h2>
          <div className="fee-list">
            {GROUPS.map(([title, rows]) => (
              <section key={title}>
                <h3>{title}</h3>
                <dl>
                  {rows.map(([service, cost, note]) => (
                    <div key={service}><dt>{service}{note && <span>{note}</span>}</dt><dd>{cost}</dd></div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
          {!site.launched && <p className="fine">These are the prices we plan to open with. We will confirm them here before accounts open.</p>}
        </div>
      </section>
      <section className="band indigo-pale">
        <div className="wrap split">
          <div>
            <h2>How an exchange adds up</h2>
            <p>Your money is changed at the rate shown, and that is the amount you get.</p>
            <p>A quote lasts 60 seconds. If it runs out, you get a new one and nothing is charged.</p>
          </div>
          <Exchange />
        </div>
      </section>
      <section className="band">
        <div className="wrap help"><section><h2>About the first payment</h2><Questions items={QUESTIONS} /></section></div>
      </section>
      <Closing />
    </>
  );
}
