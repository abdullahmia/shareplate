'use client';

import type { NotificationEventType } from '@shareplate/common';
import {
  AlarmClock,
  Bell,
  CheckCircle2,
  MessageSquare,
  PackageCheck,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { useUiStore } from '@/lib/stores/ui.store';
import type { AppNotification } from '@/lib/types/notifications.types';
import { cn } from '@/lib/utils/cn.utils';
import { formatRelativeToNow } from '@/lib/utils/date.utils';

const ICONS: Partial<Record<NotificationEventType, React.ComponentType<{ className?: string }>>> = {
  claim_accepted: CheckCircle2,
  claim_received: PackageCheck,
  claim_declined: XCircle,
  claim_cancelled: XCircle,
  pickup_reminder_1h: AlarmClock,
  handover_completed: CheckCircle2,
  new_message: MessageSquare,
  search_alert_match: Search,
  verification_decision: ShieldCheck,
};

/** One notification in the user's language (FR-37); unread ones are highlighted. */
export function NotificationItem({
  notification,
  onOpen,
  compact = false,
}: {
  notification: AppNotification;
  onOpen: (notification: AppNotification) => void;
  compact?: boolean;
}) {
  const locale = useUiStore((s) => s.locale);
  const Icon = ICONS[notification.eventType] ?? Bell;
  const title = locale === 'bn' ? notification.titleBn : notification.titleEn;
  const body = locale === 'bn' ? notification.bodyBn : notification.bodyEn;

  return (
    <button
      type="button"
      onClick={() => onOpen(notification)}
      className={cn(
        'flex w-full items-start gap-3 rounded-lg px-3 text-left transition-colors hover:bg-stone-50',
        compact ? 'py-2' : 'py-3',
        !notification.isRead && 'bg-emerald-50/60',
      )}
    >
      <Icon strokeWidth={1.5} className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className={cn('text-sm text-stone-900', !notification.isRead && 'font-medium')}>{title}</span>
          <span className="shrink-0 text-xs text-stone-500">{formatRelativeToNow(notification.sentAt)}</span>
        </span>
        <span className={cn('block text-xs text-stone-600', compact && 'line-clamp-2')}>{body}</span>
      </span>
      {!notification.isRead && (
        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-600">
          <span className="sr-only">Unread</span>
        </span>
      )}
    </button>
  );
}
