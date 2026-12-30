import React from 'react';
import { Link } from 'react-router-dom';
import markWhite from '@beelapay/shared/brand/mark-white.svg';
import { Action, PrimaryAction } from '../components/Action.jsx';
import { CardStack } from './Card.jsx';
import { BasicPhone } from '../components/BasicPhone.jsx';
import { Closing } from '../components/Closing.jsx';
import { SavingsExample } from '../components/SavingsExample.jsx';
import { Exchange } from '../components/Exchange.jsx';
import { FamilyLimits } from '../components/FamilyLimits.jsx';
import { ScreenRow } from '../components/ScreenRow.jsx';
import { Smartphone } from '../components/Smartphone.jsx';
import { StoreBadges } from '../components/StoreBadges.jsx';
import { Till } from '../components/Till.jsx';
import { Vision } from '../components/Vision.jsx';

export function Home() {
  return (
    <>
      <section className="hero">
        <img className="hero-mark" src={markWhite} alt="" />
        <div className="wrap">
          <div className="hero-text">
            <h1>One wallet for the whole family</h1>
            <p>Hold South Sudanese pounds and US dollars, share money within limits you set, and pay from an app or a basic phone.</p>
            <div className="buttons">
              <PrimaryAction kind="light" />
              <Action to="/phone-app" kind="ghost">Try the app</Action>
            </div>
            <StoreBadges />
          </div>
          <Smartphone />
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2>Money for every day</h2>
          <div className="uses">
            <Link to="/personal#send"><h3>Send</h3><p>To another BeelaPay customer, or out to a bank or mobile-money account.</p></Link>
            <Link to="/personal#hold"><h3>Hold</h3><p>Keep South Sudanese pounds and US dollars in separate wallets.</p></Link>
            <Link to="/personal#pay"><h3>Pay</h3><p>Scan a shop’s QR code, or type its payment reference.</p></Link>
            <Link to="/family"><h3>Share</h3><p>Give your family one wallet, with a limit for each person.</p></Link>
          </div>
        </div>
      </section>

      <section className="band screens-band">
        <div className="wrap">
          <h2>See what the app does</h2>
          <p>These are pictures of the real app, with sample names and amounts.</p>
        </div>
        <ScreenRow names={['home', 'services', 'family', 'savings', 'more-insights', 'do-school', 'business']} />
        <div className="wrap"><Action to="/phone-app" kind="outline">See every screen and try it</Action></div>
      </section>

      <section className="band indigo-pale">
        <div className="wrap split">
          <div>
            <h2>Share the money, keep the say</h2>
            <p>Invite up to five family members to a shared wallet. Decide who can look, who can spend, and how much each person can spend in a day or a month.</p>
            <p>Everyone also has a private wallet that stays private, even from you.</p>
            <Action to="/family" kind="outline">How family wallets work</Action>
          </div>
          <FamilyLimits />
        </div>
      </section>

      <section className="band">
        <div className="wrap split">
          <SavingsExample />
          <div>
            <h2>Start their future early with Anaya</h2>
            <p>Savings for a child you care about. Set an amount once and it moves across every month, away from daily spending and earning interest.</p>
            <Action to="/anaya" kind="outline">See how Anaya works</Action>
          </div>
        </div>
      </section>

      <section className="band mint">
        <div className="wrap split phone-split">
          <BasicPhone />
          <div>
            <h2>No smartphone? No data? Dial *247#</h2>
            <p>The same account works from any phone with a signal. Check your balance, send money, pay a shop and change your PIN from a simple menu.</p>
            <p><strong>This phone works.</strong> Press Call, then follow the menu.</p>
            <Action to="/any-phone" kind="outline">What you can do with *247#</Action>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2>One small fee, one time</h2>
          <div className="price">
            <p><strong>€1.50</strong>with your first successful payment</p>
            <p><strong>€0</strong>BeelaPay fee on every payment after it</p>
          </div>
          <Action to="/fees" kind="outline">See every price</Action>
        </div>
      </section>

      <section className="band indigo">
        <div className="wrap split">
          <CardStack />
          <div>
            <h2>Coming next: four BeelaPay Cards</h2>
            <p>Personal for you, Family for your household and Entrepreneurs for your business. Anaya is for a child, with savings you build up for their future.</p>
            <Action to="/card" kind="light">See the four cards</Action>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap split">
          <div>
            <h2>See the rate first</h2>
            <p>Move money between South Sudanese pounds and US dollars inside BeelaPay. You see the rate and the exact amount you will get, then have 60 seconds to accept it.</p>
            <Action to="/fees" kind="outline">How exchange works</Action>
          </div>
          <Exchange />
        </div>
      </section>

      <section className="band indigo-pale">
        <div className="wrap split">
          <Till />
          <div>
            <h2>Take payments without a card machine</h2>
            <p>Show a QR code for the exact amount, or let the customer type the amount themselves. Customers on basic phones pay with a reference on *247#.</p>
            <p>Each sale appears on your dashboard as soon as it is paid.</p>
            <Action to="/business" kind="outline">BeelaPay for business</Action>
          </div>
        </div>
      </section>

      <section className="band indigo">
        <div className="wrap">
          <h2>Built to protect your money</h2>
          <div className="points">
            <div><h3>A PIN for every payment</h3><p>Your password opens the app. Only your PIN moves money.</p></div>
            <div><h3>Freeze a wallet yourself</h3><p>Stop money leaving in a few taps, and unfreeze it when you are ready.</p></div>
            <div><h3>Sign out a lost phone</h3><p>See every device using your account and remove the ones you don’t know.</p></div>
          </div>
          <Action to="/security" kind="ghost">More about security</Action>
        </div>
      </section>

      <Vision />

      <Closing />
    </>
  );
}
