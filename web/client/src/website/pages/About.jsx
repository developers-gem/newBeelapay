import React from 'react';
import logo from '@beelapay/shared/brand/logo-full.svg';
import river from '../photos/river.webp';
import { Closing } from '../components/Closing.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Vision } from '../components/Vision.jsx';

export function About() {
  return (
    <>
      <PageHero title="Connecting Africa through digital finance">
        We make money tools for families and the shops they use, starting in South Sudan, where a family may use pounds and dollars, smartphones and basic phones, all in one week.
      </PageHero>
      <Vision />
      <section className="band">
        <div className="wrap split">
          <img className="about-logo" src={logo} alt="BeelaPay. We Pay 24/7" width="500" height="200" />
          <div>
            <h2>What we believe</h2>
            <p>A payment service should work on the phone you already have. It should show the cost before you agree to it. And it should fit the way families really handle money: together, with some of it kept private.</p>
          </div>
        </div>
      </section>
      <section className="band indigo-pale">
        <div className="wrap">
          <h2>Where we are today</h2>
          <div className="points">
            <div><h3>Built</h3><p>Personal, family and business accounts, the Android and web apps, and the *247# menu.</p></div>
            <div><h3>In progress</h3><p>Regulatory approval, and connections to banks, mobile money and mobile networks.</p></div>
            <div><h3>Next</h3><p>Early access in South Sudan, starting with the people and shops who ask to join.</p></div>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap split">
          <img className="photo" src={river} alt="A town beside a wide river at sunset" width="1000" height="1000" loading="lazy" />
          <div>
            <h2>South Sudan first, then across borders</h2>
            <p>We open in South Sudan with wallets, transfers, family and shop payments. Kenya and Uganda are next in our plan, along with sending money between countries.</p>
            <p>Each step waits for approval from that country’s regulators and agreements with local partners.</p>
          </div>
        </div>
      </section>
      <Closing />
    </>
  );
}
