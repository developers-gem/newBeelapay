import React from 'react';
import { STAFF_ROLES } from './staffRoles.js';

/** Tick boxes for the staff roles, each with what it allows. Keeps the order of STAFF_ROLES. */
export function RolePicker({ value, onChange }) {
  const toggle = (id) => onChange(STAFF_ROLES.map((r) => r.id).filter((r) => (r === id ? !value.includes(r) : value.includes(r))));
  return (
    <fieldset className="mt-4">
      <legend className="text-sm font-medium text-ink-700">Staff roles</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {STAFF_ROLES.map((role) => (
          <label key={role.id} className="flex items-start gap-3 rounded-md border border-ink-100 p-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-ink-300 text-brand-700 focus:ring-brand-500" checked={value.includes(role.id)} onChange={() => toggle(role.id)} />
            <span>
              <span className="block font-medium text-ink-900">{role.label}</span>
              <span className="block text-ink-500">{role.description}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default RolePicker;
