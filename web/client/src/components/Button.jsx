import React, { forwardRef } from 'react';

const VARIANT_CLASS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
};

const SIZE_CLASS = {
  sm: 'text-xs !px-3 !py-1.5',
  md: '',
  lg: 'text-base !px-6 !py-3.5',
};

/**
 * Shared button. `variant`/`loading` keep their original meaning and
 * default (used across every existing call site and this component's own
 * tests); `size` and `fullWidth` are additive, redesign-phase props with
 * safe defaults that change nothing for existing callers.
 */
export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading = false, fullWidth = false, className, children, ...rest },
  ref,
) {
  const base = VARIANT_CLASS[variant] || VARIANT_CLASS.primary;
  const sizeClass = SIZE_CLASS[size] || '';
  const widthClass = fullWidth ? 'w-full' : '';
  const classes = [base, sizeClass, widthClass, className].filter(Boolean).join(' ');

  return (
    <button ref={ref} className={classes} disabled={loading || rest.disabled} {...rest}>
      {loading ? (
        <span className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/30 border-t-current" aria-hidden="true" />
          Please wait…
        </span>
      ) : (
        children
      )}
    </button>
  );
});

export default Button;
