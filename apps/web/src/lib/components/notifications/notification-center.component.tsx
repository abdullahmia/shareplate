'use client';

import { Settings } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import {
  useGetNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '@/lib/services/notifications/use-notifications.service';
import { useSessionStore } from '@/lib/stores/session.store';
import type { AppNotification } from '@/lib/types/notifications.types';
import { Button } from '@/lib/ui/button.ui';
import { Tabs } from '@/lib/ui/tabs.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { notificationHref } from '@/lib/utils/notification-link.utils';
import { NotificationItem } from './notification-item.component';

const PAGE_SIZE = 20;

/** `/notifications`: every notification with All/Unread tabs and "Mark all as read" (FR-37). */
export function NotificationCenter() {
  const role = useSessionStore((s) => s.user?.role);
  const router = useRouter();
  const [tab, setTab] = React.useState<'all' | 'unread'>('all');
  const [page, setPage] = React.useState(1);
  const { data, isLoading, isError, error, refetch } = useGetNotifications({
    unreadOnly: tab === 'unread',
    page,
    limit: PAGE_SIZE,
  });
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const openNotification = (notification: AppNotification) => {
    if (!notification.isRead) markRead.mutate(notification.id);
    router.push(notificationHref(notification, role));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        subtitle="Updates on your listings, claims and pickups."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href={ROUTES.NOTIFICATION_SETTINGS}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              Settings
            </Link>
            <Button variant="outline" disabled={!data?.unreadCount || markAll.isPending} onClick={() => markAll.mutate()}>
              Mark all as read
            </Button>
          </div>
        }
      />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as 'all' | 'unread');
          setPage(1);
        }}
        tabs={[
          { value: 'all', label: 'All' },
          { value: 'unread', label: data ? `Unread (${data.unreadCount})` : 'Unread' },
        ]}
      />
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError || !data ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load notifications')} onRetry={() => void refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description="You will be notified here about claims, pickups and messages."
        />
      ) : (
        <>
          <ul aria-label="Notifications" className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white p-2">
            {data.items.map((notification) => (
              <li key={notification.id}>
                <NotificationItem notification={notification} onOpen={openNotification} />
              </li>
            ))}
          </ul>
          {data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-slate-600">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span>
                Page {data.meta.page} of {data.meta.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
