import React, { useState } from 'react';
import { site } from '../site.js';
import { convert } from './exchange.js';

const money = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function Exchange() {
  const [from, setFrom] = useState('USD');
  const [amount, setAmount] = useState('100');
  const { to, rate, fee, valid, received } = convert(from, amount);

  const swap = () => {
    setFrom(to);
    setAmount(to === 'USD' ? '100' : '100000');
  };

  return (
    <form className="exchange" onSubmit={(e) => e.preventDefault()}>
      <label htmlFor="exchange-amount">You exchange</label>
      <div className="amount">
        <input id="exchange-amount" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} aria-describedby="exchange-note" />
        <b>{from}</b>
      </div>
      <dl>
        <div><dt>BeelaPay fee</dt><dd>{money(fee)} {from}</dd></div>
        <div><dt>Rate, margin included</dt><dd>{from === 'USD' ? `1 USD = ${money(rate)} SSP` : `1,000 SSP = ${(rate * 1000).toFixed(4)} USD`}</dd></div>
      </dl>
      <p className="label">You get</p>
      <output className="amount" htmlFor="exchange-amount"><span>{valid ? money(received) : '–'}</span><b>{to}</b></output>
      {!valid && <p className="error">Enter an amount above {money(fee)} {from}.</p>}
      <button type="button" className="button outline" onClick={swap}>Swap to {to} → {from}</button>
      <p id="exchange-note" className="fine">Example figures, not a live quote.{!site.launched && ' Real rates will be published before we open.'}</p>
    </form>
  );
}
