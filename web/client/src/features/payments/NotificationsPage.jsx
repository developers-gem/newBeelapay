import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { fetchNotifications, markNotificationRead } from './payments.api.js';

/** Notifications (Phase I brief): split out of the old combined PaymentsPage into its own screen. */
export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);

  const { data: notifications, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: fetchNotifications,
    refetchInterval: 10000,
  });

  const markRead = useMutation({
    mutationFn: (id) => markNotificationRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    meta: { suppressErrorToast: true },
  });

  const rows = (notifications || []).filter((n) => !showUnreadOnly || !n.readAt);
  const unreadCount = (notifications || []).filter((n) => !n.readAt).length;

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Notifications</h1>
      <p className="mt-1 text-sm text-ink-500">
        {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}.` : 'You are all caught up.'}
      </p>

      <div className="card mt-6">
        <DataTable
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          rows={rows}
          pageSize={15}
          emptyTitle={showUnreadOnly ? 'No unread notifications' : 'No notifications yet'}
          filters={
            <label className="flex items-center gap-2 text-sm text-ink-700">
              <input type="checkbox" checked={showUnreadOnly} onChange={(e) => setShowUnreadOnly(e.target.checked)} />
              Unread only
            </label>
          }
          columns={[
            {
              key: 'title',
              header: 'Notification',
              render: (n) => (
                <div>
                  <p className={`font-medium ${n.readAt ? 'text-ink-700' : 'text-ink-900'}`}>{n.title}</p>
                  <p className="text-ink-500">{n.body}</p>
                </div>
              ),
            },
            { key: 'createdAt', header: 'Date', render: (n) => formatDateTime(n.createdAt) },
            {
              key: 'action',
              header: '',
              render: (n) =>
                n.readAt ? (
                  <span className="text-xs text-ink-400">Read</span>
                ) : (
                  <button className="text-brand-700" onClick={() => markRead.mutate(n.id)} disabled={markRead.isPending}>
                    Mark read
                  </button>
                ),
            },
          ]}
        />
      </div>
    </AppShell>
  );
}

export default NotificationsPage;
