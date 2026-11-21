'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { NotificationItem } from '@/lib/components/notifications/notification-item.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import {
  useGetNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '@/lib/services/notifications/use-notifications.service';
import { useSessionStore } from '@/lib/stores/session.store';
import type { AppNotification } from '@/lib/types/notifications.types';
import { notificationHref } from '@/lib/utils/notification-link.utils';

/**
 * Header bell with a live unread badge (FR-37, NFR-03) and a dropdown of recent
 * notifications; opening one marks it read and goes to its listing or claim.
 */
export function NotificationsBell() {
  const user = useSessionStore((s) => s.user);
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const { data } = useGetNotifications({ limit: 6 }, { enabled: !!user });
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const unread = data?.unreadCount ?? 0;

  React.useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;

  const openNotification = (notification: AppNotification) => {
    if (!notification.isRead) markRead.mutate(notification.id);
    setOpen(false);
    router.push(notificationHref(notification, user.role));
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={`Notifications (${unread} unread)`}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-900/12 bg-white text-stone-700 transition-colors duration-150 ease-calm hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        <Bell strokeWidth={1.5} className="h-4 w-4" aria-hidden="true" />
        {unread > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-medium tabular-nums text-white ring-2 ring-white"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          role="region"
          aria-label="Recent notifications"
          className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-stone-900/8 bg-white p-2 shadow-[0_8px_24px_rgb(0_0_0/0.08)]"
        >
          <div className="flex items-center justify-between px-2 pb-2">
            <p className="text-sm font-medium text-stone-900">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => markAll.mutate()}
                className="text-xs font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900"
              >
                Mark all as read
              </button>
            )}
          </div>
          {data && data.items.length > 0 ? (
            <ul className="max-h-96 space-y-1 overflow-y-auto">
              {data.items.map((notification) => (
                <li key={notification.id}>
                  <NotificationItem notification={notification} onOpen={openNotification} compact />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-2 py-6 text-center text-sm text-stone-500">No new notifications</p>
          )}
          <Link
            href={ROUTES.NOTIFICATIONS}
            onClick={() => setOpen(false)}
            className="mt-2 block rounded-lg px-2 py-2 text-center text-sm font-medium text-stone-900 transition-colors duration-150 ease-calm hover:bg-stone-100"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
