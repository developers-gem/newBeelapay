import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { hasRole, homeFor, isStaff, isStaffOnly, isSuperAdmin } from '../features/admin/staffRoles.js';
import logoWhite from '@beelapay/shared/brand/logo-white.svg';
import { DEMO } from '../demo/demoMode.js';
import { demoMenu } from '../demo/menu.js';
import { NetworkStatusBanner } from './NetworkStatusBanner.jsx';

const FINANCE_VIEWER_ROLES = ['finance_operator', 'finance_approver', 'compliance', 'admin', 'super_admin'];
const KYC_REVIEWER_ROLES = ['compliance', 'admin', 'super_admin'];
const CARD_VIEWER_ROLES = ['finance_operator', 'finance_approver', 'compliance', 'support', 'admin', 'super_admin'];
const ENQUIRY_ROLES = ['support', 'admin', 'super_admin'];
const AUDIT_VIEWER_ROLES = ['compliance', 'admin', 'super_admin'];

const links = (list = []) => list.map(([to, label]) => ({ to, label }));

/**
 * Navigation structure (Phase I brief: "Professional navigation.
 * Responsive sidebar. Mobile navigation."). Grouped into sections so a
 * long, flat link list doesn't become unscannable now that the brief's
 * full customer/merchant/admin screen set exists. Rendered identically by
 * the desktop sidebar and the mobile drawer below — one source of truth
 * for what the person can reach, just two presentations of it.
 */
function buildNavSections(user) {
  const has = (list) => hasRole(user, list);
  const isFinanceViewer = has(FINANCE_VIEWER_ROLES);
  const isKycReviewer = has(KYC_REVIEWER_ROLES);
  const isAuditViewer = has(AUDIT_VIEWER_ROLES);

  const ownSections = [
    {
      label: 'My account',
      items: [
        { to: '/', label: 'Dashboard', end: true },
        { to: '/wallet', label: 'Wallets' },
        { to: '/cards', label: 'Cards' },
        { to: '/anaya', label: 'Anaya' },
        { to: '/payments', label: 'Transfers' },
        { to: '/beneficiaries', label: 'Beneficiaries' },
        { to: '/transactions', label: 'Transaction history' },
        { to: '/family', label: 'Family accounts' },
        { to: '/fx', label: 'Currency exchange' },
        { to: '/pay', label: 'QR payments' },
        { to: '/notifications', label: 'Notifications' },
        { to: '/profile', label: 'Profile & security' },
        { to: '/kyc', label: 'Identity verification' },
      ],
    },
    {
      label: 'Merchant',
      items: [
        { to: '/merchant', label: 'Merchant dashboard', end: true },
        { to: '/merchant/profile', label: 'Business profile' },
        { to: '/merchant/payment-requests', label: 'QR payment requests' },
        { to: '/merchant/transactions', label: 'Transactions' },
        { to: '/merchant/settlement', label: 'Settlement' },
        { to: '/merchant/reports', label: 'Reports' },
        { to: '/merchant/settings', label: 'Merchant settings' },
      ],
    },
  ];

  if (demoMenu) {
    ownSections[1].items.push(...links(demoMenu.merchant));
    ownSections.splice(1, 0, { label: 'More with BeelaPay', items: links(demoMenu.customer) });
  }

  if (!isStaff(user)) return ownSections;

  const canOpenDashboard = homeFor(user) === '/admin/dashboard';
  const adminItems = [
    canOpenDashboard && { to: '/admin/dashboard', label: 'Overview' },
    canOpenDashboard && { to: '/admin/customers', label: 'All users' },
    isSuperAdmin(user) && { to: '/admin/staff', label: 'Staff' },
    isAuditViewer && { to: '/admin/audit-logs', label: 'Activity' },
    isKycReviewer && { to: '/admin/kyc', label: 'Identity checks' },
    { to: '/admin/merchants', label: 'Shops' },
    isFinanceViewer && { to: '/admin/payments', label: 'Transactions' },
    { to: '/admin/approvals', label: 'Approvals' },
    canOpenDashboard && { to: '/admin/risk-alerts', label: 'Risk alerts' },
    has(CARD_VIEWER_ROLES) && { to: '/admin/cards', label: 'Cards' },
    has(ENQUIRY_ROLES) && { to: '/admin/enquiries', label: 'Website enquiries' },
    isFinanceViewer && { to: '/admin/ledger', label: 'Ledger' },
    isFinanceViewer && { to: '/admin/reconciliation', label: 'Reconciliation' },
    isFinanceViewer && { to: '/admin/system-config', label: 'Prices and settings' },
  ].filter(Boolean);
  const administration = [{ label: 'Administration', items: adminItems }];
  // The CMS and the wider plan are for people who run the whole platform.
  if (demoMenu && has(['admin', 'super_admin'])) administration.push(...demoMenu.admin.map(({ label, items }) => ({ label, items: links(items) })));

  // Someone who only works here has no wallets or shop of their own to show.
  return isStaffOnly(user)
    ? [...administration, { label: 'You', items: [{ to: '/profile', label: 'Profile & security' }] }]
    : [...administration, ...ownSections];
}

function Logo() {
  return (
    <img src={logoWhite} alt="BeelaPay" className="h-8 w-auto" />
  );
}

function Avatar({ name }) {
  const initials = (name || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '•';
  return (
    <span
      className="flex h-8 w-8 items-center justify-center rounded-pill bg-brand-800 text-xs font-semibold text-mint ring-1 ring-inset ring-brand-700"
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

const BOTTOM_NAV_ICONS = {
  home: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 11.5 12 4l8 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 10v9a1 1 0 0 0 1 1h3v-5h4v5h3a1 1 0 0 0 1-1v-9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  wallet: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="6" width="18" height="13" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3 10h18M15 14.5h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  transfer: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 7h12l-3.5-3.5M17 17H5l3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  history: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3 5v4h4M12 8v4l3 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  people: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 20a7 7 0 0 1 14 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  more: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="5" cy="12" r="1.6" fill="currentColor" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <circle cx="19" cy="12" r="1.6" fill="currentColor" />
    </svg>
  ),
};

const BOTTOM_NAV_ITEMS = [
  { to: '/', label: 'Home', end: true, icon: 'home' },
  { to: '/wallet', label: 'Wallets', icon: 'wallet' },
  { to: '/payments', label: 'Transfer', icon: 'transfer' },
  { to: '/transactions', label: 'History', icon: 'history' },
];

/**
 * Modern bottom tab bar, shown only below the `lg` breakpoint (redesign
 * brief: "Modern bottom navigation on mobile"). The desktop sidebar/mobile
 * drawer above remains the complete navigation surface (every route,
 * including merchant/admin); this bar surfaces the four most-used customer
 * destinations plus a "More" tab that opens the same drawer, rather than
 * duplicating the whole nav tree in a second, incompatible structure.
 */
function BottomNav({ onOpenMore, staffOnly, sections }) {
  // Staff get the first links of their own menu instead of a customer's.
  const items = staffOnly ? sections[0].items.slice(0, 2).map((item, i) => ({ ...item, icon: ['home', 'people'][i] })) : BOTTOM_NAV_ITEMS;
  return (
    <nav className="bottom-nav" aria-label="Primary (mobile)">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className="bottom-nav-item"
        >
          {BOTTOM_NAV_ICONS[item.icon]}
          {item.label}
        </NavLink>
      ))}
      <button type="button" className="bottom-nav-item" onClick={onOpenMore} aria-label="More navigation options">
        {BOTTOM_NAV_ICONS.more}
        More
      </button>
    </nav>
  );
}

function SidebarNav({ sections, onNavigate }) {
  return (
    <nav aria-label="Primary" className="flex h-full flex-col gap-6 overflow-y-auto px-4 py-6">
      {sections.map((section) => (
        <div key={section.label}>
          <p className="px-2 text-xs font-semibold uppercase tracking-wide text-ink-300">{section.label}</p>
          <ul className="mt-2 flex flex-col gap-0.5">
            {section.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `block rounded-md px-2 py-1.5 text-sm font-medium transition ${
                      isActive ? 'bg-brand-800 text-mint' : 'text-ink-300 hover:bg-brand-800 hover:text-white'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ children }) {
  const { user, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const sections = buildNavSections(user);

  // Close the mobile drawer on Escape, and lock background scroll while open.
  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileNavOpen]);

  return (
    <div className="min-h-screen bg-surface-50">
      <NetworkStatusBanner />

      <header className="sticky top-0 z-30 bg-brand-950 text-white">
        <div className="flex items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-md p-1.5 text-ink-300 hover:bg-brand-800 hover:text-white lg:hidden"
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
            <Logo />
          </div>
          <div className="flex items-center gap-3">
            {DEMO && <span className="hidden rounded-pill bg-mint px-3 py-1 text-xs font-semibold text-brand-900 md:inline">Demo, sample data</span>}
            {user && <span className="hidden text-sm text-ink-300 sm:inline">{user.legalName}</span>}
            {user && <Avatar name={user.legalName} />}
            {user && (
              <button onClick={logout} className="text-sm font-medium text-ink-300 transition hover:text-white">
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl">
        {/* Desktop sidebar — persistent, scrollable, never overlays content. */}
        <aside className="sticky top-[65px] hidden h-[calc(100vh-65px)] w-64 shrink-0 border-r border-brand-800 bg-brand-950 lg:block">
          <SidebarNav sections={sections} />
        </aside>

        {/* Mobile drawer — slides over content, dismissed by backdrop click, the close button, or Escape. */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-brand-950/60" onClick={() => setMobileNavOpen(false)} aria-hidden="true" />
            <div role="dialog" aria-modal="true" aria-label="Navigation menu" className="relative flex h-full w-72 max-w-[85vw] flex-col bg-brand-950">
              <div className="flex items-center justify-between px-4 py-4">
                <Logo />
                <button
                  type="button"
                  className="rounded-md p-1.5 text-ink-300 hover:bg-brand-800 hover:text-white"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileNavOpen(false)}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
              <SidebarNav sections={sections} onNavigate={() => setMobileNavOpen(false)} />
            </div>
          </div>
        )}

        <main className="min-w-0 flex-1 px-4 py-8 pb-24 sm:px-6 lg:px-8 lg:pb-8">{children}</main>
      </div>

      <BottomNav onOpenMore={() => setMobileNavOpen(true)} staffOnly={isStaffOnly(user)} sections={sections} />
    </div>
  );
}

export default AppShell;
