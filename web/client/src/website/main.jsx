import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { App } from './App.jsx';

const root = document.getElementById('root');
// The packaged prototype cannot use real addresses, so it keeps the page in memory (see src/main.jsx).
const packaged = import.meta.env.VITE_PACKAGED === 'true';
const app = (
  <React.StrictMode>
    {packaged ? <MemoryRouter initialEntries={[window.location.hash.slice(1) || '/']}><App /></MemoryRouter> : <BrowserRouter><App /></BrowserRouter>}
  </React.StrictMode>
);

// Built pages arrive with their HTML in place; the dev server sends an empty root.
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
