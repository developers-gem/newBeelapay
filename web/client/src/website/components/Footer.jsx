import React from 'react';
import { Link } from 'react-router-dom';
import logo from '@beelapay/shared/brand/logo-full-white.svg';
import { site } from '../site.js';
import { StoreBadges } from './StoreBadges.jsx';

const COLUMNS = [
  ['Accounts', [['/personal', 'Personal'], ['/family', 'Family'], ['/anaya', 'Anaya'], ['/business', 'Business'], ['/card', 'BeelaPay Cards'], ['/phone-app', 'The app'], ['/any-phone', 'Any phone (*247#)']]],
  ['Good to know', [['/fees', 'Fees and rates'], ['/security', 'Security'], ['/help', 'Help']]],
  ['Company', [['/about', 'About'], ['/about#vision', 'Our vision'], ['/contact', 'Contact'], ['/privacy', 'Privacy'], ['/terms', 'Terms']]],
];

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-brand">
          <img src={logo} alt="BeelaPay. We Pay 24/7" width="250" height="100" />
          <p>Beyond Borders. Beyond Payments. Powering Africa.</p>
          <StoreBadges />
          {site.supportPhone && <a href={`tel:${site.supportPhone.replace(/[^+\d]/g, '')}`}>{site.supportPhone}</a>}
          {site.supportEmail && <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>}
        </div>
        {COLUMNS.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            {links.map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}
          </nav>
        ))}
        <p className="legal">
          © {new Date().getFullYear()} Beela Group.
          {!site.launched && ' BeelaPay is preparing to open in South Sudan and does not yet hold customer money. Services depend on regulatory approval.'}
          {' '}Names and amounts in pictures are samples.
        </p>
      </div>
    </footer>
  );
}
