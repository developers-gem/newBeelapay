import React from 'react';
import { BankCard } from '@beelapay/shared/bank-card';
import { Action } from '../components/Action.jsx';
import { Closing } from '../components/Closing.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Questions } from '../components/Questions.jsx';
import { SavingsExample } from '../components/SavingsExample.jsx';

const CARDS = [
  ['anaya', 'Anaya Card', 'For a child and their future', 'Put money aside for school, or anything else ahead of them. The adult who opens it stays in control.'],
  ['personal', 'Personal Card', 'For you', 'Everyday spending from your own pound or dollar wallet, in shops, online and at cash machines.'],
  ['entrepreneurs', 'Entrepreneurs Card', 'For your business', 'Buy stock and pay suppliers from what your business has earned, apart from your own money.'],
  ['family', 'Family Card', 'For your household', 'Each person spends from the shared family wallet, up to the limit you give them.'],
];

const QUESTIONS = [
  ['When can I get a card?', 'We have not set a date. The cards need an issuing bank, a card network and regulatory approval first. Join the card list and we will tell you when you can order.'],
  ['How much will they cost?', 'We plan to charge €5 for each card, once, when you order it. Any charge for cash withdrawals is not set yet. We will confirm every price on the fees page before anyone can order.'],
  ['Can I have more than one?', 'Yes. You could use a Personal Card for yourself, an Entrepreneurs Card for your shop and an Anaya Card for each child you save for.'],
  ['Who can open an Anaya Card?', 'An adult with a verified BeelaPay account. We only ask for the child’s first name. The savings and the card belong to the adult’s account.'],
  ['Does Anaya earn interest?', 'Yes, that is the plan. Interest is added every month. We will publish the rate on the Anaya page before Anaya opens.'],
  ['What do I need for an Entrepreneurs Card?', 'An approved BeelaPay business account. The card spends from the money your sales have brought in.'],
  ['Where will they work?', 'That depends on the card network we join. We will list the places and countries here once it is agreed.'],
  ['Do I need a card to use BeelaPay?', 'No. You can send money and pay shops from the app, the web or *247# without one.'],
  ['Will they work with a basic phone?', 'The card itself needs no phone. If you lose it, you will be able to freeze it by dialling *247#.'],
];

export const JoinCardList = ({ kind, card, label = 'Join the card list' }) => <Action to={`/contact?topic=card${card ? `&card=${card}` : ''}`} kind={kind}>{label}</Action>;

/** All four cards, overlapped like cards held in a hand. */
export const CardStack = () => (
  <div className="card-stack">
    <BankCard kind="anaya" /><BankCard kind="family" /><BankCard kind="entrepreneurs" /><BankCard kind="personal" />
  </div>
);

export function Card() {
  return (
    <>
      <PageHero title="Four cards for the people and plans you pay for" action={<JoinCardList kind="light" />} visual={<CardStack />}>
        One for a child’s future, one for you, one for your business and one for your family. All four are planned, and none is on sale yet.
      </PageHero>

      <section className="band">
        <div className="wrap">
          <h2>Pick the card that fits the money</h2>
          <div className="card-grid">
            {CARDS.map(([kind, name, who, text]) => (
              <article key={kind} id={kind}>
                <BankCard kind={kind} />
                <h3>{name}</h3>
                <p className="who">{who}</p>
                <p>{text}</p>
                <JoinCardList card={kind} kind="outline" label={`Join the ${name} list`} />
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="band indigo-pale" id="savings">
        <div className="wrap split">
          <div>
            <h2>Anaya is more than a card</h2>
            <p>It starts with savings for a child: a goal, a little every month, and interest on top. The card comes later, when you decide they are ready to spend some of it.</p>
            <Action to="/anaya" kind="outline">How Anaya works</Action>
          </div>
          <SavingsExample />
        </div>
      </section>

      <section className="band indigo">
        <div className="wrap">
          <h2>Designed so you can lose the card and keep the money</h2>
          <div className="points">
            <div><h3>Freeze it on any phone</h3><p>Stop the card in the app, on the web or by dialling *247#. Unfreeze it if it turns up.</p></div>
            <div><h3>Set its limits</h3><p>Choose the most it can spend in a day and in a month. It only spends money you have, so there is no debt.</p></div>
            <div><h3>Numbers on the back</h3><p>The front shows only your name, so your card number stays out of sight when you pay.</p></div>
          </div>
          <div className="card-pair"><BankCard /><BankCard side="back" /></div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2>How ordering will work</h2>
          <ol className="steps">
            <li><h3>Verify your account</h3><p>The same identity check you do when you open a wallet.</p></li>
            <li><h3>Choose your card</h3><p>Pick one of the four, and the money it spends from. You see the €5 price before you confirm.</p></li>
            <li><h3>Switch it on</h3><p>Turn the card on when it is in your hand, and set its limits.</p></li>
          </ol>
        </div>
      </section>

      <section className="band indigo-pale">
        <div className="wrap help"><section><h2>Card questions</h2><Questions items={QUESTIONS} /></section></div>
      </section>

      <Closing title="Be first to hold one" text="Leave your name and number, and say which card you want. We will contact you when cards can be ordered." action={<JoinCardList />} />
    </>
  );
}
