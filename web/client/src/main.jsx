import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import '@fontsource-variable/noto-sans';
import { queryClient } from './api/queryClient.js';
import { AuthProvider } from './features/auth/AuthContext.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { GlobalErrorToaster } from './components/GlobalErrorToaster.jsx';
import { UpdateNotification } from './components/UpdateNotification.jsx';
import App from './App.jsx';
import './index.css';

// The packaged prototype opens from any folder, so it cannot use real addresses:
// it keeps the current page in memory and starts at the one after the "#".
const PACKAGED = import.meta.env.VITE_PACKAGED === 'true';
const Router = PACKAGED
  ? ({ children }) => <MemoryRouter initialEntries={[window.location.hash.slice(1) || '/']}>{children}</MemoryRouter>
  : ({ children }) => <BrowserRouter basename="/app">{children}</BrowserRouter>;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ToastProvider>
      <QueryClientProvider client={queryClient}>
        <GlobalErrorToaster />
        <Router>
          <AuthProvider>
            <App />
          </AuthProvider>
        </Router>
        {!PACKAGED && <UpdateNotification />}
      </QueryClientProvider>
    </ToastProvider>
  </React.StrictMode>,
);
