import React from 'react';
import { BankCard } from '@beelapay/shared/bank-card';
import { Action } from '../components/Action.jsx';
import { Closing } from '../components/Closing.jsx';
import { GrowthChart } from '../components/GrowthChart.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Questions } from '../components/Questions.jsx';
import { SavingsExample } from '../components/SavingsExample.jsx';

const QUESTIONS = [
  ['Who can open Anaya?', 'Any adult with a BeelaPay account: a parent, a grandparent, an aunt or a guardian. We only ask for the child’s first name.'],
  ['Who does the money belong to?', 'The adult who opens the savings. Only that adult can move it, and only back to their own wallet or through an Anaya Card with an allowance they set.'],
  ['How much interest will it earn?', 'We will publish the rate here before savings open, once it is approved. Interest is worked out on what is there at the end of each day and added once a month. The rate can change, but only from the start of a month.'],
  ['What if I don’t have enough money one month?', 'We skip that month and tell you. There is no charge and no debt. You can add the money yourself later, or wait for the next month.'],
  ['Can I take the money out early?', 'Yes, at any time and free of charge. It goes back to your own wallet.'],
  ['Should I save in pounds or dollars?', 'You can choose either one for each goal. Prices change over the years, so nobody can promise what an amount will buy later. Look at your goal once a year and adjust it.'],
  ['Do I need the Anaya Card to save?', 'No. The savings work without a card. You can order one later, or never.'],
  ['What happens when my child grows up?', 'You decide. Move the money to your own wallet, then pay the school or send it to them.'],
];

const JoinAnaya = ({ kind, label = 'Tell me when Anaya opens' }) => <Action to="/contact?topic=savings" kind={kind}>{label}</Action>;

export function Anaya() {
  return (
    <>
      <PageHero title="Start their future before they need it" action={<JoinAnaya kind="light" />} visual={<GrowthChart />}>
        Anaya is a savings account for a child you care about. Put a little aside every month, and it is there for school, for training or for a first business.
      </PageHero>

      <section className="band">
        <div className="wrap">
          <h2>Why save with Anaya</h2>
          <div className="points">
            <div><h3>It stays out of daily spending</h3><p>The money has its own place, away from the wallet you use for food, transport and bills.</p></div>
            <div><h3>It grows without reminders</h3><p>Choose an amount and a day. The same sum moves across every month until you stop it.</p></div>
            <div><h3>It earns interest</h3><p>Interest is added every month, and then earns interest too.</p></div>
            <div><h3>Small amounts count</h3><p>There is no smallest amount and no fee to save. Start with what you can spare.</p></div>
            <div><h3>You can see how far you are</h3><p>Name the goal, set a target, and watch the bar fill up.</p></div>
            <div><h3>Every child has their own</h3><p>Open up to ten goals: one for each child, or one for school and another for later.</p></div>
          </div>
          <p className="fine">Anaya is planned. It, and the interest on it, need regulatory approval before it can open.</p>
        </div>
      </section>

      <section className="band indigo-pale" id="automatic">
        <div className="wrap split">
          <div>
            <h2>Decide once, save every month</h2>
            <p>Most saving stops because a month gets busy. With automatic saving you set it up one time, with your PIN, and it carries on.</p>
            <ul className="list">
              <li>Pick any day, such as the day after you are paid</li>
              <li>Change the amount or stop it whenever you like</li>
              <li>If your wallet is short, we skip the month and tell you</li>
              <li>BeelaPay charges nothing for it</li>
            </ul>
          </div>
          <SavingsExample />
        </div>
      </section>

      <section className="band indigo">
        <div className="wrap">
          <h2>Kept for them, controlled by you</h2>
          <div className="points">
            <div><h3>One way out</h3><p>The money can only return to your own wallet. The one exception is an Anaya Card, up to the allowance you set.</p></div>
            <div><h3>Your PIN every time</h3><p>Taking money out, or changing automatic saving, needs the PIN only you know.</p></div>
            <div><h3>Private</h3><p>Your savings are not part of the family wallet. Family members don’t see them unless you show them.</p></div>
          </div>
        </div>
      </section>

      <section className="band indigo-pale">
        <div className="wrap">
          <h2>Start in three steps</h2>
          <ol className="steps">
            <li><h3>Name the child and the goal</h3><p>“Anaya, secondary school” is enough. Add a target and a date if you have them.</p></li>
            <li><h3>Add the first amount</h3><p>Move it from your own wallet, or from the family wallet if you are allowed to spend from it.</p></li>
            <li><h3>Turn on automatic saving</h3><p>Choose how much and which day. From then on it looks after itself.</p></li>
          </ol>
        </div>
      </section>

      <section className="band" id="card">
        <div className="wrap split">
          <BankCard kind="anaya" />
          <div>
            <h2>The Anaya Card, when they are ready</h2>
            <p>One day they will need to pay for books or a bus on their own. The card lets them, and teaches them to spend within a limit.</p>
            <p>It can’t spend anything until you set an allowance for the day and the month. You can freeze it from your phone at any time. The card is planned and has no date yet.</p>
            <Action to="/card" kind="outline">See the four cards</Action>
          </div>
        </div>
      </section>

      <section className="band indigo-pale">
        <div className="wrap help"><section><h2>Questions about Anaya</h2><Questions items={QUESTIONS} /></section></div>
      </section>

      <Closing title="The best time to start is while they are small" text="Leave your name and number. We will contact you when you can open savings for your child." action={<JoinAnaya />} />
    </>
  );
}
