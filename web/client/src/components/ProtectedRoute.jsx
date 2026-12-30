import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';

export function ProtectedRoute({ children }) {
  const { user, initializing } = useAuth();
  const location = useLocation();

  if (initializing) return null; // could render a splash/skeleton
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;

  return children;
}

export default ProtectedRoute;
