import React, { useState } from 'react';
import { START, erase, press, send } from './ussdDemo.js';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
const LETTERS = { 2: 'abc', 3: 'def', 4: 'ghi', 5: 'jkl', 6: 'mno', 7: 'pqrs', 8: 'tuv', 9: 'wxyz' };

/** A basic phone whose keys work: visitors can try the *247# menu without an account. */
export function BasicPhone() {
  const [state, setState] = useState(START);
  const dialling = state.step === 'idle' && !state.screen;

  return (
    <div className="basic-phone" role="group" aria-label="Try *247# on a basic phone">
      <div className="lcd">
        <div aria-live="polite">
          {dialling ? <p className="dial">{state.input || ' '}</p> : <p>{state.screen}</p>}
        </div>
        {!dialling && !state.end && <p className="typed" aria-label="Typed">{state.input}<i /></p>}
      </div>
      <div className="soft">
        <button type="button" onClick={() => setState(send(state))} className="call">{dialling ? 'Call' : state.end ? 'Dial again' : 'Send'}</button>
        <button type="button" onClick={() => setState(erase(state))}>Clear</button>
      </div>
      <div className="keys">
        {KEYS.map((key) => (
          <button type="button" key={key} onClick={() => setState(press(state, key))} aria-label={key}>
            {key}<small>{LETTERS[key]}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
