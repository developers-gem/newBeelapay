import React, { useContext } from 'react';
import { Action } from '../components/Action.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Questions } from '../components/Questions.jsx';
import { site } from '../site.js';
import { WebsiteContent } from '../content.js';

const TOPICS = [
  ['Getting started', [
    ['Is BeelaPay open?', site.launched ? 'Yes. You can open an account in the app, on the web or by dialling *247#.' : 'Not yet. We are preparing to open in South Sudan. Ask for early access on the contact page and we will tell you when accounts open.'],
    ['What do I need to open an account?', 'A phone number. You will also be asked for an identity document so we can verify who you are.'],
    ['Which phones can I use?', 'The app is for Android phones and iPhones. On a computer, use BeelaPay in your web browser. On a basic phone, dial *247#.'],
    ['Which currencies can I hold?', 'South Sudanese pounds (SSP) and US dollars (USD).'],
  ]],
  ['Sending and receiving', [
    ['What does it cost?', '€1.50 with your first successful payment, charged in the currency you pay with. After that BeelaPay charges nothing to send money or pay a shop. The fees page lists every price.'],
    ['How do I send money to another customer?', 'Choose Send, enter their phone number and the amount, check the details and enter your PIN.'],
    ['A payment says “pending”. Is my money safe?', 'Pending means a bank or mobile-money provider has not confirmed yet. The amount is held, not lost. It is sent when they confirm, or returned to your wallet if they decline.'],
    ['Can I cancel a payment?', 'Nothing is sent until you enter your PIN. After that, contact us as soon as you can.'],
    ['Why is my payment under review?', 'Some payments, such as very large ones, are checked by our team before they go through. You will be notified when a decision is made.'],
  ]],
  ['Family wallets', [
    ['Can I see my family’s private wallets?', 'No. You see the family wallet only. Each person’s private wallet stays private.'],
    ['How many people can I add?', 'Up to five.'],
  ]],
  ['Anaya', [
    ['How does Anaya work?', 'Name a child and a goal, then add money yourself or let it move across every month. The Anaya page explains it step by step.'],
    ['How do I stop automatic saving?', 'Open the goal and choose “Stop automatic saving”. It stops at once, and what you have saved stays there.'],
    ['When is interest added?', 'At the start of each month, for the month before.'],
  ]],
  ['PIN and account', [
    ['I forgot my PIN', 'Ask for a reset code in your profile. It is sent to your registered phone number.'],
    ['I lost my phone', 'Sign in on another device, remove the lost phone under Devices, and change your password. Freeze your wallet if you think someone may use it.'],
  ]],
  ['Business', [
    ['How long does approval take?', 'Our team reviews your documents by hand. You can follow the status in your business profile.'],
    ['How do I refund a customer?', 'Open the payment and ask for a full or partial refund. Our team approves it before the money is returned.'],
  ]],
];

export function Help() {
  const { questions = [] } = useContext(WebsiteContent).content;
  return (
    <>
      <PageHero title="How can we help?">Quick answers to common questions. If yours isn’t here, send us a message.</PageHero>
      <section className="band">
        <div className="wrap help">
          {[...TOPICS, ...(questions.length ? [['More questions', questions]] : [])].map(([title, items]) => (
            <section key={title}><h2>{title}</h2><Questions items={items} /></section>
          ))}
        </div>
      </section>
      <section className="band mint closing">
        <div className="wrap"><h2>Still need help?</h2><p>Tell us what happened and how to reach you.</p><Action to="/contact">Contact us</Action></div>
      </section>
    </>
  );
}
