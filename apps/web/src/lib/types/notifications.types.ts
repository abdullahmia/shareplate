import type { NotificationEventType, PaginationMeta } from '@shareplate/common';

export interface AppNotification {
  id: string;
  eventType: NotificationEventType;
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  referenceType: 'listing' | 'claim' | 'organization' | 'report' | null;
  referenceId: string | null;
  channels: string[];
  isRead: boolean;
  readAt: string | null;
  sentAt: string;
}

export interface NotificationsResponse {
  items: AppNotification[];
  unreadCount: number;
  meta: PaginationMeta;
}

/** One row of the channel matrix (FR-42). */
export interface NotificationPreference {
  eventType: NotificationEventType;
  inApp: true;
  email: boolean;
  sms: boolean;
  webPush: boolean;
  smsAvailable: boolean;
}

export interface ClaimMessage {
  id: string;
  senderId: string;
  text: string;
  isRead: boolean;
  sentAt: string;
  mine: boolean;
}

export interface ClaimMessagesResponse {
  items: ClaimMessage[];
  chat:
    | { canSend: true; closesAt: string | null }
    | { canSend: false; closesAt: string | null; reason: 'not_accepted' | 'window_expired' };
  participants: {
    recipient: { id: string; name: string };
    donor: { id: string; name: string };
  };
}
