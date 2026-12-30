import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import logo from '@beelapay/shared/brand/logo.svg';
import { site } from '../site.js';
import { PrimaryAction } from './Action.jsx';

const LINKS = [
  ['/personal', 'Personal'],
  ['/family', 'Family'],
  ['/anaya', 'Anaya'],
  ['/business', 'Business'],
  ['/card', 'Cards'],
  ['/phone-app', 'App'],
  ['/any-phone', 'Any phone'],
  ['/fees', 'Fees'],
  ['/help', 'Help'],
];

export function Header() {
  const [open, setOpen] = useState(false);

  return (
    <header className="header">
      {!site.launched && (
        <p className="notice">
          BeelaPay has not opened yet. <Link to="/contact">Ask for early access</Link>
        </p>
      )}
      <div className="bar" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
        <Link to="/" className="logo"><img src={logo} alt="BeelaPay home" width="146" height="44" /></Link>
        <button type="button" className="menu" aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)}>
          {open ? 'Close' : 'Menu'}
        </button>
        <nav id="nav" className={open ? 'open' : ''} aria-label="Main">
          {LINKS.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          <a className="login" href={`${site.appUrl}/login`}>Log in</a>
          <PrimaryAction />
        </nav>
      </div>
    </header>
  );
}
