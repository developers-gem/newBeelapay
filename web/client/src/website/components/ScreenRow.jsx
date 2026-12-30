import React from 'react';
import { picture } from './screens.js';

/** App screens side by side. The row scrolls sideways where they do not all fit. */
export function ScreenRow({ names }) {
  return (
    <ul className="screen-row" tabIndex={0} aria-label="App screens">
      {names.map(picture).map(({ name, label, src }) => (
        <li key={name}>
          <img src={src} alt="" width="585" height="1200" loading="lazy" />
          <p>{label}</p>
        </li>
      ))}
    </ul>
  );
}
