import type { NotificationEventType } from '@shareplate/common';

/** Event names for the notification settings matrix (FR-42). */
export const NOTIFICATION_EVENT_LABELS: Record<
  NotificationEventType,
  { en: string; bn: string; description: string }
> = {
  claim_received: { en: 'New claim on my listing', bn: 'আমার তালিকায় নতুন দাবি', description: 'A verified organization claims your food.' },
  claim_accepted: { en: 'Claim accepted', bn: 'দাবি গৃহীত', description: 'The donor accepts your claim.' },
  claim_declined: { en: 'Claim declined', bn: 'দাবি প্রত্যাখ্যাত', description: 'A claim is declined or the food runs out.' },
  claim_cancelled: { en: 'Claim cancelled', bn: 'দাবি বাতিল', description: 'A claim is cancelled or a pickup is missed.' },
  pickup_reminder_1h: { en: '1-hour pickup reminder', bn: '১ ঘণ্টা আগে পিকআপ রিমাইন্ডার', description: 'An hour before the pickup window opens.' },
  pickup_updated: { en: 'Pickup details changed', bn: 'পিকআপের তথ্য পরিবর্তন', description: 'The collector or arrival time changes.' },
  handover_completed: { en: 'Handover completed', bn: 'হস্তান্তর সম্পন্ন', description: 'Food is handed over with the code.' },
  new_message: { en: 'New chat message', bn: 'নতুন বার্তা', description: 'The other party writes in a claim chat.' },
  listing_expired: { en: 'Listing or claim expired', bn: 'তালিকা বা দাবির মেয়াদ শেষ', description: 'Food reaches its expiry time.' },
  search_alert_match: { en: 'Search alert match', bn: 'সার্চ অ্যালার্টের মিল', description: 'New food matches a saved search.' },
  verification_decision: { en: 'Verification decision', bn: 'যাচাইয়ের সিদ্ধান্ত', description: 'Your organization is approved or needs changes.' },
  moderation_warning: { en: 'Moderation notice', bn: 'মডারেশন নোটিশ', description: 'An administrator contacts you about a report.' },
  report_resolved: { en: 'Report reviewed', bn: 'অভিযোগ পর্যালোচিত', description: 'A report you filed has been reviewed.' },
};
