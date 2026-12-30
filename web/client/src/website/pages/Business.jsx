import React from 'react';
import { BankCard } from '@beelapay/shared/bank-card';
import { Action, PrimaryAction } from '../components/Action.jsx';
import { Closing } from '../components/Closing.jsx';
import market from '../photos/market.webp';
import { PageHero } from '../components/PageHero.jsx';
import { Till } from '../components/Till.jsx';

export function Business() {
  return (
    <>
      <PageHero title="Get paid by QR code or basic phone" visual={<Till />} action={<PrimaryAction kind="light" />}>
        A phone or computer is all you need to take payments, see today’s sales and give a refund.
      </PageHero>
      <section className="band">
        <div className="wrap">
          <h2>From sale to settlement</h2>
          <ol className="steps">
            <li><h3>Create a payment request</h3><p>Fix the amount, or leave it open for the customer to fill in. You get a QR code and a short reference.</p></li>
            <li><h3>The customer pays</h3><p>They scan the code in the app, or type the reference on *247#, then enter their PIN.</p></li>
            <li><h3>You see it straight away</h3><p>The sale, the fee and the amount you keep are added to your settlement balance.</p></li>
          </ol>
        </div>
      </section>
      <section className="band indigo-pale">
        <div className="wrap">
          <h2>Know where the business stands</h2>
          <div className="points">
            <div><h3>Daily and monthly reports</h3><p>Sales, fees and net amounts, added up for you.</p></div>
            <div><h3>Every payment on record</h3><p>Look up a sale by reference and see its status, fee and receipt number.</p></div>
            <div><h3>Refunds with a check</h3><p>Ask for a full or partial refund. Our team approves it before money goes back to the customer.</p></div>
          </div>
        </div>
      </section>
      <section className="band mint">
        <div className="wrap split">
          <img className="photo" src={market} alt="A market seller taking a payment from a customer, phone to phone" width="1000" height="1000" loading="lazy" />
          <div>
            <h2>Your price is what they pay</h2>
            <p>BeelaPay adds nothing to your price after a customer’s first payment.</p>
            <p>You pay a percentage of each sale, shown beside it on your dashboard.</p>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap split">
          <div>
            <h2>Spend what you earn with an Entrepreneurs Card</h2>
            <p>Buy stock and pay suppliers straight from your settlement balance. Business costs stay on the business, and your own wallet is never touched.</p>
            <p>The card is planned. You will need an approved business account to order one.</p>
            <Action to="/card" kind="outline">See the four cards</Action>
          </div>
          <BankCard kind="entrepreneurs" />
        </div>
      </section>
      <section className="band indigo-pale">
        <div className="wrap split">
          <div>
            <h2>What you need to join</h2>
            <p>We check every business before it can take payments. It protects your customers, and you.</p>
          </div>
          <ul className="list">
            <li>A BeelaPay account in your own name</li>
            <li>Your business name, type and contact number</li>
            <li>A business registration certificate</li>
            <li>An identity document for the owner</li>
          </ul>
        </div>
      </section>
      <Closing title="Be one of the first shops to take BeelaPay" />
    </>
  );
}
