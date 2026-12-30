import React from 'react';
import { PageHero } from '../components/PageHero.jsx';

export function Privacy() {
  return (
    <>
      <PageHero title="Privacy">What BeelaPay collects and why.</PageHero>
      <section className="band">
        <div className="wrap prose">
          <p className="draft"><strong>Draft.</strong> This page describes how the service is built. It is not the final privacy policy, which must be approved by BeelaPay’s legal adviser before accounts open.</p>
          <h2>What we collect</h2>
          <ul>
            <li><strong>Account details:</strong> your legal name, phone number, country of residence, and email address if you give one.</li>
            <li><strong>Identity documents:</strong> the ID or business documents you upload for verification.</li>
            <li><strong>Payments:</strong> amounts, dates, recipients and receipts.</li>
            <li><strong>Anaya:</strong> the first name or nickname you type, and the goal. We ask for nothing else about the child.</li>
            <li><strong>Devices and security:</strong> the devices you sign in with, network address, and a record of sensitive actions.</li>
            <li><strong>Messages:</strong> what you send through the contact form, and how to reach you.</li>
          </ul>
          <h2>Why we use it</h2>
          <p>To run your account, verify who you are, make payments, prevent fraud, meet legal duties and answer you.</p>
          <h2>Who can see it</h2>
          <p>Identity documents are stored privately and opened only by staff who review them. A family wallet’s owner cannot see members’ private wallets.</p>
          <h2>This website</h2>
          <p>This website sets no cookies and has no advertising or visitor tracking.</p>
          <h2>Still to be confirmed</h2>
          <p>The company’s registered name and address, how long information is kept, your legal rights and how to use them, and the partners who process information for us.</p>
        </div>
      </section>
    </>
  );
}
