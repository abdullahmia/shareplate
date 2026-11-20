import type { ClaimStatus, DietaryTag, ListingStatus, MyListingTab } from '@shareplate/common';

export const DIETARY_TAG_OPTIONS: { value: DietaryTag; labelEn: string; labelBn: string }[] = [
  { value: 'halal', labelEn: 'Halal', labelBn: 'হালাল' },
  { value: 'vegetarian', labelEn: 'Vegetarian', labelBn: 'নিরামিষ' },
  { value: 'vegan', labelEn: 'Vegan', labelBn: 'ভেগান' },
  { value: 'dairy-free', labelEn: 'Dairy-Free', labelBn: 'দুগ্ধমুক্ত' },
];

export const DEFAULT_DISCOVERY_RADIUS_KM = 10;

export const LISTING_STATUS_LABELS: Record<
  ListingStatus,
  { label: string; variant: 'default' | 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  listed: { label: 'Active', variant: 'success' },
  paused: { label: 'Paused', variant: 'warning' },
  fully_claimed: { label: 'Fully claimed', variant: 'default' },
  expired: { label: 'Expired', variant: 'neutral' },
  cancelled: { label: 'Cancelled', variant: 'danger' },
  closed: { label: 'Completed', variant: 'neutral' },
};

export const MY_LISTING_TAB_OPTIONS: { value: Exclude<MyListingTab, 'all'>; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'inactive', label: 'Expired / Cancelled' },
];

/** Shown at listing creation; the Donor must confirm them before publishing (NFR-22). */
export const FOOD_SAFETY_GUIDELINES = [
  'The food has not been opened, partly eaten or served from a guest’s plate.',
  'There is no visible spoilage, bad smell, mould or damaged packaging.',
  'Hot food has been kept hot (above 60°C) or cooled and refrigerated quickly.',
  'Chilled food has been kept refrigerated (below 5°C) until pickup.',
  'The prepared-at and expiry times are accurate to the best of my knowledge.',
  'Allergens and dietary tags are listed as accurately as I can.',
];

export const LISTING_WIZARD_STEPS = ['Food Details', 'Safety & Timing', 'Pickup & Publish'] as const;

export const CLAIM_STATUS_LABELS: Record<
  ClaimStatus,
  { label: string; variant: 'default' | 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  claimed: { label: 'Awaiting donor', variant: 'warning' },
  accepted: { label: 'Accepted', variant: 'success' },
  declined: { label: 'Declined', variant: 'danger' },
  collected: { label: 'Collected', variant: 'default' },
  closed: { label: 'Completed', variant: 'neutral' },
  cancelled: { label: 'Cancelled', variant: 'neutral' },
  expired: { label: 'Expired', variant: 'neutral' },
};

export const MY_CLAIM_TABS: { value: string; label: string; statuses: ClaimStatus[] }[] = [
  { value: 'open', label: 'Open', statuses: ['claimed', 'accepted'] },
  { value: 'completed', label: 'Completed', statuses: ['collected', 'closed'] },
  { value: 'ended', label: 'Declined / Cancelled', statuses: ['declined', 'cancelled', 'expired'] },
];

export const DISCOVERY_RADIUS_OPTIONS_KM = [1, 2, 5, 10, 15, 25] as const;
