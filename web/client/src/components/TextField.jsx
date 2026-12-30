import React from 'react';

/**
 * Accessible labeled text input with inline validation error text.
 * `register` is expected to be react-hook-form's register(name) spread.
 */
export function TextField({ label, name, register, error, type = 'text', ...rest }) {
  const fieldId = `field-${name}`;
  const errorId = `${fieldId}-error`;

  return (
    <div>
      <label htmlFor={fieldId} className="mb-1.5 block text-sm font-medium text-ink-700">
        {label}
      </label>
      <input
        id={fieldId}
        type={type}
        className={`input-field ${error ? 'input-field-error' : ''}`}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? errorId : undefined}
        {...register(name)}
        {...rest}
      />
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-sm text-danger">
          {error.message}
        </p>
      )}
    </div>
  );
}

export default TextField;
