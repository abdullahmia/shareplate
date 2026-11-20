import type {
  ClaimStatus,
  DietaryTag,
  ListingStatus,
  MyListingTab,
  PaginationMeta,
} from '@shareplate/common';

export interface LocalizedRef {
  id: string;
  nameEn: string;
  nameBn: string;
}

/** A user's track record on public profiles, cards and claims (FR-47). */
export interface ProfileStats {
  averageRating: number | null;
  ratingCount: number;
  completedHandovers: number;
}

export interface ListingBase {
  id: string;
  donorName: string;
  donorVerified: boolean;
  donorStats?: ProfileStats;
  title: string;
  description: string | null;
  category: LocalizedRef;
  quantity: number;
  remainingQuantity: number;
  unit: LocalizedRef & { code: string };
  dietaryTags: DietaryTag[];
  allergens: (LocalizedRef & { slug: string })[];
  storageNotes: string;
  preparedAt: string;
  expiresAt: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  autoAcceptFirstClaim: boolean;
  area: LocalizedRef;
  approxLocation: { lat: number; lng: number };
  photos: string[];
  status: ListingStatus;
  templateSourceId: string | null;
  recurringScheduleId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListingSummary extends ListingBase {
  distanceKm: number | null;
}

export interface DiscoverListingsResponse {
  items: ListingSummary[];
  meta: PaginationMeta;
}

export interface ListingPrivateLocation {
  exactAddress: string;
  lat: number;
  lng: number;
  pickupInstructions: string | null;
  contactPhone: string;
}

export interface ListingDetail extends ListingBase {
  donorId: string;
  /** Only for the donor, admins and Recipients with an accepted claim (FR-17). */
  privateLocation: ListingPrivateLocation | null;
  claimSummary: {
    pendingClaims: number;
    acceptedClaims: number;
    completedClaims: number;
    acceptedQuantity: number;
  } | null;
  viewer: { isOwner: boolean; canManage: boolean };
  /** The viewing Recipient's latest claim on this listing, if any (FR-24). */
  viewerClaim: { id: string; status: ClaimStatus; quantity: number } | null;
}

export interface MyListingItem extends ListingBase {
  donorId: string;
  pendingClaims: number;
  acceptedClaims: number;
}

export interface MyListingsResponse {
  items: MyListingItem[];
  tabCounts: Record<MyListingTab, number>;
  meta: PaginationMeta;
}

/** Pre-filled create payload for repeating a past listing (FR-20). */
export interface ListingTemplate {
  templateSourceId: string;
  title: string;
  description?: string;
  categoryId: string;
  quantity: number;
  unitId: string;
  dietaryTags: DietaryTag[];
  allergenTags: string[];
  storageNotes: string;
  photos: string[];
  preparedAt: string;
  expiresAt: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  autoAcceptFirstClaim: boolean;
  areaId: string;
  exactAddress: string;
  lat: number;
  lng: number;
  pickupInstructions?: string;
  contactPhone: string;
}

export interface ReferenceData {
  categories: (LocalizedRef & { slug: string; icon: string | null })[];
  allergenTags: (LocalizedRef & { slug: string })[];
  units: (LocalizedRef & { code: string })[];
  areas: (LocalizedRef & { slug: string; city: string; lat: number; lng: number })[];
}

export interface UploadedListingPhoto {
  url: string;
  path: string;
}
