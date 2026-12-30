import React from 'react';

/** A made-up example of a savings goal, as it looks in the app. */
export function SavingsExample() {
  return (
    <figure className="family savings">
      <div className="top"><p className="goal">Anaya’s school fees</p>
      <p className="saved"><strong>SSP 180,000</strong> of 450,000</p></div>
      <div className="track"><i style={{ width: '40%' }} /></div>
      <dl>
        <div><dt>Every month, on the 5th</dt><dd>SSP 10,000</dd></div>
        <div><dt>Interest</dt><dd>Added monthly</dd></div>
        <div><dt>Card spending</dt><dd>Off</dd></div>
      </dl>
      <figcaption>An example, not a real account.</figcaption>
    </figure>
  );
}
