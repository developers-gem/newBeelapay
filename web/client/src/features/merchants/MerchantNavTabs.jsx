import React from 'react';
import { NavLink } from 'react-router-dom';

const TABS = [
  { to: '/merchant', label: 'Dashboard', end: true },
  { to: '/merchant/profile', label: 'Business profile' },
  { to: '/merchant/payment-requests', label: 'QR payment requests' },
  { to: '/merchant/transactions', label: 'Transactions' },
  { to: '/merchant/settlement', label: 'Settlement' },
  { to: '/merchant/reports', label: 'Reports' },
  { to: '/merchant/settings', label: 'Merchant settings' },
];

/** Secondary in-page tab strip shared by every merchant screen, so the 7 split-out pages still read as one connected "Merchant portal" section. */
export function MerchantNavTabs() {
  return (
    <nav aria-label="Merchant sections" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-b border-ink-100 text-sm">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) => `-mb-px border-b-2 pb-2 font-medium ${isActive ? 'border-brand-500 text-brand-700' : 'border-transparent text-ink-500 hover:text-ink-900'}`}
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}

export default MerchantNavTabs;
