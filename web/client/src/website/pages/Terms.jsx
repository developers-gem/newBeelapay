import React from 'react';
import { PageHero } from '../components/PageHero.jsx';

export function Terms() {
  return (
    <>
      <PageHero title="Terms">The rules for using BeelaPay.</PageHero>
      <section className="band">
        <div className="wrap prose">
          <p className="draft"><strong>Draft.</strong> BeelaPay has not opened, so there are no customer terms in force. The final terms must be approved by BeelaPay’s legal adviser before accounts open.</p>
          <h2>What the final terms will cover</h2>
          <ul>
            <li>Who can open an account and how identity is verified</li>
            <li>Fees, exchange rates and limits</li>
            <li>When a payment is final, and how refunds and complaints work</li>
            <li>What a family wallet’s owner and members can each do</li>
            <li>What business customers must do</li>
            <li>When an account can be frozen or closed</li>
            <li>How customer money is held, and the regulator’s details</li>
          </ul>
          <h2>Using this website</h2>
          <p>This website is for information. Names, amounts and exchange figures shown in examples are not offers.</p>
        </div>
      </section>
    </>
  );
}
