import React, { useState } from 'react';
import { formatCurrency } from '@beelapay/shared/format';
import { Badge } from './Badge.jsx';

const GRADIENTS = ['bg-wallet-deep', 'bg-wallet-bright'];

/**
 * Premium wallet card (redesign brief: "Premium wallet cards"). Presents a
 * single wallet the way a modern fintech app would — a brand-gradient
 * surface, the currency prominently displayed like a card network mark,
 * the balance in the shared tabular/mono figure style, and a privacy
 * toggle so a balance isn't necessarily visible over someone's shoulder.
 *
 * Purely presentational: it takes already-fetched `wallet`/`balance` data
 * and renders it. No API calls, no business logic — those stay exactly
 * where they were in the owning page.
 */
export function WalletCard({ wallet, balanceMinor, variant, footer, className = '', as: Component = 'div', ...rest }) {
  const [hidden, setHidden] = useState(false);
  const gradientClass = variant || GRADIENTS[hashIndex(wallet?.id || wallet?.currency || '0', GRADIENTS.length)];
  const display = hidden ? '••••••' : (balanceMinor == null ? '—' : formatCurrency(balanceMinor));

  return (
    <Component className={`wallet-card ${gradientClass} ${className}`} {...rest}>
      <div className="relative z-10 flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-white/70">
            {wallet?.visibility === 'shared' ? 'Family shared wallet' : wallet?.label || 'Personal wallet'}
          </p>
          <p className="mt-1 text-lg font-semibold tracking-tight">{wallet?.currency}</p>
        </div>
        {wallet?.status && (
          <Badge status={wallet.status} className="!bg-white/15 !text-white [&>span:first-child]:bg-white" />
        )}
      </div>

      <div className="relative z-10 mt-6 flex items-end justify-between gap-3">
        <p className="figure text-3xl font-semibold tracking-tight sm:text-4xl">
          {balanceMinor == null ? (
            <span className="inline-block h-8 w-28 animate-pulse rounded-md bg-white/15 align-middle" aria-label="Loading balance" />
          ) : (
            display
          )}
        </p>
        {balanceMinor != null && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setHidden((h) => !h);
            }}
            className="mb-1 shrink-0 rounded-pill p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white"
            aria-label={hidden ? 'Show balance' : 'Hide balance'}
          >
            {hidden ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
      </div>

      {footer && <div className="relative z-10 mt-4 text-sm text-white/80">{footer}</div>}
    </Component>
  );
}

function hashIndex(str, mod) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h % mod;
}

function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M9.9 5.2A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a16.3 16.3 0 0 1-3.2 4.1M6.4 6.4C3.7 8.1 2 12 2 12s3.6 7 10 7c1.3 0 2.5-.2 3.6-.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M9.9 10a3 3 0 0 0 4.1 4.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export default WalletCard;
