import React from 'react';

const MEMBERS = [
  { name: 'Nyandeng', role: 'Owner', note: 'Manages the wallet' },
  { name: 'Achol', role: 'Can spend', used: 15000, limit: 50000 },
  { name: 'Deng', role: 'Can spend', used: 18000, limit: 20000 },
  { name: 'Grandmother Abuk', role: 'Can view', note: 'Sees the balance and payments' },
];

export function FamilyLimits() {
  return (
    <figure className="family">
      <figcaption>
        <span>Family wallet</span>
        <strong>186,000.00 <small>SSP</small></strong>
      </figcaption>
      <ul>
        {MEMBERS.map(({ name, role, note, used, limit }) => (
          <li key={name}>
            <b>{name}</b><span className="role">{role}</span>
            {limit ? (
              <>
                <span className="track"><i style={{ width: `${(used / limit) * 100}%` }} /></span>
                <span className="note">{used.toLocaleString('en-US')} of {limit.toLocaleString('en-US')} SSP spent today</span>
              </>
            ) : <span className="note">{note}</span>}
          </li>
        ))}
      </ul>
    </figure>
  );
}
