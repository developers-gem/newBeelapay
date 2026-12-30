import React from 'react';
import { picture } from './screens.js';

/** A phone showing one real screen of the app. */
export function Smartphone({ screen = 'home' }) {
  const { src, label } = picture(screen);
  return (
    <div className="smartphone">
      <img src={src} alt={`The BeelaPay app. ${label}`} width="585" height="1200" />
    </div>
  );
}

/** The same phone before the live app starts. */
Smartphone.Still = function Still({ onStart }) {
  return (
    <>
      <img src={picture('home').src} alt="" width="585" height="1200" />
      <button type="button" className="button light start" onClick={onStart}>Start the app</button>
    </>
  );
};
