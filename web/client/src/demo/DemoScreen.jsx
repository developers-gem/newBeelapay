import React from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { hasRole, homeFor, isStaff } from '../features/admin/staffRoles.js';
import { useAuth } from '../features/auth/AuthContext.jsx';
import admin from './adminModules.js';
import customer from './customerModules.js';
import merchant from './merchantModules.js';
import { ModulePage } from './ModulePage.jsx';
import { ServicePage, ServicesPage } from './Services.jsx';
import { WebsitePages } from './WebsitePages.jsx';

const MODULES = { customer, merchant, admin };

/** The one way into the demo-only screens, so a normal build can leave all of them out. */
export default function DemoScreen({ kind }) {
  const { user } = useAuth();
  const { page } = useParams();
  if (kind === 'home') return <Navigate to="/" replace />; // an address that signs the customer in
  if (kind === 'services') return <ServicesPage />;
  if (kind === 'service') return <ServicePage />;
  if ((kind === 'admin' || kind === 'website') && !isStaff(user)) return <Navigate to={homeFor(user)} replace />;
  if (kind === 'website') return hasRole(user, ['admin', 'super_admin']) ? <WebsitePages /> : <Navigate to={homeFor(user)} replace />;
  const config = MODULES[kind][page];
  return config ? <ModulePage key={page} id={`${kind}/${page}`} config={config} /> : <Navigate to="/" replace />;
}
