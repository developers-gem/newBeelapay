import React from 'react';
import mark from '@beelapay/shared/brand/mark.svg';
import { site } from '../site.js';
import { PrimaryAction } from './Action.jsx';

/** The closing invitation. `text` and `action` replace the usual account ones, for pages about something else. */
export function Closing({ title = 'Be there when we open', text, action }) {
  return (
    <section className="band mint closing">
      <img src={mark} alt="" />
      <div className="wrap">
        <h2>{site.launched && !action ? 'Open your account' : title}</h2>
        <p>{text || (site.launched ? 'You need a phone number to start, and an ID to verify who you are.' : 'Leave your name and number. We will contact you when accounts open in South Sudan.')}</p>
        {action || <PrimaryAction />}
      </div>
    </section>
  );
}
