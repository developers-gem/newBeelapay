import React from 'react';
import { Link } from 'react-router-dom';

export function NoMerchantYet() {
  return (
    <div className="card mt-6 max-w-lg">
      <p className="text-sm text-ink-700">You don&apos;t have a merchant account yet.</p>
      <Link to="/merchant" className="mt-2 inline-block text-sm font-medium text-brand-700">
        Register as a merchant →
      </Link>
    </div>
  );
}

export default NoMerchantYet;
