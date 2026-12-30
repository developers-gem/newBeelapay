import React from 'react';
import logoWhite from '@beelapay/shared/brand/logo-full-white.svg';

const POINTS = [
  'Pounds and dollars in one place',
  'One wallet for the family, with a limit for each person',
  'Your PIN on every payment',
];

/**
 * Shared premium split-screen layout for onboarding/auth screens (redesign
 * brief: "Onboarding", "Authentication and KYC"). A dark hero panel on
 * larger screens establishes the brand feel before the form; on small
 * screens it collapses to a compact header strip so the form is reached
 * immediately. Purely presentational — every form's fields, validation and
 * submit handler are passed in as `children` unchanged.
 */
export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface-50 lg:flex-row">
      <div className="relative flex shrink-0 flex-col justify-between overflow-hidden bg-hero px-6 py-8 text-white lg:w-[42%] lg:px-12 lg:py-16">
        <img src={logoWhite} alt="BeelaPay. We Pay 24/7" className="h-20 w-auto self-start lg:h-32" />

        <div className="mt-10 hidden lg:block">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            One wallet for the whole family
          </h2>
          <ul className="mt-8 flex flex-col gap-4">
            {POINTS.map((point) => (
              <li key={point} className="flex items-start gap-3 text-sm text-white/80">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-pill bg-white/10 text-mint" aria-hidden="true">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                    <path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <p className="hidden text-xs text-white/70 lg:block">© {new Date().getFullYear()} BeelaPay Africa</p>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6 lg:px-12">
        <div className="w-full max-w-md animate-fade-in">
          <div className="card">
            <h1 className="text-2xl font-semibold text-brand-900">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-ink-500">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-4">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

export default AuthLayout;
