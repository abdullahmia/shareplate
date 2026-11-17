import type { ListingStatus } from '@shareplate/common';

export interface ListingSummary {
  id: string;
  donorId: string;
  donorName: string;
  donorVerified: boolean;
  title: string;
  categoryName: string;
  quantity: number;
  remainingQuantity: number;
  unitCode: string;
  dietaryTags: string[];
  preparedAt: string;
  expiresAt: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  areaName: string;
  distanceKm?: number;
  status: ListingStatus;
  photos: string[];
}
