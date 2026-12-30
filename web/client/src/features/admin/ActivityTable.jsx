import React from 'react';
import { Link } from 'react-router-dom';
import { formatDateTime } from '@beelapay/shared/format';
import { describeAction, describeActor, describeDetails } from './activity.js';
import { roleLabel } from './staffRoles.js';

function Person({ person, fallback }) {
  if (!person) return <span className="text-ink-500">{fallback}</span>;
  return (
    <Link className="font-medium text-brand-900 hover:underline" to={`/admin/customers?user=${person.id}`}>
      {person.name}
      <span className="figure block text-xs font-normal text-ink-500">{person.phone}</span>
    </Link>
  );
}

/** Who did what, to whom, when and from which address. */
export function ActivityTable({ events }) {
  if (!events.length) return <p className="py-8 text-center text-sm text-ink-500">No activity found.</p>;
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">Activity</caption>
        <thead className="text-left text-ink-500">
          <tr>
            {['When', 'Who', 'What', 'IP address'].map((h) => <th key={h} scope="col" className="pb-2 pr-4 font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {events.map((e) => {
            const details = describeDetails(e);
            const staffRoles = (e.actorRoles || []).filter((r) => r !== 'customer').map(roleLabel);
            return (
              <tr key={e.id} className="border-t border-ink-100 align-top">
                <td className="whitespace-nowrap py-2.5 pr-4 text-ink-500">{formatDateTime(e.createdAt)}</td>
                <td className="py-2.5 pr-4">
                  <Person person={e.actor} fallback={describeActor(e)} />
                  {staffRoles.length > 0 && <span className="block text-xs text-ink-500">{staffRoles.join(', ')}</span>}
                </td>
                <td className="min-w-48 py-2.5 pr-4" title={`${e.action} · ${e.entityType} ${e.entityId}`}>
                  <span className="font-medium text-brand-900">{describeAction(e.action)}</span>
                  {e.subject && e.subject.id !== e.actorId && <span className="text-ink-700">: {e.subject.name}</span>}
                  {details && <span className="block text-ink-500">{details}</span>}
                </td>
                <td className="figure py-2.5 text-xs text-ink-500">{e.ipAddress || '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default ActivityTable;
