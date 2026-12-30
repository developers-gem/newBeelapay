import { Home } from './pages/Home.jsx';
import { Personal } from './pages/Personal.jsx';
import { Family } from './pages/Family.jsx';
import { Anaya } from './pages/Anaya.jsx';
import { Business } from './pages/Business.jsx';
import { Card } from './pages/Card.jsx';
import { PhoneApp } from './pages/PhoneApp.jsx';
import { AnyPhone } from './pages/AnyPhone.jsx';
import { Fees } from './pages/Fees.jsx';
import { Security } from './pages/Security.jsx';
import { Help } from './pages/Help.jsx';
import { About } from './pages/About.jsx';
import { Contact } from './pages/Contact.jsx';
import { Privacy } from './pages/Privacy.jsx';
import { Terms } from './pages/Terms.jsx';
import { NotFound } from './pages/NotFound.jsx';

/** Every page, with its search and link-preview text. The prerenderer and the sitemap read this list too. */
export const pages = [
  { path: '/', Component: Home, title: 'BeelaPay: one wallet for the whole family', description: 'Hold South Sudanese pounds and US dollars, share money with your family within limits you set, and pay from an app or by dialling *247#.' },
  { path: '/personal', Component: Personal, title: 'Personal accounts | BeelaPay', description: 'Send money, hold SSP and USD, exchange between them and pay shops by QR code.' },
  { path: '/family', Component: Family, title: 'Family accounts | BeelaPay', description: 'Share one wallet with your family. You choose who can spend from it and how much they can spend each day and month.' },
  { path: '/anaya', Component: Anaya, title: 'Anaya: savings for a child’s future | BeelaPay', description: 'Put a little aside every month for a child. Automatic saving, interest, no fees, and only you can take the money out.' },
  { path: '/business', Component: Business, title: 'Business accounts | BeelaPay', description: 'Take payments by QR code or payment reference, see each sale as it is paid, and follow your settlement balance.' },
  { path: '/card', Component: Card, title: 'BeelaPay Cards: Anaya, Personal, Entrepreneurs and Family', description: 'Four planned cards: Anaya for a child’s future, Personal for you, Entrepreneurs for your business and Family for your household. Join the card list.' },
  { path: '/phone-app', Component: PhoneApp, title: 'The BeelaPay app: see every screen and try it', description: 'Try the BeelaPay app in your browser with sample data: wallets, family money, savings, bills, shops and agents.' },
  { path: '/any-phone', Component: AnyPhone, title: 'BeelaPay on any phone: *247#', description: 'No smartphone or data needed. Check your balance, send money and pay shops from a basic phone.' },
  { path: '/fees', Component: Fees, title: 'Fees and exchange rates | BeelaPay', description: '€1.50 with your first successful payment, then no BeelaPay fee to send and pay. See every price in one place.' },
  { path: '/security', Component: Security, title: 'Security | BeelaPay', description: 'How your PIN, spending limits, wallet freeze and device controls protect your money on BeelaPay.' },
  { path: '/help', Component: Help, title: 'Help | BeelaPay', description: 'Answers about opening an account, sending money, family wallets, *247# and business payments.' },
  { path: '/about', Component: About, title: 'About BeelaPay', description: 'BeelaPay is building everyday money tools for families and businesses, starting in South Sudan.' },
  { path: '/contact', Component: Contact, title: 'Contact BeelaPay', description: 'Ask for early access, set up your business, or get help.' },
  { path: '/privacy', Component: Privacy, title: 'Privacy | BeelaPay', description: 'What information BeelaPay collects and why.', noindex: true },
  { path: '/terms', Component: Terms, title: 'Terms | BeelaPay', description: 'Terms for using BeelaPay.', noindex: true },
];

export const NOT_FOUND = { path: '/404', Component: NotFound, title: 'Page not found | BeelaPay', description: 'This page does not exist.', noindex: true };
