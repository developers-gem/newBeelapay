import React, { useState } from 'react';
import { growth, GROWN_UP } from './growth.js';

/** Savings marked the way a family marks a child's height on a door frame. */
export function GrowthChart() {
  const [monthly, setMonthly] = useState('10,000');
  const [age, setAge] = useState(3);
  const marks = growth(monthly, age);

  return (
    <form className="growth" onSubmit={(e) => e.preventDefault()}>
      <div className="pair">
        <div>
          <label htmlFor="growth-amount">Each month (SSP)</label>
          <input id="growth-amount" inputMode="decimal" autoComplete="off" maxLength={13} value={monthly} onChange={(e) => setMonthly(e.target.value)} />
        </div>
        <div>
          <label htmlFor="growth-age">Child’s age now</label>
          <select id="growth-age" value={age} onChange={(e) => setAge(Number(e.target.value))}>
            {Array.from({ length: GROWN_UP }, (_, n) => <option key={n} value={n}>{n === 0 ? 'Under 1' : n}</option>)}
          </select>
        </div>
      </div>
      {marks.length ? (
        <ol className="door" aria-label="Money put aside by each birthday" aria-live="polite">
          {marks.map(({ age: at, total, height }) => (
            <li key={at} style={{ '--height': height / 100 }}><span>Age {at}</span> <strong>{Math.round(total).toLocaleString('en-US')}</strong></li>
          ))}
        </ol>
      ) : <p className="error">Enter an amount, such as 10,000.</p>}
      <p className="fine">Only the money you put in, in SSP. Interest comes on top, and its rate is not set yet.</p>
    </form>
  );
}
