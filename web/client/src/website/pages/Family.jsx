import React from 'react';
import { BankCard } from '@beelapay/shared/bank-card';
import { Action, PrimaryAction } from '../components/Action.jsx';
import { Closing } from '../components/Closing.jsx';
import { FamilyLimits } from '../components/FamilyLimits.jsx';
import family from '../photos/family.webp';
import { PageHero } from '../components/PageHero.jsx';

export function Family() {
  return (
    <>
      <PageHero title="A family wallet with clear limits" visual={<FamilyLimits />} action={<PrimaryAction kind="light" />}>
        Put household money in one shared wallet. Each person spends from it on their own phone, up to the limit you give them.
      </PageHero>
      <section className="band">
        <div className="wrap">
          <h2>Set up in three steps</h2>
          <ol className="steps">
            <li><h3>Create the family wallet</h3><p>You become its owner and add money from your own wallet.</p></li>
            <li><h3>Invite your people</h3><p>Send an invitation by phone number. It expires after 72 hours if nobody accepts.</p></li>
            <li><h3>Choose what each can do</h3><p>Let someone view the wallet, spend from it, or both. Set daily and monthly limits.</p></li>
          </ol>
        </div>
      </section>
      <section className="band indigo-pale">
        <div className="wrap">
          <h2>What stays private, what is shared</h2>
          <div className="table">
            <table>
              <thead><tr><th scope="col" /><th scope="col">Family wallet</th><th scope="col">Private wallet</th></tr></thead>
              <tbody>
                <tr><th scope="row">Who sees payments</th><td>People you give view access</td><td>Only its owner</td></tr>
                <tr><th scope="row">Who can spend</th><td>People you allow, within their limits</td><td>Only its owner</td></tr>
                <tr><th scope="row">Who manages access</th><td>You, the family wallet’s owner</td><td>Nobody else</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap">
          <h2>When something changes</h2>
          <div className="points">
            <div><h3>Pause someone’s access</h3><p>Suspend a member’s spending and restore it later. Their private wallet is not affected.</p></div>
            <div><h3>Change a limit</h3><p>A new limit applies from the next payment.</p></div>
            <div><h3>Include everyone</h3><p>A member with a basic phone can still move money to the family wallet through *247#.</p></div>
          </div>
        </div>
      </section>
      <section className="band indigo-pale">
        <div className="wrap split">
          <div>
            <h2>For the things a household shares</h2>
            <p>School, healthcare, food and the bills. Keep that money together, let the right people pay from it, and see what was spent.</p>
          </div>
          <img className="photo" src={family} alt="Two women laughing together at a phone" width="1000" height="1000" loading="lazy" />
        </div>
      </section>
      <section className="band">
        <div className="wrap split">
          <BankCard kind="family" />
          <div>
            <h2>A Family Card that follows the same limits</h2>
            <p>Each person you allow to spend will be able to have a card for the family wallet. You can freeze any of them from your own phone. The card is planned and has no date yet.</p>
            <Action to="/card" kind="outline">See the four cards</Action>
          </div>
        </div>
      </section>
      <section className="band indigo">
        <div className="wrap split">
          <div>
            <h2>Put something aside for a child</h2>
            <p>Name a goal, such as school fees, and put a little in every month. It earns interest, stays apart from the household’s spending, and only you can take it out.</p>
            <p>An Anaya Card will go with it, for when you want them to spend a small allowance.</p>
            <Action to="/anaya" kind="light">How Anaya works</Action>
          </div>
          <BankCard kind="anaya" />
        </div>
      </section>
      <Closing title="Bring your family on the first day" />
    </>
  );
}
