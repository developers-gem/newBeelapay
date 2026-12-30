import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { App } from './App.jsx';

export { pages, NOT_FOUND } from './routes.jsx';
export { site } from './site.js';

export function render(path) {
  return renderToString(
    <React.StrictMode>
      <StaticRouter location={path}>
        <App />
      </StaticRouter>
    </React.StrictMode>,
  );
}
