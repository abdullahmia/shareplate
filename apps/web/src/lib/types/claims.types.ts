import type { ClaimStatus, DietaryTag, ListingStatus, PaginationMeta } from '@shareplate/common';
import type { LocalizedRef, ProfileStats } from './listings.types';

export interface Claim {
  id: string;
  status: ClaimStatus;
  quantity: number;
  collectorName: string | null;
  collectorPhone: string | null;
  estimatedArrivalAt: string | null;
  noteToDonor: string | null;
  reason: string | null;
  acceptedAt: string | null;
  collectedAt: string | null;
  closedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  recipientId: string;
  organization: { id: string; name: string; verified: boolean; stats?: ProfileStats };
  listing: {
    id: string;
    title: string;
    status: ListingStatus;
    quantity: number;
    remainingQuantity: number;
    photo: string | null;
    pickupWindowStart: string;
    pickupWindowEnd: string;
    expiresAt: string;
    donorId: string;
    donorName: string;
    unit: LocalizedRef & { code: string };
    area: LocalizedRef;
  };
}

/** `GET /claims/:id/handover-details` (FR-29, FR-34, FR-35). */
export interface HandoverDetails {
  claim: Claim;
  viewerRole: 'donor' | 'recipient';
  pickup: {
    exactAddress: string;
    lat: number;
    lng: number;
    pickupInstructions: string | null;
    contactPhone: string;
  } | null;
  /** Only for the Recipient, and only while the claim is accepted. */
  handoverCode: string | null;
  handover: { usedAt: string | null; attemptsRemaining: number; locked: boolean };
  rating: {
    canRate: boolean;
    viewerRating: { score: number; comment: string | null; createdAt: string } | null;
  };
}

export interface Rating {
  id: string;
  claimId: string;
  raterId: string;
  ratedUserId: string;
  score: number;
  comment: string | null;
  createdAt: string;
}

export interface MyClaimsResponse {
  items: Claim[];
  statusCounts: Record<ClaimStatus, number>;
  meta: PaginationMeta;
}

export interface SearchAlert {
  id: string;
  name: string;
  categoryIds: string[];
  dietaryTags: DietaryTag[];
  minQuantity: number | null;
  maxDistanceKm: number;
  center: { lat: number; lng: number } | null;
  isActive: boolean;
  createdAt: string;
}
