import type { ClaimStatus, DietaryTag, ListingStatus, MyListingTab } from '@shareplate/common';

export const DIETARY_TAG_OPTIONS: { value: DietaryTag; labelEn: string; labelBn: string }[] = [
  { value: 'halal', labelEn: 'Halal', labelBn: 'হালাল' },
  { value: 'vegetarian', labelEn: 'Vegetarian', labelBn: 'নিরামিষ' },
  { value: 'vegan', labelEn: 'Vegan', labelBn: 'ভেগান' },
  { value: 'dairy-free', labelEn: 'Dairy-Free', labelBn: 'দুগ্ধমুক্ত' },
];

export const DEFAULT_DISCOVERY_RADIUS_KM = 10;

type StatusBadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'neutral';

/** Badge colour per listing status; labels live in the dictionaries (`status.listing`, UI-5). */
export const LISTING_STATUS_VARIANTS: Record<ListingStatus, StatusBadgeVariant> = {
  listed: 'success',
  paused: 'warning',
  fully_claimed: 'default',
  expired: 'neutral',
  cancelled: 'danger',
  closed: 'neutral',
};

export const MY_LISTING_TAB_OPTIONS: { value: Exclude<MyListingTab, 'all'>; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'inactive', label: 'Expired / Cancelled' },
];

export const LISTING_WIZARD_STEPS = ['Food details', 'Safety & timing', 'Pickup & publish'] as const;

/** Badge colour per claim status; labels live in the dictionaries (`status.claim`, UI-5). */
export const CLAIM_STATUS_VARIANTS: Record<ClaimStatus, StatusBadgeVariant> = {
  claimed: 'warning',
  accepted: 'success',
  declined: 'danger',
  collected: 'default',
  closed: 'neutral',
  cancelled: 'neutral',
  expired: 'neutral',
};

export const MY_CLAIM_TABS: { value: string; label: string; statuses: ClaimStatus[] }[] = [
  { value: 'open', label: 'Open', statuses: ['claimed', 'accepted'] },
  { value: 'completed', label: 'Completed', statuses: ['collected', 'closed'] },
  { value: 'ended', label: 'Declined / Cancelled', statuses: ['declined', 'cancelled', 'expired'] },
];

export const DISCOVERY_RADIUS_OPTIONS_KM = [1, 2, 5, 10, 15, 25] as const;
